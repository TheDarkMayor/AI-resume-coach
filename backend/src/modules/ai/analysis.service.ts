import { prisma } from '../../shared/utils/prisma'
import { AppError } from '../../shared/errors/AppError'
import { queueService } from '../queues/queue.service'
import { parsePaginationParams, encodeCursor, decodeCursor } from '../../shared/utils/pagination'

export const analysisService = {
  async triggerAnalysis(userId: string, resumeId: string, versionId: string) {
    // Verify ownership
    const version = await prisma.resumeVersion.findFirst({
      where: { id: versionId, resumeId, resume: { userId } },
      select: { id: true, parsedText: true },
    })

    if (!version) throw AppError.notFound('Resume version')
    if (!version.parsedText) {
      throw AppError.unprocessable('Resume text could not be extracted. Please re-upload the file.')
    }

    const analysis = await prisma.aIAnalysis.create({
      data: { 
        versionId, 
        status: 'PENDING',
        skillsFound: [],
        gaps: [],
      },
      select: { id: true, status: true },
    })

    await queueService.enqueueAnalysis({ analysisId: analysis.id, versionId, userId })

    return { analysisId: analysis.id, status: analysis.status }
  },

  async getAnalysis(userId: string, analysisId: string) {
    const analysis = await prisma.aIAnalysis.findFirst({
      where: { id: analysisId, version: { resume: { userId } } },
    })

    if (!analysis) throw AppError.notFound('Analysis')
    return analysis
  },

  async listAnalyses(userId: string, resumeId: string, versionId: string, query: Record<string, unknown>) {
    const version = await prisma.resumeVersion.findFirst({
      where: { id: versionId, resumeId, resume: { userId } },
    })

    if (!version) throw AppError.notFound('Version')

    const { limit, cursor } = parsePaginationParams(query)

    const analyses = await prisma.aIAnalysis.findMany({
      where: {
        versionId,
        ...(cursor ? { createdAt: { lt: new Date(decodeCursor(cursor).createdAt) } } : {}),
      },
      take: limit + 1,
      orderBy: { createdAt: 'desc' },
      select: { id: true, status: true, modelUsed: true, scoreOverall: true, createdAt: true },
    })

    const hasNextPage = analyses.length > limit
    const items = hasNextPage ? analyses.slice(0, limit) : analyses
    const nextCursor =
      hasNextPage && items.length > 0
        ? encodeCursor({ id: items[items.length - 1]!.id, createdAt: items[items.length - 1]!.createdAt.toISOString() })
        : undefined

    return { analyses: items, pagination: { cursor: nextCursor, hasNextPage, limit } }
  },
}
