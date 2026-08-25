import { Request, Response, NextFunction } from 'express'
import jwt from 'jsonwebtoken'
import { config } from '../utils/config'
import { AppError } from '../errors/AppError'
import { prisma } from '../utils/prisma'
import { redis } from '../utils/redis'

export interface AuthenticatedRequest extends Request {
  user: {
    id: string
  }
}

export function authenticate(req: Request, _res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization
  if (!authHeader?.startsWith('Bearer ')) {
    return next(AppError.unauthorized('Missing or malformed Authorization header'))
  }

  const token = authHeader.slice(7)

  // Reject tokens with no signature (alg: none attack)
  const [, payloadB64] = token.split('.')
  if (!payloadB64 || token.split('.').length !== 3) {
    return next(AppError.unauthorized('Invalid access token'))
  }

  try {
    const payload = jwt.verify(token, config.jwt.accessSecret, {
      algorithms: ['HS256'], // explicit allowlist — rejects RS256, none, etc.
    }) as { sub: string }
    if (typeof payload.sub !== 'string' || !payload.sub) {
      return next(AppError.unauthorized('Invalid access token'))
    }
    ;(req as AuthenticatedRequest).user = { id: payload.sub }
    next()
  } catch (err) {
    if (err instanceof jwt.TokenExpiredError) {
      return next(AppError.unauthorized('Access token expired'))
    }
    next(AppError.unauthorized('Invalid access token'))
  }
}

// Middleware that checks the user still exists and is not deleted
// Result is cached in Redis for 5 minutes to avoid a DB hit on every request
export async function requireActiveUser(
  req: Request,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const authReq = req as AuthenticatedRequest
    const userId = authReq.user.id
    const cacheKey = `active_user:${userId}`

    const cached = await redis.get(cacheKey)
    if (cached === 'ok') return next()
    if (cached === 'deleted') return next(AppError.unauthorized('Account not found or has been deleted'))

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, deletedAt: true },
    })

    if (!user || user.deletedAt) {
      await redis.set(cacheKey, 'deleted', 'EX', 300)
      return next(AppError.unauthorized('Account not found or has been deleted'))
    }

    await redis.set(cacheKey, 'ok', 'EX', 300)
    next()
  } catch (err) {
    next(err)
  }
}
