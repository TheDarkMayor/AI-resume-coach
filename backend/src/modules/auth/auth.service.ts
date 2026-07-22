import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import crypto from 'crypto'
import { prisma } from '../../shared/utils/prisma'
import { config } from '../../shared/utils/config'
import { AppError } from '../../shared/errors/AppError'
import { RegisterInput, LoginInput } from './auth.schema'
import { notificationService } from '../notifications/notification.service'

const BCRYPT_ROUNDS = 12
const REFRESH_TOKEN_BYTES = 48

function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex')
}

function generateAccessToken(userId: string, email: string): string {
  return jwt.sign({ sub: userId, email }, config.jwt.accessSecret, {
    algorithm: 'HS256',
    expiresIn: config.jwt.accessExpiresIn,
  } as jwt.SignOptions)
}

function generateRefreshToken(): string {
  return crypto.randomBytes(REFRESH_TOKEN_BYTES).toString('hex')
}

export const authService = {
  async register(input: RegisterInput) {
    const existing = await prisma.user.findUnique({ where: { email: input.email } })
    if (existing) throw AppError.conflict('An account with this email already exists')

    const passwordHash = await bcrypt.hash(input.password, BCRYPT_ROUNDS)
    const freePlan = await prisma.plan.findUnique({ where: { name: 'free' } })
    if (!freePlan) throw new AppError(500, 'INTERNAL_ERROR', 'Default plan not configured')

    const user = await prisma.$transaction(async (tx) => {
      const newUser = await tx.user.create({
        data: {
          email: input.email,
          passwordHash,
          profile: { create: { fullName: input.fullName } },
        },
      })

      const now = new Date()
      const periodEnd = new Date(now)
      periodEnd.setDate(periodEnd.getDate() + 14) // 14-day trial

      await tx.subscription.create({
        data: {
          userId: newUser.id,
          planId: freePlan.id,
          status: 'TRIALING',
          currentPeriodStart: now,
          currentPeriodEnd: periodEnd,
        },
      })

      return newUser
    })

    const verificationToken = await authService.createEmailToken(
      user.id,
      'EMAIL_VERIFICATION',
      60 * 60 * 24, // 24 hours
    )

    await notificationService.sendVerificationEmail(input.email, input.fullName, verificationToken)

    return { userId: user.id, email: user.email }
  },

  async login(input: LoginInput, userAgent?: string, ip?: string) {
    const user = await prisma.user.findUnique({
      where: { email: input.email },
      select: { id: true, email: true, passwordHash: true, emailVerified: true, deletedAt: true },
    })

    // Constant-time comparison even when user doesn't exist — prevents timing attacks
    const dummyHash = '$2a$12$invalidhashfortimingprotection000000000000000000000000'
    const passwordMatch = await bcrypt.compare(
      input.password,
      user?.passwordHash ?? dummyHash,
    )

    if (!user || !passwordMatch || user.deletedAt) {
      throw AppError.unauthorized('Invalid email or password')
    }

    if (!user.emailVerified) {
      throw new AppError(403, 'FORBIDDEN', 'Please verify your email before logging in')
    }

    const accessToken = generateAccessToken(user.id, user.email)
    const refreshToken = generateRefreshToken()

    const expiresAt = new Date()
    expiresAt.setDate(expiresAt.getDate() + 7)

    await prisma.refreshToken.create({
      data: {
        userId: user.id,
        tokenHash: hashToken(refreshToken),
        expiresAt,
      },
    })

    await prisma.auditLog.create({
      data: { userId: user.id, action: 'auth.login', ipAddress: ip, userAgent },
    })

    return { accessToken, refreshToken, userId: user.id, email: user.email }
  },

  async refresh(rawRefreshToken: string) {
    const tokenHash = hashToken(rawRefreshToken)

    const stored = await prisma.refreshToken.findUnique({ where: { tokenHash } })

    if (!stored || stored.revokedAt || stored.expiresAt < new Date()) {
      throw AppError.unauthorized('Invalid or expired refresh token')
    }

    const user = await prisma.user.findUnique({
      where: { id: stored.userId },
      select: { id: true, email: true, deletedAt: true },
    })

    if (!user || user.deletedAt) {
      throw AppError.unauthorized('Account not found')
    }

    // Rotate: revoke old, issue new
    const newRefreshToken = generateRefreshToken()
    const expiresAt = new Date()
    expiresAt.setDate(expiresAt.getDate() + 7)

    await prisma.$transaction([
      prisma.refreshToken.update({
        where: { id: stored.id },
        data: { revokedAt: new Date() },
      }),
      prisma.refreshToken.create({
        data: { userId: user.id, tokenHash: hashToken(newRefreshToken), expiresAt },
      }),
    ])

    const accessToken = generateAccessToken(user.id, user.email)
    return { accessToken, refreshToken: newRefreshToken }
  },

  async logout(rawRefreshToken: string) {
    const tokenHash = hashToken(rawRefreshToken)
    await prisma.refreshToken.updateMany({
      where: { tokenHash, revokedAt: null },
      data: { revokedAt: new Date() },
    })
  },

  async verifyEmail(token: string) {
    const record = await prisma.emailToken.findUnique({ where: { token } })

    if (!record || record.type !== 'EMAIL_VERIFICATION' || record.usedAt) {
      throw new AppError(410, 'UNPROCESSABLE', 'Verification link is invalid or has expired')
    }

    if (record.expiresAt < new Date()) {
      throw new AppError(410, 'UNPROCESSABLE', 'Verification link has expired')
    }

    await prisma.$transaction([
      prisma.emailToken.update({ where: { id: record.id }, data: { usedAt: new Date() } }),
      prisma.user.update({ where: { id: record.userId }, data: { emailVerified: true } }),
    ])
  },

  async forgotPassword(email: string) {
    const user = await prisma.user.findUnique({ where: { email } })
    // Always resolve — never reveal whether email exists
    if (!user || user.deletedAt) return

    const token = await authService.createEmailToken(
      user.id,
      'PASSWORD_RESET',
      60 * 60, // 1 hour
    )

    const profile = await prisma.profile.findUnique({ where: { userId: user.id } })
    await notificationService.sendPasswordResetEmail(email, profile?.fullName ?? 'there', token)
  },

  async resetPassword(token: string, newPassword: string) {
    const record = await prisma.emailToken.findUnique({ where: { token } })

    if (!record || record.type !== 'PASSWORD_RESET' || record.usedAt) {
      throw new AppError(410, 'UNPROCESSABLE', 'Reset link is invalid or has already been used')
    }

    if (record.expiresAt < new Date()) {
      throw new AppError(410, 'UNPROCESSABLE', 'Reset link has expired')
    }

    const passwordHash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS)

    await prisma.$transaction([
      prisma.emailToken.update({ where: { id: record.id }, data: { usedAt: new Date() } }),
      prisma.user.update({ where: { id: record.userId }, data: { passwordHash } }),
      // Revoke all refresh tokens on password reset — security best practice
      prisma.refreshToken.updateMany({
        where: { userId: record.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
    ])
  },

  async changePassword(userId: string, currentPassword: string, newPassword: string) {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { passwordHash: true },
    })

    if (!user) throw AppError.notFound('User')

    const match = await bcrypt.compare(currentPassword, user.passwordHash)
    if (!match) throw AppError.unauthorized('Current password is incorrect')

    const passwordHash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS)
    await prisma.user.update({ where: { id: userId }, data: { passwordHash } })

    // Revoke all refresh tokens — forces re-login on all devices
    await prisma.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    })
  },

  async createEmailToken(
    userId: string,
    type: 'EMAIL_VERIFICATION' | 'PASSWORD_RESET',
    ttlSeconds: number,
  ): Promise<string> {
    const token = crypto.randomBytes(32).toString('hex')
    const expiresAt = new Date(Date.now() + ttlSeconds * 1000)

    await prisma.emailToken.create({ data: { userId, token, type, expiresAt } })
    return token
  },
}
