import { describe, it, expect } from 'vitest'
import {
  registerSchema,
  loginSchema,
  resetPasswordSchema,
} from '../../src/modules/auth/auth.schema'

describe('registerSchema', () => {
  const valid = { email: 'user@example.com', password: 'Password1!', fullName: 'Jane Doe' }

  it('accepts valid input', () => {
    expect(registerSchema.safeParse(valid).success).toBe(true)
  })

  it('rejects invalid email', () => {
    const result = registerSchema.safeParse({ ...valid, email: 'not-an-email' })
    expect(result.success).toBe(false)
  })

  it('rejects password without uppercase', () => {
    const result = registerSchema.safeParse({ ...valid, password: 'password1!' })
    expect(result.success).toBe(false)
  })

  it('rejects password without number', () => {
    const result = registerSchema.safeParse({ ...valid, password: 'Password!' })
    expect(result.success).toBe(false)
  })

  it('rejects password without special character', () => {
    const result = registerSchema.safeParse({ ...valid, password: 'Password1' })
    expect(result.success).toBe(false)
  })

  it('rejects password shorter than 8 chars', () => {
    const result = registerSchema.safeParse({ ...valid, password: 'P1!' })
    expect(result.success).toBe(false)
  })

  it('rejects fullName shorter than 2 chars', () => {
    const result = registerSchema.safeParse({ ...valid, fullName: 'J' })
    expect(result.success).toBe(false)
  })

  it('trims whitespace from fullName', () => {
    const result = registerSchema.safeParse({ ...valid, fullName: '  Jane Doe  ' })
    expect(result.success).toBe(true)
    if (result.success) expect(result.data.fullName).toBe('Jane Doe')
  })
})

describe('loginSchema', () => {
  it('accepts valid credentials', () => {
    expect(loginSchema.safeParse({ email: 'a@b.com', password: 'anything' }).success).toBe(true)
  })

  it('rejects empty password', () => {
    expect(loginSchema.safeParse({ email: 'a@b.com', password: '' }).success).toBe(false)
  })
})

describe('resetPasswordSchema', () => {
  it('accepts valid token and strong password', () => {
    expect(
      resetPasswordSchema.safeParse({ token: 'abc123', password: 'NewPass1!' }).success,
    ).toBe(true)
  })

  it('rejects missing token', () => {
    expect(resetPasswordSchema.safeParse({ password: 'NewPass1!' }).success).toBe(false)
  })
})
