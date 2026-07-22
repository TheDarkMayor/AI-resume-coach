import { z } from 'zod'

export const createResumeSchema = z.object({
  title: z.string().min(2, 'Title too short').max(100).trim(),
})

export const updateResumeSchema = z.object({
  title: z.string().min(2).max(100).trim().optional(),
  isActive: z.boolean().optional(),
})

export const resumeIdSchema = z.object({
  resumeId: z.string().uuid('Invalid resume ID'),
})

export const versionIdSchema = z.object({
  resumeId: z.string().uuid(),
  versionId: z.string().uuid('Invalid version ID'),
})

export type CreateResumeInput = z.infer<typeof createResumeSchema>
export type UpdateResumeInput = z.infer<typeof updateResumeSchema>
