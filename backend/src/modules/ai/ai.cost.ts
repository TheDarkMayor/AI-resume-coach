import { redis } from '../../shared/utils/redis'
import { logger } from '../../shared/utils/logger'

// Prices in microcents per token (1 USD = 100 cents = 100,000 microcents)
// Source: https://groq.com/pricing — update when Groq changes pricing
const MODEL_PRICING: Record<string, { inputMicrocentsPerToken: number; outputMicrocentsPerToken: number }> = {
  'llama-3.3-70b-versatile': { inputMicrocentsPerToken: 59,  outputMicrocentsPerToken: 79 },
  'llama-3.1-8b-instant':    { inputMicrocentsPerToken: 5,   outputMicrocentsPerToken: 8 },
  'llama3-70b-8192':         { inputMicrocentsPerToken: 59,  outputMicrocentsPerToken: 79 },
  'openai/gpt-oss-20b':      { inputMicrocentsPerToken: 0,   outputMicrocentsPerToken: 0 },
}

export interface TokenUsage {
  model: string
  promptTokens: number
  completionTokens: number
  totalTokens: number
  costMicrocents: number
}

export function calculateCost(
  model: string,
  promptTokens: number,
  completionTokens: number,
): number {
  const pricing = MODEL_PRICING[model] ?? { inputMicrocentsPerToken: 0, outputMicrocentsPerToken: 0 }
  return (
    Math.round(promptTokens * pricing.inputMicrocentsPerToken / 1_000_000) +
    Math.round(completionTokens * pricing.outputMicrocentsPerToken / 1_000_000)
  )
}

export const costTracker = {
  async record(
    userId: string,
    operation: 'analysis' | 'match' | 'skill_extraction',
    usage: TokenUsage,
  ): Promise<void> {
    try {
      const date = new Date().toISOString().slice(0, 10) // YYYY-MM-DD

      // Increment daily counters in Redis — fast, non-blocking
      // These are periodically flushed to the DB by a cron job
      const pipeline = redis.pipeline()

      pipeline.incrby(`cost:daily:${date}:tokens`, usage.totalTokens)
      pipeline.incrby(`cost:daily:${date}:microcents`, usage.costMicrocents)
      pipeline.incrby(`cost:user:${userId}:${date}:tokens`, usage.totalTokens)
      pipeline.incrby(`cost:user:${userId}:${date}:microcents`, usage.costMicrocents)
      pipeline.incrby(`cost:model:${usage.model}:${date}:tokens`, usage.totalTokens)
      pipeline.incrby(`cost:op:${operation}:${date}:tokens`, usage.totalTokens)

      // Set TTL of 32 days on all cost keys so they auto-expire
      const ttl = 32 * 24 * 60 * 60
      pipeline.expire(`cost:daily:${date}:tokens`, ttl)
      pipeline.expire(`cost:daily:${date}:microcents`, ttl)
      pipeline.expire(`cost:user:${userId}:${date}:tokens`, ttl)
      pipeline.expire(`cost:user:${userId}:${date}:microcents`, ttl)

      await pipeline.exec()
    } catch (err) {
      // Cost tracking failure must never block the main operation
      logger.warn({ err, userId, operation }, 'Cost tracking write failed')
    }
  },

  async getDailyCost(date: string): Promise<{ tokens: number; costMicrocents: number; costUsd: number }> {
    const [tokens, microcents] = await Promise.all([
      redis.get(`cost:daily:${date}:tokens`),
      redis.get(`cost:daily:${date}:microcents`),
    ])

    const costMicrocents = parseInt(microcents ?? '0', 10)
    return {
      tokens: parseInt(tokens ?? '0', 10),
      costMicrocents,
      costUsd: costMicrocents / 100_000, // microcents → USD
    }
  },

  async getUserCost(userId: string, date: string): Promise<{ tokens: number; costUsd: number }> {
    const [tokens, microcents] = await Promise.all([
      redis.get(`cost:user:${userId}:${date}:tokens`),
      redis.get(`cost:user:${userId}:${date}:microcents`),
    ])

    return {
      tokens: parseInt(tokens ?? '0', 10),
      costUsd: parseInt(microcents ?? '0', 10) / 100_000,
    }
  },
}
