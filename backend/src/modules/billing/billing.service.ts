import Stripe from 'stripe'
import { config } from '../../shared/utils/config'
import { prisma } from '../../shared/utils/prisma'
import { AppError } from '../../shared/errors/AppError'
import { logger } from '../../shared/utils/logger'

const stripe = new Stripe(config.stripe.secretKey)

export const billingService = {
  async getPlans() {
    const plans = await prisma.plan.findMany({
      where: { isActive: true },
      select: {
        id: true,
        name: true,
        priceMonthly: true,
        priceYearly: true,
        resumeLimit: true,
        aiCredits: true,
        storageBytes: true,
      },
    })

    // Convert BigInt fields to Number for JSON serialization
    // All values fit within Number.MAX_SAFE_INTEGER (max ~5GB = 5,368,709,120)
    return plans.map((plan) => ({
      ...plan,
      storageBytes: Number(plan.storageBytes),
    }))
  },

  async getSubscription(userId: string) {
    const sub = await prisma.subscription.findUnique({
      where: { userId },
      include: { plan: true },
    })

    if (!sub) throw AppError.notFound('Subscription')

    return {
      id: sub.id,
      status: sub.status,
      plan: { name: sub.plan.name, aiCredits: sub.plan.aiCredits },
      creditsUsed: sub.creditsUsed,
      creditsRemaining:
        sub.plan.aiCredits === -1 ? -1 : sub.plan.aiCredits - sub.creditsUsed,
      currentPeriodEnd: sub.currentPeriodEnd,
      cancelAtPeriodEnd: sub.cancelAtPeriodEnd,
    }
  },

  async createCheckoutSession(
    userId: string,
    planId: string,
    billingCycle: 'monthly' | 'yearly',
  ) {
    const plan = await prisma.plan.findUnique({ where: { id: planId } })
    if (!plan || !plan.isActive) throw AppError.notFound('Plan')
    if (plan.name === 'free') throw AppError.badRequest('Cannot checkout for the free plan')

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { email: true },
    })
    if (!user) throw AppError.notFound('User')

    const sub = await prisma.subscription.findUnique({ where: { userId } })

    // Reuse existing Stripe customer or create new one
    let customerId = sub?.stripeCustomerId
    if (!customerId) {
      const customer = await stripe.customers.create({
        email: user.email,
        metadata: { userId },
      })
      customerId = customer.id
      await prisma.subscription.update({
        where: { userId },
        data: { stripeCustomerId: customerId },
      })
    }

    const priceId =
      billingCycle === 'monthly'
        ? config.stripe.proPriceMonthlyId
        : config.stripe.proPriceYearlyId

    const session = await stripe.checkout.sessions.create({
      customer: customerId,
      mode: 'subscription',
      payment_method_types: ['card'],
      line_items: [{ price: priceId, quantity: 1 }],
      success_url: `${config.app.frontendUrl}/billing/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${config.app.frontendUrl}/billing/cancel`,
      metadata: { userId, planId },
    })

    return { checkoutUrl: session.url, sessionId: session.id }
  },

  async cancelSubscription(userId: string) {
    const sub = await prisma.subscription.findUnique({ where: { userId } })
    if (!sub?.stripeSubId) throw AppError.notFound('Active subscription')

    await stripe.subscriptions.update(sub.stripeSubId, { cancel_at_period_end: true })

    return prisma.subscription.update({
      where: { userId },
      data: { cancelAtPeriodEnd: true },
      select: { cancelAtPeriodEnd: true, currentPeriodEnd: true },
    })
  },

  async reactivateSubscription(userId: string) {
    const sub = await prisma.subscription.findUnique({ where: { userId } })
    if (!sub?.stripeSubId) throw AppError.notFound('Active subscription')

    await stripe.subscriptions.update(sub.stripeSubId, { cancel_at_period_end: false })

    return prisma.subscription.update({
      where: { userId },
      data: { cancelAtPeriodEnd: false },
      select: { cancelAtPeriodEnd: true },
    })
  },

  async listInvoices(userId: string, query: Record<string, unknown>) {
    const limit = Math.min(parseInt(String(query['limit'] ?? '12'), 10), 50)

    const sub = await prisma.subscription.findUnique({ where: { userId } })
    if (!sub) return { invoices: [], pagination: { hasNextPage: false, limit } }

    const invoices = await prisma.invoice.findMany({
      where: { subscriptionId: sub.id },
      take: limit,
      orderBy: { createdAt: 'desc' },
      select: { id: true, amountCents: true, currency: true, status: true, paidAt: true, createdAt: true },
    })

    return { invoices, pagination: { hasNextPage: false, limit } }
  },

  async handleWebhook(rawBody: Buffer, signature: string) {
    let event: Stripe.Event

    try {
      event = stripe.webhooks.constructEvent(rawBody, signature, config.stripe.webhookSecret)
    } catch (err) {
      logger.warn({ err }, 'Invalid Stripe webhook signature')
      throw AppError.badRequest('Invalid webhook signature')
    }

    logger.info({ type: event.type }, 'Stripe webhook received')

    switch (event.type) {
      case 'checkout.session.completed':
        await handleCheckoutCompleted(event.data.object as Stripe.Checkout.Session)
        break
      case 'invoice.paid':
        await handleInvoicePaid(event.data.object as Stripe.Invoice)
        break
      case 'invoice.payment_failed':
        await handleInvoicePaymentFailed(event.data.object as Stripe.Invoice)
        break
      case 'customer.subscription.deleted':
        await handleSubscriptionDeleted(event.data.object as Stripe.Subscription)
        break
      case 'customer.subscription.updated':
        await handleSubscriptionUpdated(event.data.object as Stripe.Subscription)
        break
      default:
        logger.debug({ type: event.type }, 'Unhandled Stripe event')
    }
  },
}

async function handleCheckoutCompleted(session: Stripe.Checkout.Session) {
  const userId = session.metadata?.['userId']
  const planId = session.metadata?.['planId']
  if (!userId || !planId || !session.subscription) return

  const stripeSub = await new Stripe(config.stripe.secretKey).subscriptions.retrieve(
    session.subscription as string,
  )

  await prisma.subscription.update({
    where: { userId },
    data: {
      planId,
      status: 'ACTIVE',
      stripeSubId: stripeSub.id,
      creditsUsed: 0,
      currentPeriodStart: new Date(stripeSub.current_period_start * 1000),
      currentPeriodEnd: new Date(stripeSub.current_period_end * 1000),
    },
  })
}

async function handleInvoicePaid(invoice: Stripe.Invoice) {
  if (!invoice.subscription) return

  const sub = await prisma.subscription.findFirst({
    where: { stripeSubId: invoice.subscription as string },
  })
  if (!sub) return

  await prisma.$transaction([
    prisma.invoice.upsert({
      where: { stripeInvoiceId: invoice.id },
      create: {
        subscriptionId: sub.id,
        amountCents: invoice.amount_paid,
        currency: invoice.currency,
        status: 'PAID',
        stripeInvoiceId: invoice.id,
        paidAt: new Date(),
      },
      update: { status: 'PAID', paidAt: new Date() },
    }),
    // Reset credits on new billing period
    prisma.subscription.update({
      where: { id: sub.id },
      data: { creditsUsed: 0, status: 'ACTIVE' },
    }),
  ])
}

async function handleInvoicePaymentFailed(invoice: Stripe.Invoice) {
  if (!invoice.subscription) return

  await prisma.subscription.updateMany({
    where: { stripeSubId: invoice.subscription as string },
    data: { status: 'PAST_DUE' },
  })
}

async function handleSubscriptionDeleted(stripeSub: Stripe.Subscription) {
  await prisma.subscription.updateMany({
    where: { stripeSubId: stripeSub.id },
    data: { status: 'CANCELED' },
  })
}

async function handleSubscriptionUpdated(stripeSub: Stripe.Subscription) {
  await prisma.subscription.updateMany({
    where: { stripeSubId: stripeSub.id },
    data: {
      status: stripeSub.status.toUpperCase() as 'ACTIVE',
      currentPeriodStart: new Date(stripeSub.current_period_start * 1000),
      currentPeriodEnd: new Date(stripeSub.current_period_end * 1000),
      cancelAtPeriodEnd: stripeSub.cancel_at_period_end,
    },
  })
}
