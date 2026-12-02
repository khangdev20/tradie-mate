import { describe, expect, it } from 'vitest'
import { checkPassword } from '../../src/services/password-rules'

describe('checkPassword', () => {
  it('accepts a password that meets every rule', () => {
    expect(checkPassword('Password1', 'dave@tradiemate.com')).toEqual([])
  })

  it('rejects short passwords', () => {
    expect(checkPassword('Ab1!', 'dave@tradiemate.com')).toContain('length')
  })

  it('requires a number or symbol', () => {
    expect(checkPassword('Password', 'dave@tradiemate.com')).toContain('complexity')
  })

  it('rejects the email and local-part', () => {
    expect(checkPassword('dave@tradiemate.com', 'dave@tradiemate.com')).toContain('not_email')
    expect(checkPassword('Dave', 'dave@tradiemate.com')).toEqual(expect.arrayContaining(['complexity', 'length']))
    expect(checkPassword('dave', 'dave@tradiemate.com')).toEqual(expect.arrayContaining(['not_email']))
  })
})
