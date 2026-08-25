import { Router, Request, Response, NextFunction } from 'express'
import express from 'express'
import { z } from 'zod'
import { billingService } from './billing.service'
import { sendSuccess } from '../../shared/utils/response'
import { authenticate, AuthenticatedRequest } from '../../shared/middleware/authenticate'
import { validate } from '../../shared/middleware/validate'
import { csrfProtection } from '../../shared/middleware/csrfProtection'

const router = Router()

const checkoutSchema = z.object({
  planId: z.string().uuid(),
  billingCycle: z.enum(['monthly', 'yearly']),
})

// Public — pricing page
router.get('/plans', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const plans = await billingService.getPlans()
    sendSuccess(res, { plans })
  } catch (err) { next(err) }
})

// Stripe webhook — must use raw body, registered BEFORE json middleware on this route
router.post(
  '/webhooks/stripe',
  express.raw({ type: 'application/json' }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const sig = req.headers['stripe-signature'] as string
      await billingService.handleWebhook(req.body as Buffer, sig)
      res.json({ received: true })
    } catch (err) { next(err) }
  },
)

// Protected routes
router.use(authenticate)

router.get('/subscriptions/me', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { id } = (req as AuthenticatedRequest).user
    const sub = await billingService.getSubscription(id)
    sendSuccess(res, sub)
  } catch (err) { next(err) }
})

router.post(
  '/subscriptions/checkout',
  csrfProtection,
  validate(checkoutSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { id } = (req as AuthenticatedRequest).user
      const result = await billingService.createCheckoutSession(id, req.body.planId, req.body.billingCycle)
      sendSuccess(res, result)
    } catch (err) { next(err) }
  },
)

router.post('/subscriptions/cancel', csrfProtection, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { id } = (req as AuthenticatedRequest).user
    const result = await billingService.cancelSubscription(id)
    sendSuccess(res, result)
  } catch (err) { next(err) }
})

router.post('/subscriptions/reactivate', csrfProtection, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { id } = (req as AuthenticatedRequest).user
    const result = await billingService.reactivateSubscription(id)
    sendSuccess(res, result)
  } catch (err) { next(err) }
})

router.get('/subscriptions/invoices', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { id } = (req as AuthenticatedRequest).user
    const result = await billingService.listInvoices(id, req.query as Record<string, unknown>)
    sendSuccess(res, { invoices: result.invoices }, 200, result.pagination)
  } catch (err) { next(err) }
})

export { router as billingRouter }
