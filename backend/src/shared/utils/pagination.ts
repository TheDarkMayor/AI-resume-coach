export interface PaginationParams {
  limit: number
  cursor?: string
}

export interface CursorPayload {
  id: string
  createdAt: string
}

export function encodeCursor(payload: CursorPayload): string {
  return Buffer.from(JSON.stringify(payload)).toString('base64url')
}

export function decodeCursor(cursor: string): CursorPayload {
  try {
    return JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8')) as CursorPayload
  } catch {
    throw new Error('Invalid pagination cursor')
  }
}

export function parsePaginationParams(query: Record<string, unknown>): PaginationParams {
  const limit = Math.min(Math.max(parseInt(String(query['limit'] ?? '20'), 10), 1), 100)
  const cursor = typeof query['cursor'] === 'string' ? query['cursor'] : undefined
  return { limit, cursor }
}
