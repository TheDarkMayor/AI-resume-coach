import { Response } from 'express'
import { v4 as uuidv4 } from 'uuid'

export function sendSuccess<T>(
  res: Response,
  data: T,
  statusCode = 200,
  pagination?: object,
) {
  const body: Record<string, unknown> = {
    success: true,
    data,
    meta: { requestId: uuidv4() },
  }
  if (pagination) body['pagination'] = pagination
  return res.status(statusCode).json(body)
}

export function sendError(
  res: Response,
  statusCode: number,
  code: string,
  message: string,
  details?: object[],
) {
  return res.status(statusCode).json({
    success: false,
    error: { code, message, ...(details ? { details } : {}) },
    meta: { requestId: uuidv4() },
  })
}
