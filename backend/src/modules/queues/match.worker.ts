import { Worker } from 'bullmq'
import { createRedisConnection } from '../../shared/utils/redis'
import { QUEUE_NAMES, MatchScoreJobData } from './queue.service'
import { prisma } from '../../shared/utils/prisma'
import { groqService } from '../ai/groq.service'
import { progressPublisher } from '../ai/ai.streaming'
import { logger } from '../../shared/utils/logger'
import { stripHtml } from '../../shared/utils/sanitize'

function sanitizeForLog(str: string): string {
  return stripHtml(str).replace(/[\r\n\t\x00-\x1F\x7F]/g, ' ').slice(0, 500)
}

export function startMatchWorker() {
  const worker = new Worker<MatchScoreJobData>(
    QUEUE_NAMES.MATCH_SCORE,
    async (job) => {
      const { matchId, versionId, jobDescId, userId } = job.data

      logger.info({ matchId }, 'Processing match score job')

      await prisma.matchScore.update({
        where: { id: matchId },
        data: { status: 'PROCESSING' },
      })

      await progressPublisher.publish(matchId, { status: 'PROCESSING' })

      const [version, jobDesc] = await Promise.all([
        prisma.resumeVersion.findUnique({ where: { id: versionId }, select: { parsedText: true } }),
        prisma.jobDescription.findUnique({ where: { id: jobDescId }, select: { rawText: true } }),
      ])

      if (!version?.parsedText || !jobDesc?.rawText) {
        await prisma.matchScore.update({
          where: { id: matchId },
          data: { status: 'FAILED', errorMessage: 'Missing resume or job description text' },
        })
        await progressPublisher.publish(matchId, { status: 'FAILED', error: 'Missing text content' })
        return
      }

      const result = await groqService.matchResumeToJob(
        version.parsedText,
        jobDesc.rawText,
        userId,
        matchId,
      )

      await prisma.$transaction([
        prisma.matchScore.update({
          where: { id: matchId },
          data: {
            status: 'COMPLETED',
            score: result.score,
            breakdown: result.breakdown,
            suggestions: result.suggestions,
          },
        }),
        prisma.subscription.updateMany({
          where: { userId },
          data: { creditsUsed: { increment: 1 } },
        }),
      ])

      logger.info(
        { matchId, score: result.score, model: result.modelUsed, cacheHit: result.cacheHit },
        'Match job completed',
      )
    },
    { connection: createRedisConnection() as any, concurrency: 5 },
  )

  worker.on('failed', async (job, err) => {
    const safeMessage = sanitizeForLog(err.message)
    const safeJobId = job?.id ? sanitizeForLog(job.id) : undefined
    logger.error({ jobId: safeJobId, errorMessage: safeMessage }, 'Match job permanently failed')

    if (job?.data.matchId) {
      await prisma.matchScore
        .update({
          where: { id: job.data.matchId },
          data: { status: 'FAILED', errorMessage: safeMessage },
        })
        .catch(() => {})

      await progressPublisher
        .publish(job.data.matchId, { status: 'FAILED', error: safeMessage })
        .catch(() => {})
    }
  })

  return worker
}
