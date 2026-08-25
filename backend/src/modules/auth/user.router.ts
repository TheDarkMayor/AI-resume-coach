import { Router, Request, Response, NextFunction } from 'express'
import { z } from 'zod'
import { prisma } from '../../shared/utils/prisma'
import { sendSuccess } from '../../shared/utils/response'
import { authenticate, AuthenticatedRequest } from '../../shared/middleware/authenticate'
import { validate } from '../../shared/middleware/validate'
import { csrfProtection } from '../../shared/middleware/csrfProtection'
import { AppError } from '../../shared/errors/AppError'
import bcrypt from 'bcryptjs'

const router = Router()
router.use(authenticate)

const updateProfileSchema = z.object({
  fullName: z.string().min(2).max(100).trim().optional(),
  headline: z.string().max(200).trim().optional(),
  linkedinUrl: z.string().url().refine((u) => u.includes('linkedin.com'), 'Must be a LinkedIn URL').optional(),
  avatarUrl: z.string().url().startsWith('https://').optional(),
})

const deleteAccountSchema = z.object({
  password: z.string().min(1),
})

router.get('/me', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { id } = (req as AuthenticatedRequest).user
    const user = await prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        email: true,
        emailVerified: true,
        createdAt: true,
        profile: {
          select: { fullName: true, avatarUrl: true, headline: true, linkedinUrl: true },
        },
      },
    })
    if (!user) throw AppError.notFound('User')
    sendSuccess(res, user)
  } catch (err) { next(err) }
})

router.patch(
  '/me/profile',
  csrfProtection,
  validate(updateProfileSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { id } = (req as AuthenticatedRequest).user
      const profile = await prisma.profile.update({
        where: { userId: id },
        data: req.body,
        select: { fullName: true, avatarUrl: true, headline: true, linkedinUrl: true },
      })
      sendSuccess(res, { profile })
    } catch (err) { next(err) }
  },
)

router.delete(
  '/me',
  csrfProtection,
  validate(deleteAccountSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { id } = (req as AuthenticatedRequest).user
      const user = await prisma.user.findUnique({ where: { id }, select: { passwordHash: true } })
      if (!user) throw AppError.notFound('User')

      const match = await bcrypt.compare(req.body.password, user.passwordHash)
      if (!match) throw AppError.unauthorized('Incorrect password')

      // Soft delete — hard delete scheduled by a cron job after 30 days
      await prisma.user.update({
        where: { id },
        data: { deletedAt: new Date(), email: `deleted_${id}@deleted.invalid` },
      })

      sendSuccess(res, { message: 'Account scheduled for deletion in 30 days' })
    } catch (err) { next(err) }
  },
)

export { router as userRouter }
