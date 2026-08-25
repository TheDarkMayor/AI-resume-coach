import { Request, Response, NextFunction } from 'express'
import { prisma } from '../utils/prisma'
import { AuthenticatedRequest } from './authenticate'
import { logger } from '../utils/logger'

interface AuditOptions {
  action: string
  entity?: string
  getEntityId?: (req: Request) => string | undefined
}

export function auditLog(options: AuditOptions) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const originalJson = res.json.bind(res)

    res.json = function (body: unknown) {
      // Only log on successful mutations
      if (res.statusCode >= 200 && res.statusCode < 300) {
        const userId = (req as AuthenticatedRequest).user?.id
        const entityId = options.getEntityId?.(req)

        // Defer to after response is sent — avoids adding latency to the response path
        setImmediate(() => {
          prisma.auditLog
            .create({
              data: {
                userId,
                action: options.action,
                entity: options.entity,
                entityId,
                ipAddress: req.ip,
                userAgent: req.headers['user-agent'],
              },
            })
            .catch((err) => logger.error({ err }, 'Failed to write audit log'))
        })
      }

      return originalJson(body)
    }

    next()
  }
}
