import { queueService } from '../queues/queue.service'
import { config } from '../../shared/utils/config'
import { escapeHtml } from '../../shared/utils/sanitize'

const BASE_URL = config.app.frontendUrl

export const notificationService = {
  async sendVerificationEmail(to: string, name: string, token: string) {
    const safeName = escapeHtml(name)
    const link = `${BASE_URL}/auth/verify-email?token=${encodeURIComponent(token)}`
    await queueService.enqueueEmail({
      to,
      subject: 'Verify your AI Resume Coach account',
      html: `
        <h2>Welcome, ${safeName}!</h2>
        <p>Click the link below to verify your email address. This link expires in 24 hours.</p>
        <a href="${link}" style="background:#4F46E5;color:white;padding:12px 24px;border-radius:6px;text-decoration:none;">
          Verify Email
        </a>
        <p>Or copy this link: ${link}</p>
      `,
    })
  },

  async sendPasswordResetEmail(to: string, name: string, token: string) {
    const safeName = escapeHtml(name)
    const link = `${BASE_URL}/auth/reset-password?token=${encodeURIComponent(token)}`
    await queueService.enqueueEmail({
      to,
      subject: 'Reset your AI Resume Coach password',
      html: `
        <h2>Hi ${safeName},</h2>
        <p>You requested a password reset. This link expires in 1 hour.</p>
        <a href="${link}" style="background:#4F46E5;color:white;padding:12px 24px;border-radius:6px;text-decoration:none;">
          Reset Password
        </a>
        <p>If you didn't request this, ignore this email.</p>
      `,
    })
  },

  async sendAnalysisCompleteEmail(to: string, name: string, score: number) {
    const safeName = escapeHtml(name)
    await queueService.enqueueEmail({
      to,
      subject: `Your resume analysis is ready — Score: ${score}/100`,
      html: `
        <h2>Hi ${safeName},</h2>
        <p>Your resume analysis is complete. Your overall score is <strong>${score}/100</strong>.</p>
        <a href="${BASE_URL}/dashboard" style="background:#4F46E5;color:white;padding:12px 24px;border-radius:6px;text-decoration:none;">
          View Results
        </a>
      `,
    })
  },

  async sendWelcomeEmail(to: string, name: string) {
    const safeName = escapeHtml(name)
    await queueService.enqueueEmail({
      to,
      subject: 'Welcome to AI Resume Coach 🎉',
      html: `
        <h2>Welcome aboard, ${safeName}!</h2>
        <p>Your account is ready. Upload your first resume to get started.</p>
        <a href="${BASE_URL}/dashboard" style="background:#4F46E5;color:white;padding:12px 24px;border-radius:6px;text-decoration:none;">
          Go to Dashboard
        </a>
      `,
    })
  },
}
