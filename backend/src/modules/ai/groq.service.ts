import Groq from 'groq-sdk'
import { config } from '../../shared/utils/config'
import { AppError } from '../../shared/errors/AppError'
import { logger } from '../../shared/utils/logger'
import {
  analysisOutputSchema,
  matchOutputSchema,
  skillExtractionOutputSchema,
  AnalysisOutput,
  MatchOutput,
  SkillExtractionOutput,
} from './ai.schemas'
import {
  analysisPrompts,
  matchPrompts,
  skillExtractionPrompts,
  TOKEN_BUDGETS,
  PromptVersion,
} from './ai.prompts'
import { chunkResumeForAnalysis, truncateToTokenBudget } from './ai.chunker'
import { aiCache } from './ai.cache'
import { circuitBreaker } from './circuit.breaker'
import { calculateCost, costTracker } from './ai.cost'
import { aiMetrics } from './ai.metrics'
import { progressPublisher } from './ai.streaming'

// ─── Model configuration ──────────────────────────────────────────────────────

const MODELS = {
  PRIMARY: 'llama-3.3-70b-versatile',
  FALLBACK: 'llama-3.1-8b-instant',
} as const

const CIRCUIT_NAME = 'groq-primary'

// ─── Retry configuration ──────────────────────────────────────────────────────

const RETRY_CONFIG = {
  maxAttempts: 3,
  baseDelayMs: 1000,
  retryableStatuses: new Set([429, 500, 502, 503, 504]),
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

// ─── Groq client ──────────────────────────────────────────────────────────────

const groq = new Groq({
  apiKey: config.groq.apiKey,
  timeout: 30_000,
  maxRetries: 0, // We handle retries ourselves
})

// ─── Core retry wrapper ───────────────────────────────────────────────────────

async function callWithRetry<T>(
  operation: (model: string) => Promise<T>,
  operationName: string,
  useFallback = false,
): Promise<{ result: T; model: string; attempts: number }> {
  const model = useFallback ? MODELS.FALLBACK : MODELS.PRIMARY

  if (!useFallback && (await circuitBreaker.isOpen(CIRCUIT_NAME))) {
    logger.warn({ circuit: CIRCUIT_NAME }, 'Circuit breaker OPEN — using fallback model')
    return callWithRetry(operation, operationName, true)
  }

  let lastError: Error | null = null

  for (let attempt = 1; attempt <= RETRY_CONFIG.maxAttempts; attempt++) {
    try {
      const result = await operation(model)
      await circuitBreaker.recordSuccess(CIRCUIT_NAME)
      return { result, model, attempts: attempt }
    } catch (err) {
      lastError = err as Error

      const isGroqError = err instanceof Groq.APIError
      const status = isGroqError ? err.status : 0
      const isRetryable = RETRY_CONFIG.retryableStatuses.has(status ?? 0)

      logger.warn(
        { operationName, attempt, status, isRetryable },
        `Groq call failed (attempt ${attempt}/${RETRY_CONFIG.maxAttempts})`,
      )

      if (!isRetryable || attempt === RETRY_CONFIG.maxAttempts) {
        await circuitBreaker.recordFailure(CIRCUIT_NAME)
        break
      }

      const delay = RETRY_CONFIG.baseDelayMs * Math.pow(2, attempt - 1)
      const retryAfter =
        isGroqError && (err.headers as Record<string, string>)?.['retry-after']
          ? parseInt(String((err.headers as Record<string, string>)['retry-after']), 10) * 1000
          : delay

      await sleep(Math.min(retryAfter, 10_000))
    }
  }

  if (!useFallback) {
    logger.warn({ operationName }, `Primary model failed — falling back to ${MODELS.FALLBACK}`)
    return callWithRetry(operation, operationName, true)
  }

  throw AppError.serviceUnavailable(
    `AI service unavailable after ${RETRY_CONFIG.maxAttempts} attempts: ${lastError?.message}`,
  )
}

// ─── Output parser with Zod validation ───────────────────────────────────────

function parseAndValidate<T>(
  content: string,
  schema: { parse: (data: unknown) => T },
  operationName: string,
): T {
  let raw: unknown
  try {
    raw = JSON.parse(content)
  } catch {
    logger.error({ content: content.slice(0, 200), operationName }, 'Groq returned invalid JSON')
    throw new Error(`Invalid JSON from Groq: ${content.slice(0, 100)}`)
  }

  try {
    return schema.parse(raw)
  } catch (err) {
    logger.error({ err, raw, operationName }, 'Groq output failed schema validation')
    throw new Error(`Groq output validation failed for ${operationName}`)
  }
}

// ─── Public API ───────────────────────────────────────────────────────────────

export interface AnalysisResult extends AnalysisOutput {
  tokensUsed: number
  costMicrocents: number
  latencyMs: number
  modelUsed: string
  cacheHit: boolean
  promptVersion: PromptVersion
}

export interface MatchResult extends MatchOutput {
  tokensUsed: number
  costMicrocents: number
  latencyMs: number
  modelUsed: string
  cacheHit: boolean
  promptVersion: PromptVersion
}

const PROMPT_VERSION: PromptVersion = 'v1'

export const groqService = {
  async analyzeResume(
    resumeText: string,
    userId: string,
    analysisId?: string,
  ): Promise<AnalysisResult> {
    const start = Date.now()

    if (analysisId) await progressPublisher.publish(analysisId, { status: 'PARSING' })

    const chunkedText = chunkResumeForAnalysis(resumeText, TOKEN_BUDGETS.ANALYSIS_INPUT)

    const cached = await aiCache.getAnalysis(chunkedText)
    if (cached) {
      const latencyMs = Date.now() - start
      await aiMetrics.record({ operation: 'analysis', model: 'cache', latencyMs, cacheHit: true, success: true, promptVersion: PROMPT_VERSION })
      if (analysisId) await progressPublisher.publish(analysisId, { status: 'COMPLETED', result: cached })
      return { ...cached, tokensUsed: 0, costMicrocents: 0, latencyMs, modelUsed: 'cache', cacheHit: true, promptVersion: PROMPT_VERSION }
    }

    if (analysisId) await progressPublisher.publish(analysisId, { status: 'ANALYZING' })

    const prompt = analysisPrompts[PROMPT_VERSION]
    let tokensUsed = 0
    let promptTokens = 0
    let completionTokens = 0

    const { result: output, model, attempts } = await callWithRetry<AnalysisOutput>(
      async (currentModel) => {
        const response = await groq.chat.completions.create({
          model: currentModel,
          max_tokens: TOKEN_BUDGETS.ANALYSIS_OUTPUT,
          temperature: 0.3,
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: prompt.system },
            { role: 'user', content: prompt.user(chunkedText) },
          ],
        })

        const content = response.choices[0]?.message?.content
        if (!content) throw new Error('Empty response from Groq')

        tokensUsed = response.usage?.total_tokens ?? 0
        promptTokens = response.usage?.prompt_tokens ?? 0
        completionTokens = response.usage?.completion_tokens ?? 0

        return parseAndValidate(content, analysisOutputSchema, 'analyzeResume')
      },
      'analyzeResume',
    )

    const latencyMs = Date.now() - start
    const costMicrocents = calculateCost(model, promptTokens, completionTokens)

    logger.info({ analysisId, model, attempts, latencyMs, tokensUsed, costMicrocents }, 'Analysis completed')

    await aiCache.setAnalysis(chunkedText, output)

    await Promise.all([
      costTracker.record(userId, 'analysis', { model, promptTokens, completionTokens, totalTokens: tokensUsed, costMicrocents }),
      aiMetrics.record({ operation: 'analysis', model, latencyMs, cacheHit: false, success: true, promptVersion: PROMPT_VERSION }),
    ])

    if (analysisId) await progressPublisher.publish(analysisId, { status: 'COMPLETED', result: output })

    return { ...output, tokensUsed, costMicrocents, latencyMs, modelUsed: model, cacheHit: false, promptVersion: PROMPT_VERSION }
  },

  async matchResumeToJob(
    resumeText: string,
    jobText: string,
    userId: string,
    matchId?: string,
  ): Promise<MatchResult> {
    const start = Date.now()

    const chunkedResume = chunkResumeForAnalysis(resumeText, TOKEN_BUDGETS.MATCH_RESUME)
    const truncatedJob = truncateToTokenBudget(jobText, TOKEN_BUDGETS.MATCH_JOB)

    const cached = await aiCache.getMatch(chunkedResume, truncatedJob)
    if (cached) {
      const latencyMs = Date.now() - start
      await aiMetrics.record({ operation: 'match', model: 'cache', latencyMs, cacheHit: true, success: true, promptVersion: PROMPT_VERSION })
      if (matchId) await progressPublisher.publish(matchId, { status: 'COMPLETED', result: cached })
      return { ...cached, tokensUsed: 0, costMicrocents: 0, latencyMs, modelUsed: 'cache', cacheHit: true, promptVersion: PROMPT_VERSION }
    }

    const prompt = matchPrompts[PROMPT_VERSION]
    let tokensUsed = 0
    let promptTokens = 0
    let completionTokens = 0

    const { result: output, model, attempts } = await callWithRetry<MatchOutput>(
      async (currentModel) => {
        const response = await groq.chat.completions.create({
          model: currentModel,
          max_tokens: TOKEN_BUDGETS.MATCH_OUTPUT,
          temperature: 0.2,
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: prompt.system },
            { role: 'user', content: prompt.user(chunkedResume, truncatedJob) },
          ],
        })

        const content = response.choices[0]?.message?.content
        if (!content) throw new Error('Empty response from Groq')

        tokensUsed = response.usage?.total_tokens ?? 0
        promptTokens = response.usage?.prompt_tokens ?? 0
        completionTokens = response.usage?.completion_tokens ?? 0

        return parseAndValidate(content, matchOutputSchema, 'matchResumeToJob')
      },
      'matchResumeToJob',
    )

    const latencyMs = Date.now() - start
    const costMicrocents = calculateCost(model, promptTokens, completionTokens)

    logger.info({ matchId, model, attempts, latencyMs, tokensUsed, costMicrocents }, 'Match scoring completed')

    await aiCache.setMatch(chunkedResume, truncatedJob, output)

    await Promise.all([
      costTracker.record(userId, 'match', { model, promptTokens, completionTokens, totalTokens: tokensUsed, costMicrocents }),
      aiMetrics.record({ operation: 'match', model, latencyMs, cacheHit: false, success: true, promptVersion: PROMPT_VERSION }),
    ])

    if (matchId) await progressPublisher.publish(matchId, { status: 'COMPLETED', result: output })

    return { ...output, tokensUsed, costMicrocents, latencyMs, modelUsed: model, cacheHit: false, promptVersion: PROMPT_VERSION }
  },

  async extractSkills(text: string, userId: string): Promise<SkillExtractionOutput> {
    const truncated = truncateToTokenBudget(text, 3000)
    const prompt = skillExtractionPrompts[PROMPT_VERSION]

    const { result } = await callWithRetry<SkillExtractionOutput>(
      async () => {
        const response = await groq.chat.completions.create({
          model: MODELS.FALLBACK,
          max_tokens: 500,
          temperature: 0.1,
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: prompt.system },
            { role: 'user', content: prompt.user(truncated) },
          ],
        })

        const content = response.choices[0]?.message?.content
        if (!content) throw new Error('Empty response from Groq')

        const tokensUsed = response.usage?.total_tokens ?? 0
        const costMicrocents = calculateCost(
          MODELS.FALLBACK,
          response.usage?.prompt_tokens ?? 0,
          response.usage?.completion_tokens ?? 0,
        )
        await costTracker.record(userId, 'skill_extraction', {
          model: MODELS.FALLBACK,
          promptTokens: response.usage?.prompt_tokens ?? 0,
          completionTokens: response.usage?.completion_tokens ?? 0,
          totalTokens: tokensUsed,
          costMicrocents,
        })

        return parseAndValidate(content, skillExtractionOutputSchema, 'extractSkills')
      },
      'extractSkills',
    )

    return result
  },
}
