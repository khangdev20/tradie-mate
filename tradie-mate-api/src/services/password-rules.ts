export type PasswordRuleId = 'length' | 'complexity' | 'not_email'

export function checkPassword(password: string, email?: string | null): PasswordRuleId[] {
  const failed: PasswordRuleId[] = []
  if (password.length < 8) failed.push('length')
  if (!/[0-9]/.test(password) && !/[^A-Za-z0-9]/.test(password)) failed.push('complexity')

  const normalized = email?.trim().toLowerCase()
  if (normalized) {
    const local = normalized.split('@')[0] ?? ''
    const candidate = password.trim().toLowerCase()
    if (candidate === normalized || (local.length > 0 && candidate === local)) {
      failed.push('not_email')
    }
  }
  return failed
}

export function passwordRuleMessage(failed: PasswordRuleId[]): string {
  if (failed.includes('length')) return 'Use at least 8 characters.'
  if (failed.includes('complexity')) return 'Include a number or a symbol.'
  if (failed.includes('not_email')) return 'That password is too close to this email.'
  return 'Choose a stronger password.'
}
