import { describe, it, expect, vi, beforeAll } from 'vitest'
import request from 'supertest'
import { createApp } from '../../src/app'

// Mock Prisma so no real DB is needed
vi.mock('../../src/shared/utils/prisma', () => ({
  prisma: {
    user: { findUnique: vi.fn().mockResolvedValue(null), create: vi.fn() },
    plan: { findUnique: vi.fn().mockResolvedValue({ id: 'plan-1', name: 'free' }) },
    subscription: { create: vi.fn() },
    refreshToken: { create: vi.fn(), findUnique: vi.fn(), update: vi.fn(), updateMany: vi.fn() },
    emailToken: { create: vi.fn(), findUnique: vi.fn(), update: vi.fn() },
    auditLog: { create: vi.fn() },
    $transaction: vi.fn(async (fn: unknown) => {
      if (typeof fn === 'function') {
        return fn({
          user: { create: vi.fn().mockResolvedValue({ id: 'u1', email: 'test@test.com' }) },
          subscription: { create: vi.fn() },
        })
      }
      return []
    }),
  },
}))

vi.mock('../../src/modules/notifications/notification.service', () => ({
  notificationService: {
    sendVerificationEmail: vi.fn().mockResolvedValue(undefined),
  },
}))

// Mock config to avoid requiring real env vars in tests
vi.mock('../../src/shared/utils/config', () => ({
  config: {
    app: { env: 'test', port: 4001, frontendUrl: 'http://localhost:3000', isDev: false, isProd: false },
    jwt: { accessSecret: 'test-secret-32-chars-minimum-ok!', refreshSecret: 'test-refresh-32-chars-minimum!!', accessExpiresIn: '15m', refreshExpiresIn: '7d' },
    rateLimit: { windowMs: 900000, max: 1000 },
    s3: { bucketName: 'test', region: 'us-east-1', accessKeyId: 'x', secretAccessKey: 'x' },
    openai: { apiKey: 'x', model: 'gpt-4o', maxTokens: 2000 },
    stripe: { secretKey: 'x', webhookSecret: 'x', proPriceMonthlyId: 'x', proPriceYearlyId: 'x' },
    resend: { apiKey: 'x', from: 'test@test.com' },
    redis: { url: 'redis://localhost:6379' },
  },
}))

let app: ReturnType<typeof createApp>

beforeAll(() => {
  app = createApp()
})

describe('POST /api/v1/auth/register', () => {
  it('returns 400 for invalid email', async () => {
    const res = await request(app)
      .post('/api/v1/auth/register')
      .send({ email: 'not-an-email', password: 'Password1!', fullName: 'Jane' })

    expect(res.status).toBe(400)
    expect(res.body.success).toBe(false)
    expect(res.body.error.code).toBe('VALIDATION_ERROR')
  })

  it('returns 400 for weak password', async () => {
    const res = await request(app)
      .post('/api/v1/auth/register')
      .send({ email: 'test@test.com', password: 'weak', fullName: 'Jane' })

    expect(res.status).toBe(400)
    expect(res.body.error.code).toBe('VALIDATION_ERROR')
  })

  it('returns 400 for missing fullName', async () => {
    const res = await request(app)
      .post('/api/v1/auth/register')
      .send({ email: 'test@test.com', password: 'Password1!' })

    expect(res.status).toBe(400)
  })
})

describe('POST /api/v1/auth/login', () => {
  it('returns 400 for missing fields', async () => {
    const res = await request(app).post('/api/v1/auth/login').send({})
    expect(res.status).toBe(400)
  })

  it('returns 401 for non-existent user', async () => {
    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'ghost@test.com', password: 'Password1!' })

    expect(res.status).toBe(401)
    expect(res.body.error.code).toBe('UNAUTHORIZED')
  })
})

describe('GET /health', () => {
  it('returns 200 with status ok', async () => {
    const res = await request(app).get('/health')
    expect(res.status).toBe(200)
    expect(res.body.status).toBe('ok')
  })
})

describe('Unknown route', () => {
  it('returns 404 for unregistered paths', async () => {
    const res = await request(app).get('/api/v1/does-not-exist')
    expect(res.status).toBe(404)
  })
})
