import { Worker } from 'bullmq'
import { createRedisConnection } from '../../shared/utils/redis'
import { QUEUE_NAMES, AIAnalysisJobData } from './queue.service'
import { prisma } from '../../shared/utils/prisma'
import { groqService } from '../ai/groq.service'
import { progressPublisher } from '../ai/ai.streaming'
import { logger } from '../../shared/utils/logger'

export function startAnalysisWorker() {
  const worker = new Worker<AIAnalysisJobData>(
    QUEUE_NAMES.AI_ANALYSIS,
    async (job) => {
      const { analysisId, versionId, userId } = job.data

      logger.info({ analysisId, versionId }, 'Processing AI analysis job')

      await prisma.aIAnalysis.update({
        where: { id: analysisId },
        data: { status: 'PROCESSING' },
      })

      await progressPublisher.publish(analysisId, { status: 'PROCESSING' })

      const version = await prisma.resumeVersion.findUnique({
        where: { id: versionId },
        select: { parsedText: true },
      })

      if (!version?.parsedText) {
        await prisma.aIAnalysis.update({
          where: { id: analysisId },
          data: { status: 'FAILED', errorMessage: 'No parsed text available' },
        })
        await progressPublisher.publish(analysisId, { status: 'FAILED', error: 'No parsed text available' })
        return
      }

      // Pass analysisId so the service can publish granular progress events
      const result = await groqService.analyzeResume(version.parsedText, userId, analysisId)

      await prisma.$transaction([
        prisma.aIAnalysis.update({
          where: { id: analysisId },
          data: {
            status: 'COMPLETED',
            modelUsed: result.modelUsed,
            scoreOverall: result.scoreOverall,
            skillsFound: result.skillsFound,
            gaps: result.gaps,
            suggestions: result.suggestions,
            tokensUsed: result.tokensUsed,
            latencyMs: result.latencyMs,
          },
        }),
        prisma.subscription.updateMany({
          where: { userId },
          data: { creditsUsed: { increment: 1 } },
        }),
      ])

      logger.info({ analysisId, score: result.scoreOverall, model: result.modelUsed, cacheHit: result.cacheHit }, 'Analysis job completed')
    },
    {
      connection: createRedisConnection() as any,
      concurrency: 5,
      // BullMQ-level retries: only 2 attempts here because groqService handles
      // transient Groq errors internally. These retries are for infrastructure failures.
      settings: { backoffStrategy: () => 30_000 },
    },
  )

  worker.on('failed', async (job, err) => {
    logger.error({ jobId: job?.id, err }, 'Analysis job permanently failed')
    if (job?.data.analysisId) {
      await prisma.aIAnalysis
        .update({
          where: { id: job.data.analysisId },
          data: { status: 'FAILED', errorMessage: err.message },
        })
        .catch(() => {})

      await progressPublisher
        .publish(job.data.analysisId, { status: 'FAILED', error: err.message })
        .catch(() => {})
    }
  })

  return worker
}
