import { createApp } from './app'
import { config } from './shared/utils/config'
import { logger } from './shared/utils/logger'
import { prisma } from './shared/utils/prisma'
import { redis } from './shared/utils/redis'
import { startAllWorkers } from './modules/queues/workers'

const app = createApp()

// Wait for Redis connection before starting server
redis.on('ready', () => {
  logger.info('Redis connection established')
  if (config.app.env === 'development' || process.env['START_WORKERS'] === 'true') {
    logger.info('Starting BullMQ workers in development mode...')
    startAllWorkers()
  }
})

const server = app.listen(config.app.port, () => {
  logger.info(`🚀 Server running on port ${config.app.port} [${config.app.env}]`)
  logger.info(`📍 API Base URL: ${config.app.apiBaseUrl}`)
  logger.info(`🌐 Frontend URL: ${config.app.frontendUrl}`)
})

async function shutdown(signal: string) {
  logger.info(`${signal} received — shutting down gracefully`)

  server.close(async () => {
    await prisma.$disconnect()
    await redis.disconnect()
    logger.info('Server closed')
    process.exit(0)
  })

  setTimeout(() => {
    logger.error('Forced shutdown after timeout')
    process.exit(1)
  }, 10_000)
}

process.on('SIGTERM', () => shutdown('SIGTERM'))
process.on('SIGINT', () => shutdown('SIGINT'))

process.on('unhandledRejection', (reason) => {
  logger.error({ reason }, 'Unhandled promise rejection')
})
