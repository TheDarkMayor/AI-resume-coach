import { Request, Response, NextFunction } from 'express'
import { prisma } from '../utils/prisma'
import { AppError } from '../errors/AppError'
import { AuthenticatedRequest } from './authenticate'

export async function requireCredits(
  req: Request,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { id: userId } = (req as AuthenticatedRequest).user

    const subscription = await prisma.subscription.findUnique({
      where: { userId },
      include: { plan: true },
    })

    if (!subscription) {
      return next(AppError.paymentRequired('No active subscription found'))
    }

    const { plan, creditsUsed, status } = subscription

    if (status === 'CANCELED' || status === 'PAST_DUE') {
      return next(AppError.paymentRequired('Subscription is not active'))
    }

    // -1 means unlimited (enterprise)
    if (plan.aiCredits !== -1 && creditsUsed >= plan.aiCredits) {
      return next(AppError.paymentRequired('AI credits exhausted. Please upgrade your plan.'))
    }

    next()
  } catch (err) {
    next(err)
  }
}

export async function requireResumeQuota(
  req: Request,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { id: userId } = (req as AuthenticatedRequest).user

    const [subscription, resumeCount] = await Promise.all([
      prisma.subscription.findUnique({ where: { userId }, include: { plan: true } }),
      prisma.resume.count({ where: { userId, isActive: true } }),
    ])

    if (!subscription) {
      return next(AppError.paymentRequired('No active subscription found'))
    }

    const { plan } = subscription

    if (plan.resumeLimit !== -1 && resumeCount >= plan.resumeLimit) {
      return next(
        AppError.paymentRequired(
          `Resume limit of ${plan.resumeLimit} reached. Please upgrade your plan.`,
        ),
      )
    }

    next()
  } catch (err) {
    next(err)
  }
}
