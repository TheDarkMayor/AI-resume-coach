import { describe, it, expect } from 'vitest'
import { analysisOutputSchema, matchOutputSchema } from '../../src/modules/ai/ai.schemas'

describe('analysisOutputSchema', () => {
  const validOutput = {
    scoreOverall: 75,
    scoreBreakdown: { clarity: 80, impact: 70, relevance: 75, formatting: 85 },
    skillsFound: ['TypeScript', 'React'],
    gaps: ['Kubernetes'],
    suggestions: [{ section: 'Experience', suggestion: 'Add metrics', priority: 'HIGH' }],
    summary: 'Strong candidate with good technical skills.',
  }

  it('accepts valid output', () => {
    const result = analysisOutputSchema.parse(validOutput)
    expect(result.scoreOverall).toBe(75)
    expect(result.skillsFound).toEqual(['TypeScript', 'React'])
  })

  it('coerces string numbers to integers', () => {
    const result = analysisOutputSchema.parse({ ...validOutput, scoreOverall: '82' })
    expect(result.scoreOverall).toBe(82)
  })

  it('clamps score above 100 to 50 (safe default)', () => {
    // .catch(50) fires when the value fails the .max(100) check
    const result = analysisOutputSchema.parse({ ...validOutput, scoreOverall: 150 })
    expect(result.scoreOverall).toBe(50)
  })

  it('clamps score below 0 to 50 (safe default)', () => {
    const result = analysisOutputSchema.parse({ ...validOutput, scoreOverall: -10 })
    expect(result.scoreOverall).toBe(50)
  })

  it('defaults skillsFound to [] when missing', () => {
    const { skillsFound: _, ...withoutSkills } = validOutput
    const result = analysisOutputSchema.parse(withoutSkills)
    expect(result.skillsFound).toEqual([])
  })

  it('defaults suggestions to [] when missing', () => {
    const { suggestions: _, ...withoutSuggestions } = validOutput
    const result = analysisOutputSchema.parse(withoutSuggestions)
    expect(result.suggestions).toEqual([])
  })

  it('defaults invalid priority to MEDIUM', () => {
    const result = analysisOutputSchema.parse({
      ...validOutput,
      suggestions: [{ section: 'Skills', suggestion: 'Add more', priority: 'CRITICAL' }],
    })
    expect(result.suggestions[0]?.priority).toBe('MEDIUM')
  })

  it('defaults scoreBreakdown on invalid input', () => {
    const result = analysisOutputSchema.parse({ ...validOutput, scoreBreakdown: 'invalid' })
    expect(result.scoreBreakdown).toEqual({ clarity: 50, impact: 50, relevance: 50, formatting: 50 })
  })
})

describe('matchOutputSchema', () => {
  const validMatch = {
    score: 78,
    breakdown: { skills: 85, experience: 70, keywords: 80, formatting: 75 },
    matchedKeywords: ['TypeScript', 'React'],
    missingKeywords: ['Kubernetes'],
    suggestions: [{ priority: 'HIGH', text: 'Add Kubernetes to skills section' }],
    summary: 'Good match with minor gaps.',
  }

  it('accepts valid match output', () => {
    const result = matchOutputSchema.parse(validMatch)
    expect(result.score).toBe(78)
    expect(result.matchedKeywords).toEqual(['TypeScript', 'React'])
  })

  it('defaults missing breakdown to safe values', () => {
    const { breakdown: _, ...withoutBreakdown } = validMatch
    const result = matchOutputSchema.parse(withoutBreakdown)
    expect(result.breakdown).toEqual({ skills: 50, experience: 50, keywords: 50, formatting: 50 })
  })

  it('defaults matchedKeywords to [] when absent', () => {
    const { matchedKeywords: _, ...without } = validMatch
    const result = matchOutputSchema.parse(without)
    expect(result.matchedKeywords).toEqual([])
  })
})
