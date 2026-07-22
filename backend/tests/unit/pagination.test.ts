import { describe, it, expect } from 'vitest'
import {
  encodeCursor,
  decodeCursor,
  parsePaginationParams,
} from '../../src/shared/utils/pagination'

describe('cursor encoding', () => {
  it('round-trips a cursor payload', () => {
    const payload = { id: 'abc-123', createdAt: '2025-01-01T00:00:00.000Z' }
    const encoded = encodeCursor(payload)
    const decoded = decodeCursor(encoded)
    expect(decoded).toEqual(payload)
  })

  it('produces a URL-safe base64 string', () => {
    const encoded = encodeCursor({ id: 'x', createdAt: '2025-01-01T00:00:00.000Z' })
    expect(encoded).not.toMatch(/[+/=]/)
  })

  it('throws on invalid cursor', () => {
    expect(() => decodeCursor('not-valid-base64!!!')).toThrow()
  })
})

describe('parsePaginationParams', () => {
  it('defaults to limit 20', () => {
    expect(parsePaginationParams({}).limit).toBe(20)
  })

  it('clamps limit to max 100', () => {
    expect(parsePaginationParams({ limit: '999' }).limit).toBe(100)
  })

  it('clamps limit to min 1', () => {
    expect(parsePaginationParams({ limit: '0' }).limit).toBe(1)
  })

  it('parses cursor string', () => {
    const { cursor } = parsePaginationParams({ cursor: 'abc' })
    expect(cursor).toBe('abc')
  })

  it('returns undefined cursor when absent', () => {
    expect(parsePaginationParams({}).cursor).toBeUndefined()
  })
})
