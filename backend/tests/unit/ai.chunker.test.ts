import { describe, it, expect } from 'vitest'
import { estimateTokens, truncateToTokenBudget, chunkResumeForAnalysis } from '../../src/modules/ai/ai.chunker'

describe('estimateTokens', () => {
  it('estimates tokens from character count', () => {
    // 350 chars / 3.5 chars per token = 100 tokens
    const text = 'a'.repeat(350)
    expect(estimateTokens(text)).toBe(100)
  })

  it('rounds up', () => {
    expect(estimateTokens('abc')).toBe(1) // 3 / 3.5 = 0.857 → ceil = 1
  })
})

describe('truncateToTokenBudget', () => {
  it('returns text unchanged when within budget', () => {
    const text = 'Short text.'
    expect(truncateToTokenBudget(text, 1000)).toBe(text)
  })

  it('truncates at sentence boundary when possible', () => {
    const text = 'First sentence. Second sentence. Third sentence that is very long and goes on.'
    const result = truncateToTokenBudget(text, 10) // ~35 chars budget
    expect(result.endsWith('.')).toBe(true)
    expect(result.length).toBeLessThan(text.length)
  })

  it('does not exceed the token budget', () => {
    const text = 'x'.repeat(10000)
    const maxTokens = 100
    const result = truncateToTokenBudget(text, maxTokens)
    expect(estimateTokens(result)).toBeLessThanOrEqual(maxTokens + 5) // +5 for boundary rounding
  })
})

describe('chunkResumeForAnalysis', () => {
  it('returns full text when within budget', () => {
    const text = 'Short resume text.'
    expect(chunkResumeForAnalysis(text, 6000)).toBe(text)
  })

  it('truncates long resumes to fit within token budget', () => {
    const longResume = `
EXPERIENCE
${'Software Engineer at Acme Corp. Built scalable systems. '.repeat(200)}

SKILLS
JavaScript TypeScript React Node.js PostgreSQL

EDUCATION
BS Computer Science, State University 2020
    `.trim()

    const result = chunkResumeForAnalysis(longResume, 500)
    expect(estimateTokens(result)).toBeLessThanOrEqual(500 * 1.1) // 10% tolerance for boundary rounding
  })

  it('preserves section structure in output', () => {
    const resume = `
EXPERIENCE
Led a team of 5 engineers.

SKILLS
TypeScript, React, Node.js

EDUCATION
BS Computer Science
    `.trim()

    const result = chunkResumeForAnalysis(resume, 6000)
    expect(result).toContain('EXPERIENCE')
    expect(result).toContain('SKILLS')
    expect(result).toContain('EDUCATION')
  })
})
