import { Router, Request, Response, NextFunction } from 'express'
import { historyService, createJobSchema, triggerMatchSchema } from './history.service'
import { sendSuccess } from '../../shared/utils/response'
import { authenticate, AuthenticatedRequest } from '../../shared/middleware/authenticate'
import { requireCredits } from '../../shared/middleware/subscriptionGuard'
import { validate } from '../../shared/middleware/validate'
import { csrfProtection } from '../../shared/middleware/csrfProtection'

const router = Router()
router.use(authenticate)

// ─── Job Descriptions ───────────────────────────────────
router.get('/jobs', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { id } = (req as AuthenticatedRequest).user
    const result = await historyService.listJobs(id, req.query as Record<string, unknown>)
    sendSuccess(res, { jobs: result.jobs }, 200, result.pagination)
  } catch (err) { next(err) }
})

router.post('/jobs', csrfProtection, validate(createJobSchema), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { id } = (req as AuthenticatedRequest).user
    const job = await historyService.createJob(id, req.body)
    sendSuccess(res, job, 201)
  } catch (err) { next(err) }
})

router.get('/jobs/:jobId', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { id } = (req as AuthenticatedRequest).user
    const job = await historyService.getJob(id, req.params['jobId']!)
    sendSuccess(res, job)
  } catch (err) { next(err) }
})

router.delete('/jobs/:jobId', csrfProtection, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { id } = (req as AuthenticatedRequest).user
    await historyService.deleteJob(id, req.params['jobId']!)
    sendSuccess(res, { message: 'Job description deleted' })
  } catch (err) { next(err) }
})

// ─── Match Scores ────────────────────────────────────────
router.post('/match', csrfProtection, requireCredits, validate(triggerMatchSchema), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { id } = (req as AuthenticatedRequest).user
    const force = req.query['force'] === 'true'
    const result = await historyService.triggerMatch(id, req.body, force)
    sendSuccess(res, { ...result, message: 'Match scoring queued.' }, 202)
  } catch (err) { next(err) }
})

router.get('/match/:matchId', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { id } = (req as AuthenticatedRequest).user
    const match = await historyService.getMatch(id, req.params['matchId']!)
    sendSuccess(res, match)
  } catch (err) { next(err) }
})

export { router as historyRouter }
