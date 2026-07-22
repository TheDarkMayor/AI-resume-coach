import { Request, Response, NextFunction } from 'express'
import jwt from 'jsonwebtoken'
import { config } from '../utils/config'
import { AppError } from '../errors/AppError'
import { prisma } from '../utils/prisma'

export interface AuthenticatedRequest extends Request {
  user: {
    id: string
    email: string
  }
}

export function authenticate(req: Request, _res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization
  if (!authHeader?.startsWith('Bearer ')) {
    return next(AppError.unauthorized('Missing or malformed Authorization header'))
  }

  const token = authHeader.slice(7)

  try {
    const payload = jwt.verify(token, config.jwt.accessSecret, {
      algorithms: ['HS256'],
    }) as { sub: string; email: string }
    ;(req as AuthenticatedRequest).user = { id: payload.sub, email: payload.email }
    next()
  } catch (err) {
    if (err instanceof jwt.TokenExpiredError) {
      return next(AppError.unauthorized('Access token expired'))
    }
    next(AppError.unauthorized('Invalid access token'))
  }
}

// Middleware that checks the user still exists and is not deleted
export async function requireActiveUser(
  req: Request,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const authReq = req as AuthenticatedRequest
    const user = await prisma.user.findUnique({
      where: { id: authReq.user.id },
      select: { id: true, deletedAt: true },
    })

    if (!user || user.deletedAt) {
      return next(AppError.unauthorized('Account not found or has been deleted'))
    }

    next()
  } catch (err) {
    next(err)
  }
}
