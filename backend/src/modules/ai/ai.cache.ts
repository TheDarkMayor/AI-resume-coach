import crypto from 'crypto'
import { redis } from '../../shared/utils/redis'
import { logger } from '../../shared/utils/logger'
import { AnalysisOutput, MatchOutput } from './ai.schemas'

const TTL = {
  ANALYSIS: 60 * 60 * 24,      // 24 hours
  MATCH: 60 * 60 * 12,         // 12 hours
  SKILL_EXTRACTION: 60 * 60 * 48, // 48 hours — skills don't change
} as const

function hashContent(...parts: string[]): string {
  return crypto
    .createHash('sha256')
    .update(parts.join('|||'))
    .digest('hex')
    .slice(0, 32) // 32 hex chars = 128 bits — sufficient for cache keys
}

export const aiCache = {
  // ─── Analysis ──────────────────────────────────────────

  analysisKey(resumeText: string): string {
    return `ai:analysis:${hashContent(resumeText)}`
  },

  async getAnalysis(resumeText: string): Promise<AnalysisOutput | null> {
    try {
      const cached = await redis.get(aiCache.analysisKey(resumeText))
      if (!cached) return null
      logger.debug({ key: aiCache.analysisKey(resumeText) }, 'AI cache hit: analysis')
      return JSON.parse(cached) as AnalysisOutput
    } catch {
      return null // Cache miss on parse error — never block on cache failure
    }
  },

  async setAnalysis(resumeText: string, result: AnalysisOutput): Promise<void> {
    try {
      await redis.set(
        aiCache.analysisKey(resumeText),
        JSON.stringify(result),
        'EX',
        TTL.ANALYSIS,
      )
    } catch (err) {
      logger.warn({ err }, 'Failed to write analysis cache — continuing without cache')
    }
  },

  // ─── Match ─────────────────────────────────────────────

  matchKey(resumeText: string, jobText: string): string {
    return `ai:match:${hashContent(resumeText, jobText)}`
  },

  async getMatch(resumeText: string, jobText: string): Promise<MatchOutput | null> {
    try {
      const cached = await redis.get(aiCache.matchKey(resumeText, jobText))
      if (!cached) return null
      logger.debug({ key: aiCache.matchKey(resumeText, jobText) }, 'AI cache hit: match')
      return JSON.parse(cached) as MatchOutput
    } catch {
      return null
    }
  },

  async setMatch(resumeText: string, jobText: string, result: MatchOutput): Promise<void> {
    try {
      await redis.set(
        aiCache.matchKey(resumeText, jobText),
        JSON.stringify(result),
        'EX',
        TTL.MATCH,
      )
    } catch (err) {
      logger.warn({ err }, 'Failed to write match cache — continuing without cache')
    }
  },

  // ─── Cache stats (for monitoring) ──────────────────────
  // Uses SCAN instead of KEYS to avoid blocking Redis on large keyspaces
  async getCacheStats(): Promise<{ analysisKeys: number; matchKeys: number }> {
    async function countKeys(pattern: string): Promise<number> {
      let count = 0
      let cursor = '0'
      do {
        const [nextCursor, keys] = await redis.scan(cursor, 'MATCH', pattern, 'COUNT', 100)
        cursor = nextCursor
        count += keys.length
      } while (cursor !== '0')
      return count
    }

    const [analysisKeys, matchKeys] = await Promise.all([
      countKeys('ai:analysis:*'),
      countKeys('ai:match:*'),
    ])
    return { analysisKeys, matchKeys }
  },
}
