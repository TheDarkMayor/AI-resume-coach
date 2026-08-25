import { Worker } from 'bullmq'
import { createRedisConnection } from '../../shared/utils/redis'
import { QUEUE_NAMES, EmailJobData } from './queue.service'
import { logger } from '../../shared/utils/logger'
import { resend } from '../../lib/resend'
import { config } from '../../shared/utils/config'
import { stripHtml } from '../../shared/utils/sanitize'

function sanitizeForLog(value: string): string {
  return stripHtml(value).replace(/[\r\n\t\x00-\x1F\x7F]/g, ' ').trim()
}

export function startEmailWorker() {
  const worker = new Worker<EmailJobData>(
    QUEUE_NAMES.EMAIL,
    async (job) => {
      const { to, subject, html } = job.data

      const isDummyKey = config.app.isDev && !config.resend.isConfigured

      if (isDummyKey) {
        const safeTo = sanitizeForLog(to)
        const safeSubject = sanitizeForLog(subject)
        const safeBody = sanitizeForLog(html)
        logger.info('==================================================')
        logger.info(`📧 SIMULATED EMAIL SENT TO: ${safeTo}`)
        logger.info(`Subject: ${safeSubject}`)
        logger.info('Body (text):')
        logger.info(safeBody)
        logger.info('==================================================')
      } else {
        await resend.emails.send({
          from: config.resend.from,
          to,
          subject,
          html,
        })
        logger.info({ to: sanitizeForLog(to), subject: sanitizeForLog(subject) }, 'Email sent')
      }
    },
    { connection: createRedisConnection() as any, concurrency: 10 },
  )

  worker.on('failed', (job, err) => {
    logger.error({ jobId: job?.id, to: job?.data.to ? sanitizeForLog(job.data.to) : undefined, err }, 'Email job failed')
  })

  return worker
}
