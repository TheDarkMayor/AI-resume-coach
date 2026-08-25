import { Request, Response, NextFunction } from 'express'
import { OAuth2Client } from 'google-auth-library'
import { authService } from './auth.service'
import { sendSuccess } from '../../shared/utils/response'
import { AuthenticatedRequest } from '../../shared/middleware/authenticate'
import { config } from '../../shared/utils/config'
import { AppError } from '../../shared/errors/AppError'


const REFRESH_COOKIE = 'refresh_token'

const cookieOptions = {
  httpOnly: true,
  secure: config.app.isProd,
  sameSite: 'strict' as const,
  maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days in ms
  path: '/api/v1/auth',
}

export const authController = {
  async register(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await authService.register(req.body)
      if (result.refreshToken) {
        res.cookie(REFRESH_COOKIE, result.refreshToken, cookieOptions)
      }
      sendSuccess(res, result, 201)
    } catch (err) {
      next(err)
    }
  },

  async login(req: Request, res: Response, next: NextFunction) {
    try {
      const { accessToken, refreshToken, userId, email } = await authService.login(
        req.body,
        req.headers['user-agent'],
        req.ip,
      )

      res.cookie(REFRESH_COOKIE, refreshToken, cookieOptions)
      sendSuccess(res, { accessToken, expiresIn: 900, user: { id: userId, email } })
    } catch (err) {
      next(err)
    }
  },

  async googleLogin(req: Request, res: Response, next: NextFunction) {
    try {
      if (!config.google?.clientId) {
        return next(new AppError(501, 'NOT_IMPLEMENTED', 'Google login is not configured'))
      }

      let ticket
      try {
        const googleClient = new OAuth2Client(config.google.clientId)
        ticket = await googleClient.verifyIdToken({
          idToken: req.body.credential,
          audience: config.google.clientId,
        })
      } catch {
        return next(AppError.unauthorized('Invalid or expired Google authentication token'))
      }

      const payload = ticket.getPayload()
      if (!payload?.email) {
        return next(AppError.unauthorized('Invalid Google token payload'))
      }

      const { accessToken, refreshToken, userId, email } = await authService.loginWithGoogle(
        { email: payload.email, fullName: payload.name, googleId: payload.sub },
        req.headers['user-agent'],
        req.ip,
      )

      res.cookie(REFRESH_COOKIE, refreshToken, cookieOptions)
      sendSuccess(res, { accessToken, expiresIn: 900, user: { id: userId, email } })
    } catch (err) {
      next(err)
    }
  },

  async refresh(req: Request, res: Response, next: NextFunction) {
    try {
      const rawToken = req.cookies?.[REFRESH_COOKIE] as string | undefined
      if (!rawToken) {
        return next(require('../../shared/errors/AppError').AppError.unauthorized('No refresh token'))
      }

      const { accessToken, refreshToken } = await authService.refresh(rawToken)
      res.cookie(REFRESH_COOKIE, refreshToken, cookieOptions)
      sendSuccess(res, { accessToken, expiresIn: 900 })
    } catch (err) {
      next(err)
    }
  },

  async logout(req: Request, res: Response, next: NextFunction) {
    try {
      const rawToken = req.cookies?.[REFRESH_COOKIE] as string | undefined
      if (rawToken) await authService.logout(rawToken)

      res.clearCookie(REFRESH_COOKIE, { path: '/api/v1/auth' })
      sendSuccess(res, { message: 'Logged out successfully' })
    } catch (err) {
      next(err)
    }
  },

  async verifyEmail(req: Request, res: Response, next: NextFunction) {
    try {
      await authService.verifyEmail(req.body.token)
      sendSuccess(res, { message: 'Email verified successfully' })
    } catch (err) {
      next(err)
    }
  },

  async forgotPassword(req: Request, res: Response, next: NextFunction) {
    try {
      await authService.forgotPassword(req.body.email)
      // Always 200 — never reveal if email exists
      sendSuccess(res, { message: 'If that email exists, a reset link has been sent' })
    } catch (err) {
      next(err)
    }
  },

  async resetPassword(req: Request, res: Response, next: NextFunction) {
    try {
      await authService.resetPassword(req.body.token, req.body.password)
      sendSuccess(res, { message: 'Password reset successfully' })
    } catch (err) {
      next(err)
    }
  },

  async changePassword(req: Request, res: Response, next: NextFunction) {
    try {
      const { id } = (req as AuthenticatedRequest).user
      await authService.changePassword(id, req.body.currentPassword, req.body.newPassword)
      sendSuccess(res, { message: 'Password changed successfully' })
    } catch (err) {
      next(err)
    }
  },
}
