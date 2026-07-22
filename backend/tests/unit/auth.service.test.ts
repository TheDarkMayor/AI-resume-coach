import { describe, it, expect, vi, beforeEach } from 'vitest'
import { authService } from '../../src/modules/auth/auth.service'
import { AppError } from '../../src/shared/errors/AppError'

// ─── Mock all external dependencies ──────────────────────
vi.mock('../../src/shared/utils/prisma', () => ({
  prisma: {
    user: {
      findUnique: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
    profile: { findUnique: vi.fn() },
    plan: { findUnique: vi.fn() },
    subscription: { create: vi.fn(), findUnique: vi.fn() },
    refreshToken: {
      create: vi.fn(),
      findUnique: vi.fn(),
      update: vi.fn(),
      updateMany: vi.fn(),
    },
    emailToken: {
      create: vi.fn(),
      findUnique: vi.fn(),
      update: vi.fn(),
    },
    auditLog: { create: vi.fn() },
    $transaction: vi.fn((ops: unknown) => {
      if (Array.isArray(ops)) return Promise.resolve(ops.map(() => ({})))
      if (typeof ops === 'function') return ops({ 
        user: { create: vi.fn().mockResolvedValue({ id: 'user-1', email: 'test@test.com' }) },
        subscription: { create: vi.fn() },
      })
    }),
  },
}))

vi.mock('../../src/modules/notifications/notification.service', () => ({
  notificationService: {
    sendVerificationEmail: vi.fn().mockResolvedValue(undefined),
    sendPasswordResetEmail: vi.fn().mockResolvedValue(undefined),
  },
}))

vi.mock('bcryptjs', () => ({
  default: {
    hash: vi.fn().mockResolvedValue('hashed_password'),
    compare: vi.fn(),
  },
}))

import { prisma } from '../../src/shared/utils/prisma'
import bcrypt from 'bcryptjs'

const mockPrisma = prisma as ReturnType<typeof vi.mocked<typeof prisma>>
const mockBcrypt = bcrypt as ReturnType<typeof vi.mocked<typeof bcrypt>>

describe('authService.register', () => {
  beforeEach(() => vi.clearAllMocks())

  it('throws CONFLICT when email already exists', async () => {
    mockPrisma.user.findUnique = vi.fn().mockResolvedValue({ id: 'existing' })

    await expect(
      authService.register({ email: 'test@test.com', password: 'Pass1!word', fullName: 'Jane' }),
    ).rejects.toThrow(AppError)

    await expect(
      authService.register({ email: 'test@test.com', password: 'Pass1!word', fullName: 'Jane' }),
    ).rejects.toMatchObject({ code: 'CONFLICT' })
  })

  it('throws INTERNAL_ERROR when free plan is not seeded', async () => {
    mockPrisma.user.findUnique = vi.fn().mockResolvedValue(null)
    mockPrisma.plan.findUnique = vi.fn().mockResolvedValue(null)

    await expect(
      authService.register({ email: 'new@test.com', password: 'Pass1!word', fullName: 'Jane' }),
    ).rejects.toMatchObject({ code: 'INTERNAL_ERROR' })
  })
})

describe('authService.login', () => {
  beforeEach(() => vi.clearAllMocks())

  it('throws UNAUTHORIZED for non-existent user', async () => {
    mockPrisma.user.findUnique = vi.fn().mockResolvedValue(null)
    ;(mockBcrypt.compare as ReturnType<typeof vi.fn>).mockResolvedValue(false)

    await expect(
      authService.login({ email: 'ghost@test.com', password: 'anything' }),
    ).rejects.toMatchObject({ code: 'UNAUTHORIZED' })
  })

  it('throws UNAUTHORIZED for wrong password', async () => {
    mockPrisma.user.findUnique = vi.fn().mockResolvedValue({
      id: 'u1',
      email: 'test@test.com',
      passwordHash: 'hash',
      emailVerified: true,
      deletedAt: null,
    })
    ;(mockBcrypt.compare as ReturnType<typeof vi.fn>).mockResolvedValue(false)

    await expect(
      authService.login({ email: 'test@test.com', password: 'wrong' }),
    ).rejects.toMatchObject({ code: 'UNAUTHORIZED' })
  })

  it('throws FORBIDDEN when email is not verified', async () => {
    mockPrisma.user.findUnique = vi.fn().mockResolvedValue({
      id: 'u1',
      email: 'test@test.com',
      passwordHash: 'hash',
      emailVerified: false,
      deletedAt: null,
    })
    ;(mockBcrypt.compare as ReturnType<typeof vi.fn>).mockResolvedValue(true)

    await expect(
      authService.login({ email: 'test@test.com', password: 'Pass1!word' }),
    ).rejects.toMatchObject({ statusCode: 403 })
  })

  it('returns tokens on successful login', async () => {
    mockPrisma.user.findUnique = vi.fn().mockResolvedValue({
      id: 'u1',
      email: 'test@test.com',
      passwordHash: 'hash',
      emailVerified: true,
      deletedAt: null,
    })
    ;(mockBcrypt.compare as ReturnType<typeof vi.fn>).mockResolvedValue(true)
    mockPrisma.refreshToken.create = vi.fn().mockResolvedValue({})
    mockPrisma.auditLog.create = vi.fn().mockResolvedValue({})

    const result = await authService.login({ email: 'test@test.com', password: 'Pass1!word' })

    expect(result.accessToken).toBeDefined()
    expect(result.refreshToken).toBeDefined()
    expect(result.userId).toBe('u1')
  })
})

describe('authService.refresh', () => {
  beforeEach(() => vi.clearAllMocks())

  it('throws UNAUTHORIZED for revoked token', async () => {
    mockPrisma.refreshToken.findUnique = vi.fn().mockResolvedValue({
      id: 'rt1',
      userId: 'u1',
      revokedAt: new Date(),
      expiresAt: new Date(Date.now() + 100000),
    })

    await expect(authService.refresh('some-token')).rejects.toMatchObject({
      code: 'UNAUTHORIZED',
    })
  })

  it('throws UNAUTHORIZED for expired token', async () => {
    mockPrisma.refreshToken.findUnique = vi.fn().mockResolvedValue({
      id: 'rt1',
      userId: 'u1',
      revokedAt: null,
      expiresAt: new Date(Date.now() - 1000), // expired
    })

    await expect(authService.refresh('some-token')).rejects.toMatchObject({
      code: 'UNAUTHORIZED',
    })
  })
})
