import { PrismaClient } from '@prisma/client'

const globalForPrisma = globalThis as unknown as { prisma: PrismaClient }

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log:
      process.env.NODE_ENV === 'development'
        ? [{ level: 'query', emit: 'event' }, 'error', 'warn']
        : ['error'],
  })

// In dev, only log queries that take longer than 500ms
if (process.env.NODE_ENV === 'development') {
  ;(prisma as any).$on('query', (e: { duration: number; query: string }) => {
    if (e.duration > 500) {
      console.warn(`[SLOW QUERY ${e.duration}ms]`, e.query)
    }
  })
}

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.prisma = prisma
}
