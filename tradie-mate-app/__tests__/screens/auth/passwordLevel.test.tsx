import React from 'react'
import ReactTestRenderer, { act } from 'react-test-renderer'
import { I18nextProvider } from 'react-i18next'
import { createI18nInstance } from '../../../src/i18n'
import {
  PasswordLevel,
  checkPasswordRules,
  countPasswordRules,
  isPasswordLevel,
} from '../../../src/screens/auth/PasswordLevel'
import { isValidMobile, normaliseMobileInput } from '../../../src/screens/auth/authForm'
import { normaliseLinkPath } from '../../../src/app/navigation/linking'

describe('password rules (match the API)', () => {
  it('needs 8 or more characters', () => {
    expect(checkPasswordRules('abc123!', null).length).toBe(false)
    expect(checkPasswordRules('abcd1234', null).length).toBe(true)
  })

  it('needs a number or a symbol', () => {
    expect(checkPasswordRules('abcdefgh', null).complexity).toBe(false)
    expect(checkPasswordRules('abcdefg1', null).complexity).toBe(true)
    expect(checkPasswordRules('abcdefg!', null).complexity).toBe(true)
  })

  it('rejects the email or its local part, in any case', () => {
    expect(checkPasswordRules('Dave@Davesplumbing.com.au', 'dave@davesplumbing.com.au').notEmail).toBe(false)
    expect(checkPasswordRules('DAVE', 'dave@davesplumbing.com.au').notEmail).toBe(false)
    expect(checkPasswordRules('dave2026', 'dave@davesplumbing.com.au').notEmail).toBe(true)
  })

  it('counts rules met and is level only at 3', () => {
    expect(countPasswordRules(checkPasswordRules('', 'a@b.co'))).toBe(0)
    expect(countPasswordRules(checkPasswordRules('abc', 'a@b.co'))).toBe(1)
    expect(countPasswordRules(checkPasswordRules('abcdefgh', 'a@b.co'))).toBe(2)
    expect(isPasswordLevel('abcdefg1', 'a@b.co')).toBe(true)
    expect(isPasswordLevel('abcdefgh', 'a@b.co')).toBe(false)
  })

  it('works without an email (reset screen)', () => {
    expect(isPasswordLevel('abcdefg1')).toBe(true)
  })
})

describe('PasswordLevel', () => {
  it('shows the strength text and one chip per rule', async () => {
    const i18n = createI18nInstance()
    let renderer!: ReactTestRenderer.ReactTestRenderer
    await act(async () => {
      renderer = ReactTestRenderer.create(
        <I18nextProvider i18n={i18n}>
          <PasswordLevel password="abcdefgh" email="dave@example.com" />
        </I18nextProvider>,
      )
    })
    const json = JSON.stringify(renderer.toJSON())
    expect(json).toContain('Password strength: nearly level, 2 of 3 rules met')
    expect(json).toContain('8+ characters')
    expect(json).toContain('A number or symbol')
    expect(json).toContain('Not your email')
    expect(json).toContain('A number or a symbol, not met')
  })
})

describe('sign-in helpers', () => {
  it('keeps national mobile digits', () => {
    expect(normaliseMobileInput('0412 345 678')).toBe('412345678')
    expect(normaliseMobileInput('+61 412 345 678')).toBe('412345678')
    expect(isValidMobile('412345678')).toBe(true)
    expect(isValidMobile('212345678')).toBe(false)
  })

  it('maps both reset link forms to one path', () => {
    expect(normaliseLinkPath('auth/reset-password?token=abc')).toBe('/reset-password?token=abc')
    expect(normaliseLinkPath('/reset-password?token=abc')).toBe('/reset-password?token=abc')
  })
})
