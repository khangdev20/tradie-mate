export type PasswordRuleId = 'length' | 'complexity' | 'not_email'

export function checkPassword(password: string, email?: string | null): PasswordRuleId[] {
  const failed: PasswordRuleId[] = []
  if (password.length < 8) failed.push('length')
  if (!/[0-9]/.test(password) && !/[^A-Za-z0-9]/.test(password)) failed.push('complexity')
  const normalized = email?.trim().toLowerCase()
  if (normalized) {
    const local = normalized.split('@')[0] ?? ''
    const candidate = password.trim().toLowerCase()
    if (candidate === normalized || (local.length > 0 && candidate === local)) failed.push('not_email')
  }
  return failed
}

export const passwordRules: Array<{ id: PasswordRuleId; label: string }> = [
  { id: 'length', label: '8+ characters' },
  { id: 'complexity', label: 'A number or symbol' },
  { id: 'not_email', label: 'Not your email' },
]

export function strengthLabel(met: number) {
  return ['Too short', 'Getting there', 'Nearly level', 'Level. Good to go.'][met] ?? 'Too short'
}
