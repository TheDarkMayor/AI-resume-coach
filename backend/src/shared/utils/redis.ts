import IORedis from 'ioredis'
import { config } from '../../shared/utils/config'
import { logger } from '../../shared/utils/logger'

// Default connection client (for main API server)
export const redis = new IORedis(config.redis.url, {
  maxRetriesPerRequest: null, // Required by BullMQ
  enableReadyCheck: false,
})

redis.on('error', (err) => logger.error({ err }, 'Redis connection error'))
redis.on('connect', () => logger.info('Redis connected'))

// Factory function to create distinct Redis client connections (essential for separate BullMQ workers/queues)
export function createRedisConnection(): IORedis {
  const connection = new IORedis(config.redis.url, {
    maxRetriesPerRequest: null, // Required by BullMQ
    enableReadyCheck: false,
  })

  connection.on('error', (err) => logger.error({ err }, 'Redis worker connection error'))
  return connection
}
