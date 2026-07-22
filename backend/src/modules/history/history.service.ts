import { prisma } from '../../shared/utils/prisma'
import { Prisma } from '@prisma/client'
import { AppError } from '../../shared/errors/AppError'
import { queueService } from '../queues/queue.service'
import { parsePaginationParams, encodeCursor, decodeCursor } from '../../shared/utils/pagination'
import { z } from 'zod'

export const createJobSchema = z.object({
  title: z.string().min(2).max(200).trim(),
  company: z.string().max(200).trim().optional(),
  rawText: z.string().min(50, 'Job description too short').max(50000),
})

export const triggerMatchSchema = z.object({
  versionId: z.string().uuid(),
  jobDescId: z.string().uuid(),
})

export const historyService = {
  async listJobs(userId: string, query: Record<string, unknown>) {
    const { limit, cursor } = parsePaginationParams(query)

    const jobs = await prisma.jobDescription.findMany({
      where: {
        userId,
        ...(cursor ? { createdAt: { lt: new Date(decodeCursor(cursor).createdAt) } } : {}),
      },
      take: limit + 1,
      orderBy: { createdAt: 'desc' },
      select: { id: true, title: true, company: true, parsedSkills: true, createdAt: true },
    })

    const hasNextPage = jobs.length > limit
    const items = hasNextPage ? jobs.slice(0, limit) : jobs
    const nextCursor =
      hasNextPage && items.length > 0
        ? encodeCursor({ id: items[items.length - 1]!.id, createdAt: items[items.length - 1]!.createdAt.toISOString() })
        : undefined

    return { jobs: items, pagination: { cursor: nextCursor, hasNextPage, limit } }
  },

  async createJob(userId: string, input: z.infer<typeof createJobSchema>) {
    // Simple skill extraction — split on commas, bullets, and common separators
    const parsedSkills = extractSkills(input.rawText)

    return prisma.jobDescription.create({
      data: { userId, ...input, parsedSkills },
      select: { id: true, title: true, company: true, parsedSkills: true, createdAt: true },
    })
  },

  async getJob(userId: string, jobId: string) {
    const job = await prisma.jobDescription.findFirst({
      where: { id: jobId, userId },
    })
    if (!job) throw AppError.notFound('Job description')
    return job
  },

  async deleteJob(userId: string, jobId: string) {
    const job = await prisma.jobDescription.findFirst({ where: { id: jobId, userId } })
    if (!job) throw AppError.notFound('Job description')
    await prisma.jobDescription.delete({ where: { id: jobId } })
  },

  async triggerMatch(userId: string, input: z.infer<typeof triggerMatchSchema>, force = false) {
    // Verify both resources belong to the user
    const [version, jobDesc] = await Promise.all([
      prisma.resumeVersion.findFirst({
        where: { id: input.versionId, resume: { userId } },
        select: { id: true },
      }),
      prisma.jobDescription.findFirst({
        where: { id: input.jobDescId, userId },
        select: { id: true },
      }),
    ])

    if (!version) throw AppError.notFound('Resume version')
    if (!jobDesc) throw AppError.notFound('Job description')

    // Return existing score unless force=true
    if (!force) {
      const existing = await prisma.matchScore.findUnique({
        where: { versionId_jobDescId: { versionId: input.versionId, jobDescId: input.jobDescId } },
      })
      if (existing && existing.status === 'COMPLETED') {
        return { matchId: existing.id, status: existing.status, cached: true }
      }
    }

    const match = await prisma.matchScore.upsert({
      where: { versionId_jobDescId: { versionId: input.versionId, jobDescId: input.jobDescId } },
      create: { versionId: input.versionId, jobDescId: input.jobDescId, status: 'PENDING' },
      update: { status: 'PENDING', score: null, breakdown: Prisma.DbNull, suggestions: Prisma.DbNull, errorMessage: null },
      select: { id: true, status: true },
    })

    await queueService.enqueueMatch({
      matchId: match.id,
      versionId: input.versionId,
      jobDescId: input.jobDescId,
      userId,
    })

    return { matchId: match.id, status: match.status, cached: false }
  },

  async getMatch(userId: string, matchId: string) {
    const match = await prisma.matchScore.findFirst({
      where: {
        id: matchId,
        version: { resume: { userId } },
      },
      include: {
        jobDesc: { select: { id: true, title: true, company: true } },
      },
    })

    if (!match) throw AppError.notFound('Match score')
    return match
  },

  async listMatchesForVersion(userId: string, resumeId: string, versionId: string, query: Record<string, unknown>) {
    const version = await prisma.resumeVersion.findFirst({
      where: { id: versionId, resumeId, resume: { userId } },
    })
    if (!version) throw AppError.notFound('Version')

    const { limit, cursor } = parsePaginationParams(query)

    const matches = await prisma.matchScore.findMany({
      where: {
        versionId,
        ...(cursor ? { createdAt: { lt: new Date(decodeCursor(cursor).createdAt) } } : {}),
      },
      take: limit + 1,
      orderBy: { createdAt: 'desc' },
      include: { jobDesc: { select: { id: true, title: true, company: true } } },
    })

    const hasNextPage = matches.length > limit
    const items = hasNextPage ? matches.slice(0, limit) : matches
    const nextCursor =
      hasNextPage && items.length > 0
        ? encodeCursor({ id: items[items.length - 1]!.id, createdAt: items[items.length - 1]!.createdAt.toISOString() })
        : undefined

    return { matches: items, pagination: { cursor: nextCursor, hasNextPage, limit } }
  },
}

function extractSkills(text: string): string[] {
  // Naive extraction — in production, replace with a dedicated NLP call
  const common = [
    'JavaScript', 'TypeScript', 'Python', 'Java', 'Go', 'Rust', 'C++',
    'React', 'Node.js', 'PostgreSQL', 'MongoDB', 'Redis', 'Docker', 'Kubernetes',
    'AWS', 'GCP', 'Azure', 'GraphQL', 'REST', 'SQL', 'Git',
  ]
  return common.filter((skill) => text.toLowerCase().includes(skill.toLowerCase()))
}
