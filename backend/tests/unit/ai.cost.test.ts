import { describe, it, expect } from 'vitest'
import { calculateCost } from '../../src/modules/ai/ai.cost'

describe('calculateCost', () => {
  it('calculates gpt-4o cost correctly', () => {
    // 1000 prompt tokens at $5/1M = 0.005 USD = 500 microcents
    // 500 completion tokens at $15/1M = 0.0075 USD = 750 microcents
    // Total = 1250 microcents
    const cost = calculateCost('gpt-4o', 1000, 500)
    expect(cost).toBe(1250)
  })

  it('calculates gpt-4o-mini cost correctly', () => {
    // 1000 prompt tokens at $0.15/1M = 0.00015 USD = 15 microcents
    // 500 completion tokens at $0.60/1M = 0.0003 USD = 30 microcents
    // Total = 45 microcents
    const cost = calculateCost('gpt-4o-mini', 1000, 500)
    expect(cost).toBe(45)
  })

  it('returns integer (no floating point)', () => {
    const cost = calculateCost('gpt-4o', 1, 1)
    expect(Number.isInteger(cost)).toBe(true)
  })

  it('returns 0 for 0 tokens', () => {
    expect(calculateCost('gpt-4o', 0, 0)).toBe(0)
  })

  it('falls back to gpt-4o-mini pricing for unknown model', () => {
    const knownCost = calculateCost('gpt-4o-mini', 1000, 500)
    const unknownCost = calculateCost('unknown-model-xyz', 1000, 500)
    expect(unknownCost).toBe(knownCost)
  })
})
