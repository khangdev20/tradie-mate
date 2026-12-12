import type { PanelSession } from './api'

/**
 * The signed-in workspace as the shell shows it (ADR-0042 D12): the organisation name from
 * `/v1/me` and the role. No invented head count or location.
 */
export function panelWorkspace(session: Pick<PanelSession, 'orgName' | 'role'>) {
  const name = session.orgName?.trim() || 'Your business'
  const initials = name
    .split(/\s+/)
    .filter((word) => /^[\p{L}\p{N}]/u.test(word))
    .slice(0, 2)
    .map((word) => word[0]!.toUpperCase())
    .join('') || 'TM'
  return {
    name,
    initials,
    meta: session.role === 'owner' ? 'Owner' : 'Manager',
    href: '/dashboard/settings',
  }
}
