import { Worker } from 'bullmq'
import { createRedisConnection } from '../../shared/utils/redis'
import { QUEUE_NAMES, EmailJobData } from './queue.service'
import { logger } from '../../shared/utils/logger'
import { resend } from '../../lib/resend'
import { config } from '../../shared/utils/config'

export function startEmailWorker() {
  const worker = new Worker<EmailJobData>(
    QUEUE_NAMES.EMAIL,
    async (job) => {
      const { to, subject, html } = job.data

      const isDummyKey =
        !config.resend.apiKey ||
        config.resend.apiKey === 're-change-me' ||
        config.resend.apiKey === 're_test_change-this' ||
        config.resend.apiKey.startsWith('re_test')

      if (config.app.env === 'development' && isDummyKey) {
        logger.info('==================================================')
        logger.info(`📧 SIMULATED EMAIL SENT TO: ${to}`)
        logger.info(`Subject: ${subject}`)
        logger.info('Body (HTML):')
        logger.info(html)
        logger.info('==================================================')
      } else {
        await resend.emails.send({
          from: config.resend.from,
          to,
          subject,
          html,
        })
        logger.info({ to, subject }, 'Email sent')
      }
    },
    { connection: createRedisConnection() as any, concurrency: 10 },
  )

  worker.on('failed', (job, err) => {
    logger.error({ jobId: job?.id, to: job?.data.to, err }, 'Email job failed')
  })

  return worker
}
