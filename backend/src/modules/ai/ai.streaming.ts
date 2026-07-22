import { redis } from '../../shared/utils/redis'
import { logger } from '../../shared/utils/logger'

export type ProgressEvent =
  | { status: 'QUEUED' }
  | { status: 'PROCESSING' }
  | { status: 'PARSING' }
  | { status: 'ANALYZING' }
  | { status: 'COMPLETED'; result: object }
  | { status: 'FAILED'; error: string }

function channelKey(analysisId: string): string {
  return `ai:progress:${analysisId}`
}

export const progressPublisher = {
  async publish(analysisId: string, event: ProgressEvent): Promise<void> {
    try {
      await redis.publish(channelKey(analysisId), JSON.stringify(event))
    } catch (err) {
      logger.warn({ err, analysisId }, 'Failed to publish progress event')
    }
  },
}

// ─── SSE subscription (used by the API server route handler) ─────────────────

import IORedis from 'ioredis'
import { config } from '../../shared/utils/config'
import { Response } from 'express'

export function streamAnalysisProgress(analysisId: string, res: Response): void {
  // Create a dedicated subscriber connection — cannot use the shared redis client
  // because subscribing puts the connection into subscriber mode (no other commands)
  const subscriber = new IORedis(config.redis.url, {
    maxRetriesPerRequest: null,
    enableReadyCheck: false,
  })

  // SSE headers
  res.setHeader('Content-Type', 'text/event-stream')
  res.setHeader('Cache-Control', 'no-cache')
  res.setHeader('Connection', 'keep-alive')
  res.setHeader('X-Accel-Buffering', 'no') // Disable nginx buffering
  res.flushHeaders()

  // Send a heartbeat every 15s to keep the connection alive through proxies
  const heartbeat = setInterval(() => {
    res.write(': heartbeat\n\n')
  }, 15_000)

  const channel = channelKey(analysisId)

  subscriber.subscribe(channel, (err) => {
    if (err) {
      logger.error({ err, analysisId }, 'SSE subscribe failed')
      res.end()
      return
    }
  })

  subscriber.on('message', (_channel: string, message: string) => {
    res.write(`data: ${message}\n\n`)

    // Close the stream when the job reaches a terminal state
    try {
      const event = JSON.parse(message) as ProgressEvent
      if (event.status === 'COMPLETED' || event.status === 'FAILED') {
        cleanup()
      }
    } catch {
      // Ignore parse errors in the SSE handler
    }
  })

  // Clean up when the client disconnects
  res.on('close', cleanup)

  // Auto-close after 5 minutes — prevents zombie connections
  const timeout = setTimeout(cleanup, 5 * 60 * 1000)

  function cleanup() {
    clearInterval(heartbeat)
    clearTimeout(timeout)
    subscriber.unsubscribe(channel).catch(() => {})
    subscriber.quit().catch(() => {})
    if (!res.writableEnded) res.end()
  }
}
