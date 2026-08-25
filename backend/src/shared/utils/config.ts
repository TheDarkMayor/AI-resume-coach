import dotenv from 'dotenv'
dotenv.config()

function requireEnv(key: string, minLength = 0): string {
  const value = process.env[key]
  if (!value) throw new Error(`Missing required environment variable: ${key}`)
  if (minLength > 0 && value.length < minLength) {
    throw new Error(
      `Environment variable ${key} must be at least ${minLength} characters (got ${value.length}). Generate one with: openssl rand -hex 32`,
    )
  }
  return value
}

function optional(key: string, fallback: string): string {
  return process.env[key] ?? fallback
}

export const config = {
  app: {
    env: optional('NODE_ENV', 'development'),
    port: parseInt(optional('PORT', '4000'), 10),
    apiBaseUrl: optional('API_BASE_URL', 'http://localhost:4000'),
    frontendUrl: optional('FRONTEND_URL', 'http://localhost:3000'),
    isDev: optional('NODE_ENV', 'development') === 'development',
    isProd: optional('NODE_ENV', 'development') === 'production',
  },
  db: {
    url: requireEnv('DATABASE_URL'),
  },
  redis: {
    url: optional('REDIS_URL', 'redis://localhost:6379'),
  },
  jwt: {
    accessSecret: requireEnv('JWT_ACCESS_SECRET', 32),
    refreshSecret: requireEnv('JWT_REFRESH_SECRET', 32),
    accessExpiresIn: optional('JWT_ACCESS_EXPIRES_IN', '15m'),
    refreshExpiresIn: optional('JWT_REFRESH_EXPIRES_IN', '7d'),
  },
  s3: {
    bucketName: optional('S3_BUCKET_NAME', 'local'),
    region: optional('S3_REGION', 'us-east-1'),
    accessKeyId: optional('S3_ACCESS_KEY_ID', 'local'),
    secretAccessKey: optional('S3_SECRET_ACCESS_KEY', 'local'),
    endpoint: process.env['S3_ENDPOINT'] || undefined,
  },
  groq: {
    apiKey: requireEnv('GROQ_API_KEY'),
    model: optional('GROQ_MODEL', 'llama-3.3-70b-versatile'),
    maxTokens: parseInt(optional('GROQ_MAX_TOKENS', '2000'), 10),
  },
  stripe: {
    secretKey: optional('STRIPE_SECRET_KEY', ''),
    webhookSecret: optional('STRIPE_WEBHOOK_SECRET', ''),
    proPriceMonthlyId: optional('STRIPE_PRO_MONTHLY_PRICE_ID', ''),
    proPriceYearlyId: optional('STRIPE_PRO_YEARLY_PRICE_ID', ''),
  },
  resend: {
    apiKey: optional('RESEND_API_KEY', ''),
    from: optional('EMAIL_FROM', 'noreply@airesumecoach.com'),
    isConfigured:
      !!process.env['RESEND_API_KEY'] &&
      !process.env['RESEND_API_KEY'].startsWith('re_test') &&
      process.env['RESEND_API_KEY'] !== 're-change-me',
  },
  google: {
    clientId: optional('GOOGLE_CLIENT_ID', ''),
    clientSecret: optional('GOOGLE_CLIENT_SECRET', ''),
  },
  rateLimit: {
    windowMs: parseInt(optional('RATE_LIMIT_WINDOW_MS', '900000'), 10),
    max: parseInt(optional('RATE_LIMIT_MAX_REQUESTS', '100'), 10),
  },
} as const
