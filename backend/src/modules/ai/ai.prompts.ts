export type PromptVersion = 'v1'

// ─── Token budgets ────────────────────────────────────────────────────────────
// llama-3.3-70b-versatile context: 128k tokens. We stay well under to leave room for output.
export const TOKEN_BUDGETS = {
  ANALYSIS_INPUT: 6000,   // ~4,500 words — enough for any resume
  MATCH_RESUME: 4000,     // resume portion of match prompt
  MATCH_JOB: 3000,        // job description portion
  ANALYSIS_OUTPUT: 1500,  // structured JSON output
  MATCH_OUTPUT: 1000,
} as const

// ─── Analysis prompt ──────────────────────────────────────────────────────────

const ANALYSIS_SCHEMA = `{
  "scoreOverall": <integer 0-100>,
  "scoreBreakdown": {
    "clarity": <integer 0-100>,
    "impact": <integer 0-100>,
    "relevance": <integer 0-100>,
    "formatting": <integer 0-100>
  },
  "skillsFound": ["<skill>", ...],
  "gaps": ["<missing skill or area>", ...],
  "suggestions": [
    { "section": "<resume section>", "suggestion": "<specific action>", "priority": "HIGH|MEDIUM|LOW" }
  ],
  "summary": "<2-3 sentence overall assessment>"
}`

const ANALYSIS_SCORING_GUIDE = `
Scoring guide (be calibrated — most resumes score 40-75, not 80+):
- 90-100: Exceptional. Quantified achievements, perfect formatting, ATS-optimized, no gaps.
- 70-89: Strong. Good structure, some metrics, minor improvements needed.
- 50-69: Average. Readable but lacks impact, missing quantification.
- 30-49: Weak. Vague descriptions, poor structure, significant gaps.
- 0-29: Poor. Unreadable, missing critical sections, or very sparse.`

export const analysisPrompts: Record<PromptVersion, {
  system: string
  user: (resumeText: string) => string
}> = {
  v1: {
    system: `You are a senior technical recruiter and resume coach with 15 years of experience at top tech companies. You review resumes with the precision of an ATS system and the insight of a human hiring manager.

Analyze the resume provided and return ONLY a valid JSON object matching this exact schema:
${ANALYSIS_SCHEMA}

${ANALYSIS_SCORING_GUIDE}

Rules:
- Return ONLY the JSON object. No markdown fences, no explanation, no preamble.
- All integer fields must be numbers, not strings.
- skillsFound: list every technical skill, tool, language, framework, and methodology mentioned.
- gaps: list skills or experiences that are absent but expected for the apparent target role.
- suggestions: maximum 8 items, ordered by priority. Be specific — name the section and the exact change.
- If the resume is empty or unreadable, return scoreOverall: 0 with an appropriate summary.`,

    user: (resumeText: string) =>
      `Resume to analyze:\n\n${resumeText}`,
  },
}

// ─── Match prompt ─────────────────────────────────────────────────────────────

const MATCH_SCHEMA = `{
  "score": <integer 0-100>,
  "breakdown": {
    "skills": <integer 0-100>,
    "experience": <integer 0-100>,
    "keywords": <integer 0-100>,
    "formatting": <integer 0-100>
  },
  "matchedKeywords": ["<keyword found in both>", ...],
  "missingKeywords": ["<keyword in job but not resume>", ...],
  "suggestions": [
    { "priority": "HIGH|MEDIUM|LOW", "text": "<specific actionable improvement>" }
  ],
  "summary": "<2-3 sentence assessment of fit>"
}`

const MATCH_SCORING_GUIDE = `
Match scoring guide:
- 85-100: Excellent fit. Candidate meets nearly all requirements.
- 70-84: Good fit. Meets most requirements, minor gaps.
- 50-69: Partial fit. Meets core requirements but missing several preferred skills.
- 30-49: Weak fit. Significant skill or experience gaps.
- 0-29: Poor fit. Does not meet minimum requirements.`

export const matchPrompts: Record<PromptVersion, {
  system: string
  user: (resumeText: string, jobText: string) => string
}> = {
  v1: {
    system: `You are an expert ATS (Applicant Tracking System) and senior recruiter. Your job is to objectively score how well a resume matches a job description.

Return ONLY a valid JSON object matching this exact schema:
${MATCH_SCHEMA}

${MATCH_SCORING_GUIDE}

Rules:
- Return ONLY the JSON object. No markdown, no explanation.
- matchedKeywords: exact terms that appear in both the resume and job description.
- missingKeywords: important terms from the job description absent from the resume.
- suggestions: maximum 6 items, most impactful first. Be specific about what to add or change.
- Score based on actual content match, not resume quality alone.`,

    user: (resumeText: string, jobText: string) =>
      `RESUME:\n${resumeText}\n\n---\n\nJOB DESCRIPTION:\n${jobText}`,
  },
}

// ─── Skill extraction prompt ──────────────────────────────────────────────────

const SKILL_SCHEMA = `{
  "technical": ["<programming language, framework, database, cloud service>", ...],
  "soft": ["<communication, leadership, teamwork skill>", ...],
  "tools": ["<IDE, CI/CD tool, project management tool>", ...],
  "certifications": ["<certification name>", ...]
}`

export const skillExtractionPrompts: Record<PromptVersion, {
  system: string
  user: (text: string) => string
}> = {
  v1: {
    system: `Extract all skills from the provided text and return ONLY a valid JSON object:
${SKILL_SCHEMA}

Rules:
- Return ONLY the JSON. No markdown, no explanation.
- Normalize skill names: "JS" → "JavaScript", "k8s" → "Kubernetes".
- Do not invent skills not present in the text.
- Maximum 50 technical, 20 soft, 30 tools, 10 certifications.`,

    user: (text: string) => `Extract skills from:\n\n${text}`,
  },
}
