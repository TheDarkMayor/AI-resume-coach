import { describe, it, expect } from 'vitest'
import { AppError } from '../../src/shared/errors/AppError'

describe('AppError factory methods', () => {
  it('badRequest returns 400 VALIDATION_ERROR', () => {
    const err = AppError.badRequest('bad input')
    expect(err.statusCode).toBe(400)
    expect(err.code).toBe('VALIDATION_ERROR')
  })

  it('unauthorized returns 401 UNAUTHORIZED', () => {
    const err = AppError.unauthorized()
    expect(err.statusCode).toBe(401)
    expect(err.code).toBe('UNAUTHORIZED')
  })

  it('forbidden returns 403 FORBIDDEN', () => {
    const err = AppError.forbidden()
    expect(err.statusCode).toBe(403)
    expect(err.code).toBe('FORBIDDEN')
  })

  it('notFound returns 404 NOT_FOUND with resource name', () => {
    const err = AppError.notFound('Resume')
    expect(err.statusCode).toBe(404)
    expect(err.message).toContain('Resume')
  })

  it('conflict returns 409 CONFLICT', () => {
    const err = AppError.conflict('duplicate')
    expect(err.statusCode).toBe(409)
    expect(err.code).toBe('CONFLICT')
  })

  it('paymentRequired returns 402 PAYMENT_REQUIRED', () => {
    const err = AppError.paymentRequired()
    expect(err.statusCode).toBe(402)
    expect(err.code).toBe('PAYMENT_REQUIRED')
  })

  it('unprocessable returns 422 UNPROCESSABLE', () => {
    const err = AppError.unprocessable('cannot do that')
    expect(err.statusCode).toBe(422)
    expect(err.code).toBe('UNPROCESSABLE')
  })

  it('serviceUnavailable returns 503 SERVICE_UNAVAILABLE', () => {
    const err = AppError.serviceUnavailable()
    expect(err.statusCode).toBe(503)
    expect(err.code).toBe('SERVICE_UNAVAILABLE')
  })

  it('is instanceof Error', () => {
    expect(AppError.notFound('X')).toBeInstanceOf(Error)
  })

  it('carries details array', () => {
    const err = AppError.badRequest('fail', [{ field: 'email', message: 'invalid' }])
    expect(err.details).toHaveLength(1)
    expect(err.details![0]!.field).toBe('email')
  })
})
