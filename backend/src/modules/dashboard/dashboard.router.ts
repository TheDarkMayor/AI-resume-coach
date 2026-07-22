import { Router, Request, Response, NextFunction } from 'express'
import { prisma } from '../../shared/utils/prisma'
import { sendSuccess } from '../../shared/utils/response'
import { authenticate, AuthenticatedRequest } from '../../shared/middleware/authenticate'

const router = Router()
router.use(authenticate)

router.get('/stats', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { id: userId } = (req as AuthenticatedRequest).user

    const [
      resumeCount,
      jobCount,
      latestAnalysis,
      topMatch,
      subscription,
      recentActivity,
    ] = await Promise.all([
      prisma.resume.count({ where: { userId, isActive: true } }),

      prisma.jobDescription.count({ where: { userId } }),

      prisma.aIAnalysis.findFirst({
        where: { version: { resume: { userId } }, status: 'COMPLETED' },
        orderBy: { createdAt: 'desc' },
        select: { scoreOverall: true, createdAt: true },
      }),

      prisma.matchScore.findFirst({
        where: { version: { resume: { userId } }, status: 'COMPLETED' },
        orderBy: { score: 'desc' },
        select: { score: true, jobDesc: { select: { title: true, company: true } } },
      }),

      prisma.subscription.findUnique({
        where: { userId },
        include: { plan: { select: { name: true, aiCredits: true } } },
      }),

      prisma.auditLog.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        take: 5,
        select: { action: true, entity: true, createdAt: true },
      }),
    ])

    sendSuccess(res, {
      resumes: { total: resumeCount },
      jobs: { total: jobCount },
      latestAnalysis,
      topMatch,
      credits: {
        used: subscription?.creditsUsed ?? 0,
        total: subscription?.plan.aiCredits ?? 0,
        remaining:
          subscription?.plan.aiCredits === -1
            ? -1
            : (subscription?.plan.aiCredits ?? 0) - (subscription?.creditsUsed ?? 0),
      },
      subscription: {
        plan: subscription?.plan.name ?? 'free',
        status: subscription?.status ?? 'TRIALING',
        currentPeriodEnd: subscription?.currentPeriodEnd,
      },
      recentActivity,
    })
  } catch (err) {
    next(err)
  }
})

export { router as dashboardRouter }
