import express from 'express'
import helmet from 'helmet'
import cors from 'cors'
import cookieParser from 'cookie-parser'
import rateLimit from 'express-rate-limit'
import pinoHttp from 'pino-http'
import path from 'path'
import { config } from './shared/utils/config'
import { logger } from './shared/utils/logger'
import { errorHandler } from './shared/middleware/errorHandler'
import { csrfProtection } from './shared/middleware/csrfProtection'
import { authenticate } from './shared/middleware/authenticate'
import { authRouter } from './modules/auth/auth.router'
import { userRouter } from './modules/auth/user.router'
import { resumeRouter } from './modules/resume/resume.router'
import { analysisRouter, analysisStandaloneRouter, aiMonitoringRouter } from './modules/ai/analysis.router'
import { historyRouter } from './modules/history/history.router'
import { dashboardRouter } from './modules/dashboard/dashboard.router'
import { billingRouter } from './modules/billing/billing.router'

export function createApp() {
  const app = express()

  // ─── Security headers ──────────────────────────────────
  app.use(helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'"],
        imgSrc: ["'self'", 'data:', 'https:'],
        connectSrc: ["'self'"],
        frameSrc: ["'none'"],
        objectSrc: ["'none'"],
      },
    },
    hsts: { maxAge: 31536000, includeSubDomains: true, preload: true },
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
  }))

  // ─── CORS ──────────────────────────────────────────────
  app.use(
    cors({
      origin: config.app.frontendUrl,
      credentials: true,
      methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization'],
      exposedHeaders: ['X-RateLimit-Limit', 'X-RateLimit-Remaining', 'X-RateLimit-Reset'],
    }),
  )

  // ─── Request logging ───────────────────────────────────
  app.use(pinoHttp({ logger }))

  // ─── CSRF protection ───────────────────────────────────
  // Must come after CORS (which sets the allowed origin) but before routes
  app.use(csrfProtection)

  // ─── Stripe webhook — raw body BEFORE json middleware ──
  app.use('/api/v1/webhooks/stripe', express.raw({ type: 'application/json' }))

  // ─── Body parsing ──────────────────────────────────────
  app.use(express.json({ limit: '1mb' }))
  app.use(express.urlencoded({ extended: true, limit: '1mb' }))
  app.use(cookieParser())

  // ─── Global rate limit ─────────────────────────────────
  app.use(
    '/api/',
    rateLimit({
      windowMs: config.rateLimit.windowMs,
      max: config.rateLimit.max,
      standardHeaders: true,
      legacyHeaders: false,
      // Use real IP behind proxies — set trust proxy in production
      keyGenerator: (req) => req.ip ?? 'unknown',
      message: {
        success: false,
        error: { code: 'RATE_LIMITED', message: 'Too many requests' },
      },
    }),
  )

  // ─── Health check (no auth, no rate limit) ─────────────
  app.get('/health', (_req, res) =>
    res.json({ status: 'ok', timestamp: new Date().toISOString() }),
  )

  // ─── Local file downloads (replaces S3 signed URLs) ───
  const UPLOAD_DIR = path.resolve(process.cwd(), 'uploads')
  app.get('/api/v1/files/:key(*)', authenticate, (req, res, next) => {
    const filePath = path.join(UPLOAD_DIR, decodeURIComponent(req.params['key'] ?? ''))
    // Prevent path traversal
    if (!filePath.startsWith(UPLOAD_DIR)) {
      res.status(400).json({ success: false, error: { code: 'BAD_REQUEST', message: 'Invalid path' } })
      return
    }
    res.sendFile(filePath, (err) => { if (err) next(err) })
  })

  // ─── API Routes ────────────────────────────────────────
  app.use('/api/v1/auth', authRouter)
  app.use('/api/v1/users', userRouter)
  app.use('/api/v1/resumes', resumeRouter)
  app.use('/api/v1/resumes/:resumeId/versions/:versionId/analyses', analysisRouter)
  app.use('/api/v1/analyses', analysisStandaloneRouter)
  app.use('/api/v1/ai', aiMonitoringRouter)
  app.use('/api/v1', historyRouter)
  app.use('/api/v1/dashboard', dashboardRouter)
  app.use('/api/v1', billingRouter)

  // ─── 404 handler ───────────────────────────────────────
  app.use((_req, res) => {
    res.status(404).json({
      success: false,
      error: { code: 'NOT_FOUND', message: 'Route not found' },
    })
  })

  // ─── Global error handler (must be last) ───────────────
  app.use(errorHandler)

  return app
}
