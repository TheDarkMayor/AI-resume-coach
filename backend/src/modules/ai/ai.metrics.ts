import { redis } from '../../shared/utils/redis'
import { logger } from '../../shared/utils/logger'

export interface AICallMetrics {
  operation: 'analysis' | 'match' | 'skill_extraction'
  model: string
  latencyMs: number
  cacheHit: boolean
  success: boolean
  errorType?: string
  promptVersion: string
}

export const aiMetrics = {
  async record(metrics: AICallMetrics): Promise<void> {
    try {
      const date = new Date().toISOString().slice(0, 10)
      const pipeline = redis.pipeline()
      const ttl = 32 * 24 * 60 * 60

      // Call counts
      pipeline.incr(`metrics:ai:${metrics.operation}:${date}:calls`)
      pipeline.incr(`metrics:ai:${metrics.operation}:${date}:${metrics.success ? 'success' : 'failure'}`)

      // Cache hit rate
      if (metrics.cacheHit) {
        pipeline.incr(`metrics:ai:${metrics.operation}:${date}:cache_hits`)
      }

      // Latency — store as sorted set for percentile calculation
      // Score = latencyMs, member = timestamp:random for uniqueness
      if (!metrics.cacheHit) {
        pipeline.zadd(
          `metrics:ai:latency:${metrics.operation}:${date}`,
          metrics.latencyMs,
          `${Date.now()}:${Math.random()}`,
        )
        // Keep only last 1000 latency samples per day
        pipeline.zremrangebyrank(`metrics:ai:latency:${metrics.operation}:${date}`, 0, -1001)
      }

      // Error tracking
      if (!metrics.success && metrics.errorType) {
        pipeline.incr(`metrics:ai:errors:${metrics.errorType}:${date}`)
      }

      // Model usage
      pipeline.incr(`metrics:ai:model:${metrics.model}:${date}:calls`)

      // Set TTL on all metric keys
      pipeline.expire(`metrics:ai:${metrics.operation}:${date}:calls`, ttl)
      pipeline.expire(`metrics:ai:${metrics.operation}:${date}:success`, ttl)
      pipeline.expire(`metrics:ai:${metrics.operation}:${date}:failure`, ttl)
      pipeline.expire(`metrics:ai:${metrics.operation}:${date}:cache_hits`, ttl)

      await pipeline.exec()
    } catch (err) {
      logger.warn({ err }, 'AI metrics write failed')
    }
  },

  async getOperationStats(operation: string, date: string) {
    const [calls, successes, failures, cacheHits] = await Promise.all([
      redis.get(`metrics:ai:${operation}:${date}:calls`),
      redis.get(`metrics:ai:${operation}:${date}:success`),
      redis.get(`metrics:ai:${operation}:${date}:failure`),
      redis.get(`metrics:ai:${operation}:${date}:cache_hits`),
    ])

    const totalCalls = parseInt(calls ?? '0', 10)
    const totalSuccesses = parseInt(successes ?? '0', 10)
    const totalFailures = parseInt(failures ?? '0', 10)
    const totalCacheHits = parseInt(cacheHits ?? '0', 10)

    // p50 and p95 latency from sorted set
    const latencyKey = `metrics:ai:latency:${operation}:${date}`
    const count = await redis.zcard(latencyKey)
    let p50 = 0
    let p95 = 0

    if (count > 0) {
      const p50Idx = Math.floor(count * 0.5)
      const p95Idx = Math.floor(count * 0.95)
      const [p50Result, p95Result] = await Promise.all([
        redis.zrange(latencyKey, p50Idx, p50Idx, 'WITHSCORES'),
        redis.zrange(latencyKey, p95Idx, p95Idx, 'WITHSCORES'),
      ])
      p50 = parseFloat(p50Result[1] ?? '0')
      p95 = parseFloat(p95Result[1] ?? '0')
    }

    return {
      totalCalls,
      successRate: totalCalls > 0 ? (totalSuccesses / totalCalls) * 100 : 0,
      failureRate: totalCalls > 0 ? (totalFailures / totalCalls) * 100 : 0,
      cacheHitRate: totalCalls > 0 ? (totalCacheHits / totalCalls) * 100 : 0,
      latency: { p50, p95 },
    }
  },
}
