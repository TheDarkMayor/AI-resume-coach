import { Request, Response, NextFunction } from 'express'
import { config } from '../utils/config'
import { AppError } from '../errors/AppError'

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS'])

/**
 * Validates the Origin or Referer header on mutating requests.
 * Bearer-token APIs are inherently CSRF-resistant for XHR/fetch, but
 * this adds defence-in-depth against future cookie-based flows and
 * misconfigured clients.
 */
export function csrfProtection(req: Request, _res: Response, next: NextFunction): void {
  // Safe methods carry no state change — skip
  if (SAFE_METHODS.has(req.method)) return next()

  // Stripe webhook uses raw body + signature — skip CSRF for it
  if (req.path.includes('/webhooks/stripe')) return next()

  const origin = req.headers['origin']
  const referer = req.headers['referer']

  const source = origin ?? (referer ? new URL(referer).origin : null)

  if (!source) {
    // No origin header — allow server-to-server calls (workers, cron jobs)
    // but only if there is no cookie present (browser requests always send Origin)
    if (req.headers['cookie']) {
      return next(AppError.forbidden('CSRF check failed: missing Origin header'))
    }
    return next()
  }

  const allowedOrigins = new Set([
    config.app.frontendUrl.replace(/\/$/, ''),
    'http://localhost:3000',
    'http://127.0.0.1:3000',
    'http://localhost:3001',
    'http://127.0.0.1:3001',
  ])
  const requestOrigin = source.replace(/\/$/, '')

  if (!allowedOrigins.has(requestOrigin)) {
    return next(AppError.forbidden(`CSRF check failed: origin ${requestOrigin} not allowed`))
  }

  next()
}
