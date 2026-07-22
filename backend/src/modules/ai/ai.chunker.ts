// Approximate tokens from characters — GPT tokenizer averages ~4 chars/token
// We use 3.5 to be conservative (code and special chars tokenize more)
const CHARS_PER_TOKEN = 3.5

export function estimateTokens(text: string): number {
  return Math.ceil(text.length / CHARS_PER_TOKEN)
}

export function truncateToTokenBudget(text: string, maxTokens: number): string {
  const maxChars = Math.floor(maxTokens * CHARS_PER_TOKEN)
  if (text.length <= maxChars) return text

  // Find the last sentence boundary before the limit to avoid mid-sentence cuts
  const truncated = text.slice(0, maxChars)
  const lastPeriod = truncated.lastIndexOf('.')
  const lastNewline = truncated.lastIndexOf('\n')
  const boundary = Math.max(lastPeriod, lastNewline)

  return boundary > maxChars * 0.8
    ? truncated.slice(0, boundary + 1).trim()
    : truncated.trim() + '...'
}

// ─── Section-aware resume chunker ────────────────────────────────────────────

// Section headers commonly found in resumes — order matters (priority order)
const SECTION_PATTERNS: Array<{ name: string; pattern: RegExp; weight: number }> = [
  { name: 'contact',    pattern: /^(contact|personal|info)/i,                    weight: 0.05 },
  { name: 'summary',    pattern: /^(summary|objective|profile|about)/i,          weight: 0.15 },
  { name: 'experience', pattern: /^(experience|work|employment|history|career)/i, weight: 0.40 },
  { name: 'skills',     pattern: /^(skills|technical|technologies|competencies)/i, weight: 0.25 },
  { name: 'education',  pattern: /^(education|academic|degree|university)/i,     weight: 0.10 },
  { name: 'other',      pattern: /.*/,                                            weight: 0.05 },
]

interface ResumeSection {
  name: string
  content: string
  weight: number
}

function detectSections(text: string): ResumeSection[] {
  const lines = text.split('\n')
  const sections: ResumeSection[] = []
  let currentSection: ResumeSection = { name: 'other', content: '', weight: 0.05 }

  for (const line of lines) {
    const trimmed = line.trim()

    // A section header is a short line (< 50 chars) that matches a known pattern
    if (trimmed.length > 0 && trimmed.length < 50) {
      const match = SECTION_PATTERNS.find((p) => p.pattern.test(trimmed))
      if (match && match.name !== currentSection.name) {
        if (currentSection.content.trim()) sections.push(currentSection)
        currentSection = { name: match.name, content: trimmed + '\n', weight: match.weight }
        continue
      }
    }

    currentSection.content += line + '\n'
  }

  if (currentSection.content.trim()) sections.push(currentSection)
  return sections
}

export function chunkResumeForAnalysis(text: string, maxTokens: number): string {
  const totalChars = Math.floor(maxTokens * CHARS_PER_TOKEN)

  // If the whole text fits, return it as-is
  if (text.length <= totalChars) return text

  const sections = detectSections(text)

  // Allocate character budget per section based on weight
  const chunks: string[] = []
  let usedChars = 0

  for (const section of sections) {
    const budget = Math.floor(totalChars * section.weight)
    const content = section.content.length <= budget
      ? section.content
      : truncateToTokenBudget(section.content, Math.floor(budget / CHARS_PER_TOKEN))

    chunks.push(content)
    usedChars += content.length
  }

  // If we have remaining budget, expand the experience section
  const remaining = totalChars - usedChars
  if (remaining > 0) {
    const expIdx = chunks.findIndex((_, i) => sections[i]?.name === 'experience')
    if (expIdx >= 0 && sections[expIdx]) {
      const extra = sections[expIdx].content.slice(chunks[expIdx]!.length, chunks[expIdx]!.length + remaining)
      chunks[expIdx] = (chunks[expIdx] ?? '') + extra
    }
  }

  return chunks.join('\n').trim()
}
