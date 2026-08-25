import { Router } from 'express'
import rateLimit from 'express-rate-limit'
import { authController } from './auth.controller'
import { validate } from '../../shared/middleware/validate'
import { authenticate } from '../../shared/middleware/authenticate'
import { csrfProtection } from '../../shared/middleware/csrfProtection'
import {
  registerSchema,
  loginSchema,
  verifyEmailSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
  changePasswordSchema,
  googleAuthSchema,
} from './auth.schema'

const router = Router()

const registrationLimiter = rateLimit({ windowMs: 60 * 60 * 1000, max: 5 })
const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 10 })
const emailLimiter = rateLimit({ windowMs: 60 * 60 * 1000, max: 3 })

router.post('/register', registrationLimiter, validate(registerSchema), authController.register)
router.post('/login', loginLimiter, validate(loginSchema), authController.login)
router.post('/google', loginLimiter, validate(googleAuthSchema), authController.googleLogin)
router.post('/refresh', csrfProtection, authController.refresh)
router.post('/logout', csrfProtection, authenticate, authController.logout)
router.post('/verify-email', validate(verifyEmailSchema), authController.verifyEmail)
router.post('/forgot-password', emailLimiter, validate(forgotPasswordSchema), authController.forgotPassword)
router.post('/reset-password', validate(resetPasswordSchema), authController.resetPassword)
router.patch('/password', csrfProtection, authenticate, validate(changePasswordSchema), authController.changePassword)

export { router as authRouter }
