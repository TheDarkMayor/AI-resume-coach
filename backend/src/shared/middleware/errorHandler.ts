import { Request, Response, NextFunction } from 'express'
import { ZodError } from 'zod'
import { AppError } from '../errors/AppError'
import { sendError } from '../utils/response'
import { logger } from '../utils/logger'
import { config } from '../utils/config'

export function errorHandler(
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction,
): void {
  if (err instanceof AppError) {
    if (err.statusCode >= 500) {
      logger.error({ err, path: req.path, method: req.method }, 'Application error')
    }
    sendError(res, err.statusCode, err.code, err.message, err.details)
    return
  }

  if (err instanceof ZodError) {
    const details = err.errors.map((e) => ({
      field: e.path.join('.'),
      message: e.message,
    }))
    sendError(res, 400, 'VALIDATION_ERROR', 'Validation failed', details)
    return
  }

  // Multer file size error
  if (err instanceof Error && err.message === 'File too large') {
    sendError(res, 413, 'FILE_TOO_LARGE', 'File exceeds the maximum allowed size')
    return
  }

  logger.error({ err, path: req.path, method: req.method }, 'Unhandled error')
  // In development, surface the underlying error message to speed up debugging;
  // in production, keep the response generic to avoid leaking internals.
  const message =
    config.app.isDev && err instanceof Error ? err.message : 'An unexpected error occurred'
  sendError(res, 500, 'INTERNAL_ERROR', message)
}
