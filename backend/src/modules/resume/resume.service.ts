import { v4 as uuidv4 } from 'uuid'
import { prisma } from '../../shared/utils/prisma'
import { AppError } from '../../shared/errors/AppError'
import { storageService } from '../storage/storage.service'
import { parserService } from '../parser/parser.service'
import { parsePaginationParams, encodeCursor, decodeCursor } from '../../shared/utils/pagination'
import { CreateResumeInput, UpdateResumeInput } from './resume.schema'
import { validateFileBuffer } from './upload.config'

function getExtension(mimeType: string): string {
  return mimeType === 'application/pdf' ? 'pdf' : 'docx'
}

export const resumeService = {
  async listResumes(userId: string, query: Record<string, unknown>) {
    const { limit, cursor } = parsePaginationParams(query)

    const where = {
      userId,
      ...(query['isActive'] !== undefined ? { isActive: query['isActive'] === 'true' } : {}),
      ...(cursor
        ? { createdAt: { lt: new Date(decodeCursor(cursor).createdAt) } }
        : {}),
    }

    const resumes = await prisma.resume.findMany({
      where,
      take: limit + 1,
      orderBy: { createdAt: 'desc' },
      include: {
        versions: {
          orderBy: { versionNumber: 'desc' },
          take: 1,
          select: {
            id: true,
            versionNumber: true,
            createdAt: true,
            analyses: {
              where: { status: 'COMPLETED' },
              orderBy: { createdAt: 'desc' },
              take: 1,
              select: { scoreOverall: true },
            },
          },
        },
        _count: { select: { versions: true } },
      },
    })

    const hasNextPage = resumes.length > limit
    const items = hasNextPage ? resumes.slice(0, limit) : resumes
    const nextCursor =
      hasNextPage && items.length > 0
        ? encodeCursor({ id: items[items.length - 1]!.id, createdAt: items[items.length - 1]!.createdAt.toISOString() })
        : undefined

    return {
      resumes: items.map((r) => {
        const latestVer = r.versions[0] ?? null
        const scoreOverall = latestVer?.analyses?.[0]?.scoreOverall ?? null
        return {
          id: r.id,
          title: r.title,
          isActive: r.isActive,
          versionCount: r._count.versions,
          latestVersion: latestVer
            ? {
                versionNumber: latestVer.versionNumber,
                createdAt: latestVer.createdAt,
                scoreOverall,
              }
            : null,
          createdAt: r.createdAt,
        }
      }),
      pagination: { cursor: nextCursor, hasNextPage, limit },
    }
  },

  async createResume(userId: string, input: CreateResumeInput) {
    return prisma.resume.create({
      data: { userId, title: input.title },
      select: { id: true, title: true, isActive: true, createdAt: true },
    })
  },

  async getResume(userId: string, resumeId: string) {
    const resume = await prisma.resume.findFirst({
      where: { id: resumeId, userId },
      include: {
        versions: {
          orderBy: { versionNumber: 'desc' },
          select: { id: true, versionNumber: true, fileSize: true, mimeType: true, createdAt: true },
        },
      },
    })

    if (!resume) throw AppError.notFound('Resume')
    return resume
  },

  async updateResume(userId: string, resumeId: string, input: UpdateResumeInput) {
    const resume = await prisma.resume.findFirst({ where: { id: resumeId, userId } })
    if (!resume) throw AppError.notFound('Resume')

    return prisma.resume.update({
      where: { id: resumeId },
      data: input,
      select: { id: true, title: true, isActive: true, updatedAt: true },
    })
  },

  async deleteResume(userId: string, resumeId: string) {
    const resume = await prisma.resume.findFirst({
      where: { id: resumeId, userId },
      include: { versions: { select: { storageKey: true } } },
    })

    if (!resume) throw AppError.notFound('Resume')

    // Delete all S3 objects before removing DB records
    await Promise.all(resume.versions.map((v) => storageService.delete(v.storageKey)))
    await prisma.resume.delete({ where: { id: resumeId } })
  },

  async listVersions(userId: string, resumeId: string, query: Record<string, unknown>) {
    const resume = await prisma.resume.findFirst({ where: { id: resumeId, userId } })
    if (!resume) throw AppError.notFound('Resume')

    const { limit, cursor } = parsePaginationParams(query)

    const versions = await prisma.resumeVersion.findMany({
      where: {
        resumeId,
        ...(cursor ? { createdAt: { lt: new Date(decodeCursor(cursor).createdAt) } } : {}),
      },
      take: limit + 1,
      orderBy: { versionNumber: 'desc' },
      select: { id: true, versionNumber: true, fileSize: true, mimeType: true, createdAt: true },
    })

    const hasNextPage = versions.length > limit
    const items = hasNextPage ? versions.slice(0, limit) : versions
    const nextCursor =
      hasNextPage && items.length > 0
        ? encodeCursor({ id: items[items.length - 1]!.id, createdAt: items[items.length - 1]!.createdAt.toISOString() })
        : undefined

    return { versions: items, pagination: { cursor: nextCursor, hasNextPage, limit } }
  },

  async uploadVersion(
    userId: string,
    resumeId: string,
    file: Express.Multer.File,
  ) {
    // Single query: verify ownership AND get last version number together
    const resume = await prisma.resume.findFirst({
      where: { id: resumeId, userId },
      include: {
        versions: {
          orderBy: { versionNumber: 'desc' },
          take: 1,
          select: { versionNumber: true },
        },
      },
    })
    if (!resume) throw AppError.notFound('Resume')

    const versionId = uuidv4()
    const ext = getExtension(file.mimetype)
    const storageKey = storageService.buildStorageKey(userId, resumeId, versionId, ext)

    const versionNumber = (resume.versions[0]?.versionNumber ?? 0) + 1

    // Validate magic bytes — rejects spoofed Content-Type headers
    const validatedMime = validateFileBuffer(file.buffer, file.mimetype)

    // Parse text before uploading — fail fast if file is corrupt
    const parsedText = await parserService.extractText(file.buffer, validatedMime)

    // Upload to S3
    await storageService.upload(storageKey, file.buffer, file.mimetype)

    const version = await prisma.resumeVersion.create({
      data: {
        id: versionId,
        resumeId,
        versionNumber,
        storageKey,
        fileSize: file.size,
        mimeType: file.mimetype,
        parsedText,
      },
      select: { id: true, versionNumber: true, fileSize: true, mimeType: true, createdAt: true },
    })

    return version
  },

  async getVersion(userId: string, resumeId: string, versionId: string) {
    const version = await prisma.resumeVersion.findFirst({
      where: { id: versionId, resumeId, resume: { userId } },
      select: { id: true, versionNumber: true, storageKey: true, fileSize: true, mimeType: true, parsedText: true, createdAt: true },
    })

    if (!version) throw AppError.notFound('Version')

    const downloadUrl = await storageService.getSignedDownloadUrl(version.storageKey)
    return { ...version, downloadUrl }
  },

  async deleteVersion(userId: string, resumeId: string, versionId: string) {
    // Single query: verify ownership, get version count, and find the version together
    const [resume, version] = await Promise.all([
      prisma.resume.findFirst({
        where: { id: resumeId, userId },
        include: { _count: { select: { versions: true } } },
      }),
      prisma.resumeVersion.findFirst({ where: { id: versionId, resumeId } }),
    ])

    if (!resume) throw AppError.notFound('Resume')

    if (resume._count.versions <= 1) {
      throw AppError.unprocessable('Cannot delete the only version of a resume')
    }

    if (!version) throw AppError.notFound('Version')

    await storageService.delete(version.storageKey)
    await prisma.resumeVersion.delete({ where: { id: versionId } })
  },
}
