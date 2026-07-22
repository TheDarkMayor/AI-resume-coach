import { startAnalysisWorker } from './analysis.worker'
import { startMatchWorker } from './match.worker'
import { startEmailWorker } from './email.worker'
import { logger } from '../../shared/utils/logger'

export function startAllWorkers() {
  const workers = [
    startAnalysisWorker(),
    startMatchWorker(),
    startEmailWorker(),
  ]

  logger.info(`✅ ${workers.length} BullMQ workers started`)

  process.on('SIGTERM', async () => {
    logger.info('SIGTERM received — closing workers gracefully')
    await Promise.all(workers.map((w) => w.close()))
    process.exit(0)
  })

  return workers
}
