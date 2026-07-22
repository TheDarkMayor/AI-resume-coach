import pino from 'pino'
import { config } from './config'

export const logger = pino({
  level: config.app.isDev ? 'debug' : 'info',
  transport: config.app.isDev
    ? { target: 'pino-pretty', options: { colorize: true, translateTime: 'SYS:standard' } }
    : undefined,
  base: { service: 'ai-resume-coach-api' },
  redact: ['req.headers.authorization', 'req.body.password', 'req.body.currentPassword'],
})
