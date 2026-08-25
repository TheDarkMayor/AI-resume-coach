import { Router, Request, Response, NextFunction } from 'express'
import { analysisService } from './analysis.service'
import { sendSuccess } from '../../shared/utils/response'
import { authenticate, AuthenticatedRequest } from '../../shared/middleware/authenticate'
import { requireCredits } from '../../shared/middleware/subscriptionGuard'
import { csrfProtection } from '../../shared/middleware/csrfProtection'
import { streamAnalysisProgress } from './ai.streaming'
import { aiMetrics } from './ai.metrics'
import { aiCache } from './ai.cache'
import { costTracker } from './ai.cost'
import { prisma } from '../../shared/utils/prisma'
import { AppError } from '../../shared/errors/AppError'

// ─── Nested router: /resumes/:resumeId/versions/:versionId/analyses ──────────

const nestedRouter = Router({ mergeParams: true })
nestedRouter.use(authenticate)
nestedRouter.use(csrfProtection)
nestedRouter.post(
  '/',
  requireCredits,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { id } = (req as AuthenticatedRequest).user
      const { resumeId, versionId } = req.params as { resumeId: string; versionId: string }
      const result = await analysisService.triggerAnalysis(id, resumeId, versionId)
      sendSuccess(
        res,
        { ...result, message: 'Analysis queued. Stream progress at GET /api/v1/analyses/:id/stream' },
        202,
      )
    } catch (err) { next(err) }
  },
)

nestedRouter.get(
  '/',
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { id } = (req as AuthenticatedRequest).user
      const { resumeId, versionId } = req.params as { resumeId: string; versionId: string }
      const result = await analysisService.listAnalyses(id, resumeId, versionId, req.query as Record<string, unknown>)
      sendSuccess(res, { analyses: result.analyses }, 200, result.pagination)
    } catch (err) { next(err) }
  },
)

export { nestedRouter as analysisRouter }

// ─── Standalone router: /analyses/:analysisId ─────────────────────────────────

export const analysisStandaloneRouter = Router()
analysisStandaloneRouter.use(authenticate)

// GET /api/v1/analyses/:analysisId — poll for result
analysisStandaloneRouter.get(
  '/:analysisId',
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { id } = (req as AuthenticatedRequest).user
      const analysis = await analysisService.getAnalysis(id, req.params['analysisId']!)
      sendSuccess(res, analysis)
    } catch (err) { next(err) }
  },
)

// GET /api/v1/analyses/:analysisId/stream — SSE real-time progress
analysisStandaloneRouter.get(
  '/:analysisId/stream',
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { id } = (req as AuthenticatedRequest).user
      const analysisId = req.params['analysisId']!

      // Verify ownership before opening the stream
      const analysis = await prisma.aIAnalysis.findFirst({
        where: { id: analysisId, version: { resume: { userId: id } } },
        select: { id: true, status: true },
      })

      if (!analysis) return next(AppError.notFound('Analysis'))

      // If already completed, return the result immediately instead of opening a stream
      if (analysis.status === 'COMPLETED' || analysis.status === 'FAILED') {
        const full = await analysisService.getAnalysis(id, analysisId)
        res.setHeader('Content-Type', 'text/event-stream')
        res.setHeader('Cache-Control', 'no-cache')
        // JSON.stringify wraps the entire payload — no raw field interpolation
        res.write(`data: ${JSON.stringify({ status: full.status, result: full })}\n\n`)
        res.end()
        return
      }

      streamAnalysisProgress(analysisId, res)
    } catch (err) { next(err) }
  },
)

// ─── AI monitoring router: /api/v1/ai/metrics ─────────────────────────────────

export const aiMonitoringRouter = Router()
aiMonitoringRouter.use(authenticate)

// GET /api/v1/ai/metrics?date=2025-07-26
aiMonitoringRouter.get(
  '/metrics',
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const date = (req.query['date'] as string) ?? new Date().toISOString().slice(0, 10)

      const [analysisStats, matchStats, cacheStats, dailyCost] = await Promise.all([
        aiMetrics.getOperationStats('analysis', date),
        aiMetrics.getOperationStats('match', date),
        aiCache.getCacheStats(),
        costTracker.getDailyCost(date),
      ])

      sendSuccess(res, {
        date,
        operations: { analysis: analysisStats, match: matchStats },
        cache: cacheStats,
        cost: dailyCost,
      })
    } catch (err) { next(err) }
  },
)
