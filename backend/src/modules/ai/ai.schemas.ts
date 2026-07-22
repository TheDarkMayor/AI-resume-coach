import { z } from 'zod'

// ─── Shared ───────────────────────────────────────────────────────────────────

const prioritySchema = z.enum(['HIGH', 'MEDIUM', 'LOW'])

// Clamp a number to [min, max] — models sometimes return 101 or -3
function clampedInt(min: number, max: number) {
  return z
    .number()
    .or(z.string().regex(/^\d+$/).transform(Number))
    .pipe(z.number().min(min).max(max))
    .catch(50) // safe default if model returns garbage
}

// ─── Resume Analysis Output ───────────────────────────────────────────────────

const suggestionSchema = z.object({
  section: z.string().min(1).max(100).catch('General'),
  suggestion: z.string().min(1).max(500),
  priority: prioritySchema.catch('MEDIUM'),
})

export const analysisOutputSchema = z.object({
  scoreOverall: clampedInt(0, 100),
  scoreBreakdown: z
    .object({
      clarity: clampedInt(0, 100),
      impact: clampedInt(0, 100),
      relevance: clampedInt(0, 100),
      formatting: clampedInt(0, 100),
    })
    .catch({ clarity: 50, impact: 50, relevance: 50, formatting: 50 }),
  skillsFound: z
    .array(z.string().min(1).max(100))
    .max(50)
    .catch([]),
  gaps: z
    .array(z.string().min(1).max(200))
    .max(20)
    .catch([]),
  suggestions: z
    .array(suggestionSchema)
    .max(10)
    .catch([]),
  summary: z.string().max(500).catch(''),
})

export type AnalysisOutput = z.infer<typeof analysisOutputSchema>

// ─── Match Score Output ───────────────────────────────────────────────────────

const matchSuggestionSchema = z.object({
  priority: prioritySchema.catch('MEDIUM'),
  text: z.string().min(1).max(500),
})

export const matchOutputSchema = z.object({
  score: clampedInt(0, 100),
  breakdown: z
    .object({
      skills: clampedInt(0, 100),
      experience: clampedInt(0, 100),
      keywords: clampedInt(0, 100),
      formatting: clampedInt(0, 100),
    })
    .catch({ skills: 50, experience: 50, keywords: 50, formatting: 50 }),
  matchedKeywords: z.array(z.string().max(100)).max(30).catch([]),
  missingKeywords: z.array(z.string().max(100)).max(30).catch([]),
  suggestions: z.array(matchSuggestionSchema).max(10).catch([]),
  summary: z.string().max(500).catch(''),
})

export type MatchOutput = z.infer<typeof matchOutputSchema>

// ─── Skill Extraction Output ──────────────────────────────────────────────────

export const skillExtractionOutputSchema = z.object({
  technical: z.array(z.string().max(100)).max(50).catch([]),
  soft: z.array(z.string().max(100)).max(20).catch([]),
  tools: z.array(z.string().max(100)).max(30).catch([]),
  certifications: z.array(z.string().max(200)).max(10).catch([]),
})

export type SkillExtractionOutput = z.infer<typeof skillExtractionOutputSchema>
