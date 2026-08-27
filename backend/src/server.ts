// ─── BigInt JSON serialization safety net ────────────────────────────────────
// Prisma returns BigInt fields as native JS BigInt, which JSON.stringify cannot
// handle by default (throws TypeError). This polyfill converts to Number when
// the value fits within MAX_SAFE_INTEGER, otherwise to string.
;(BigInt.prototype as any).toJSON = function () {
  const n = this as bigint
  return Number.isSafeInteger(Number(n)) ? Number(n) : String(n)
}

import { createApp } from './app'
import { config } from './shared/utils/config'
import { logger } from './shared/utils/logger'
import { prisma } from './shared/utils/prisma'
import { redis } from './shared/utils/redis'
import { startAllWorkers } from './modules/queues/workers'

const app = createApp()

// Wait for Redis connection before starting server
// Guard against a race where Redis connects BEFORE this listener registers
// (ioredis connects eagerly on instantiation) — otherwise workers never start.
function startWorkersIfReady() {
  if (config.app.env === 'development' || process.env['START_WORKERS'] === 'true') {
    logger.info('Starting BullMQ workers...')
    startAllWorkers()
  }
}
redis.on('ready', () => {
  logger.info('Redis connection established')
  startWorkersIfReady()
})
if (redis.status === 'ready') {
  logger.info('Redis connection established')
  startWorkersIfReady()
}

const server = app.listen(config.app.port, () => {
  logger.info(`🚀 Server running on port ${config.app.port} [${config.app.env}]`)
  logger.info(`📍 API Base URL: ${config.app.apiBaseUrl}`)
  logger.info(`🌐 Frontend URL: ${config.app.frontendUrl}`)
})

// ECONNRESET = client disconnected before response completed — expected in normal
// operation (browser tab closed, mobile network drop, load balancer keepalive).
// Logging it as an error creates noise without actionable signal.
server.on('error', (err: NodeJS.ErrnoException) => {
  if (err.code === 'ECONNRESET') return
  logger.error({ err }, 'HTTP server error')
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

process.on('uncaughtException', (err: NodeJS.ErrnoException) => {
  if (err.code === 'ECONNRESET') return
  logger.error({ err }, 'Uncaught exception')
  process.exit(1)
})
