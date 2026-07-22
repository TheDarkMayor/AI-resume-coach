import { describe, it, expect } from 'vitest'
import { analysisPrompts, matchPrompts, skillExtractionPrompts, TOKEN_BUDGETS } from '../../src/modules/ai/ai.prompts'

describe('analysisPrompts.v1', () => {
  const prompt = analysisPrompts.v1

  it('system prompt contains the JSON schema', () => {
    expect(prompt.system).toContain('scoreOverall')
    expect(prompt.system).toContain('skillsFound')
    expect(prompt.system).toContain('suggestions')
    expect(prompt.system).toContain('gaps')
  })

  it('system prompt contains scoring guide', () => {
    expect(prompt.system).toContain('90-100')
    expect(prompt.system).toContain('0-29')
  })

  it('user function injects resume text', () => {
    const result = prompt.user('My resume content here')
    expect(result).toContain('My resume content here')
  })

  it('user function is a pure function', () => {
    const a = prompt.user('resume A')
    const b = prompt.user('resume B')
    expect(a).not.toBe(b)
    expect(a).toContain('resume A')
    expect(b).toContain('resume B')
  })
})

describe('matchPrompts.v1', () => {
  const prompt = matchPrompts.v1

  it('system prompt contains match schema fields', () => {
    expect(prompt.system).toContain('score')
    expect(prompt.system).toContain('breakdown')
    expect(prompt.system).toContain('matchedKeywords')
    expect(prompt.system).toContain('missingKeywords')
  })

  it('user function includes both resume and job text', () => {
    const result = prompt.user('my resume', 'job description')
    expect(result).toContain('my resume')
    expect(result).toContain('job description')
  })
})

describe('TOKEN_BUDGETS', () => {
  it('analysis input budget is larger than output budget', () => {
    expect(TOKEN_BUDGETS.ANALYSIS_INPUT).toBeGreaterThan(TOKEN_BUDGETS.ANALYSIS_OUTPUT)
  })

  it('all budgets are positive integers', () => {
    for (const value of Object.values(TOKEN_BUDGETS)) {
      expect(value).toBeGreaterThan(0)
      expect(Number.isInteger(value)).toBe(true)
    }
  })
})

describe('skillExtractionPrompts.v1', () => {
  const prompt = skillExtractionPrompts.v1

  it('system prompt contains all skill categories', () => {
    expect(prompt.system).toContain('technical')
    expect(prompt.system).toContain('soft')
    expect(prompt.system).toContain('tools')
    expect(prompt.system).toContain('certifications')
  })
})
