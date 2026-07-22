import { redis } from '../../shared/utils/redis'
import { logger } from '../../shared/utils/logger'

export type CircuitState = 'CLOSED' | 'OPEN' | 'HALF_OPEN'

interface CircuitBreakerOptions {
  name: string
  failureThreshold: number   // consecutive failures before opening
  successThreshold: number   // consecutive successes in HALF_OPEN before closing
  openTtlSeconds: number     // how long to stay OPEN before trying HALF_OPEN
}

const DEFAULTS: Omit<CircuitBreakerOptions, 'name'> = {
  failureThreshold: 5,
  successThreshold: 1,
  openTtlSeconds: 60,
}

function keys(name: string) {
  return {
    state: `circuit:${name}:state`,
    failures: `circuit:${name}:failures`,
    successes: `circuit:${name}:successes`,
  }
}

export const circuitBreaker = {
  async getState(name: string): Promise<CircuitState> {
    const state = await redis.get(keys(name).state)
    return (state as CircuitState | null) ?? 'CLOSED'
  },

  async recordSuccess(name: string, opts = DEFAULTS): Promise<void> {
    const k = keys(name)
    const state = await circuitBreaker.getState(name)

    if (state === 'HALF_OPEN') {
      const successes = await redis.incr(k.successes)
      if (successes >= opts.successThreshold) {
        await redis.del(k.state, k.failures, k.successes)
        logger.info({ circuit: name }, 'Circuit breaker CLOSED — service recovered')
      }
    } else {
      // Reset failure counter on success in CLOSED state
      await redis.del(k.failures)
    }
  },

  async recordFailure(name: string, opts = DEFAULTS): Promise<CircuitState> {
    const k = keys(name)
    const failures = await redis.incr(k.failures)

    if (failures >= opts.failureThreshold) {
      // Transition to OPEN
      await redis.set(k.state, 'OPEN', 'EX', opts.openTtlSeconds)
      await redis.del(k.failures, k.successes)
      logger.warn({ circuit: name, failures }, 'Circuit breaker OPEN — too many failures')
      return 'OPEN'
    }

    return 'CLOSED'
  },

  // Called when the OPEN TTL expires — Redis key deletion transitions to HALF_OPEN
  async transitionToHalfOpen(name: string): Promise<void> {
    const k = keys(name)
    const state = await redis.get(k.state)
    // If the OPEN key expired, Redis returns null — treat as HALF_OPEN
    if (!state) {
      await redis.set(k.state, 'HALF_OPEN', 'EX', 30)
      logger.info({ circuit: name }, 'Circuit breaker HALF_OPEN — testing recovery')
    }
  },

  async isOpen(name: string): Promise<boolean> {
    const state = await circuitBreaker.getState(name)
    if (state === 'OPEN') return true
    if (!state) {
      // TTL expired — transition to HALF_OPEN
      await circuitBreaker.transitionToHalfOpen(name)
      return false
    }
    return false
  },
}
