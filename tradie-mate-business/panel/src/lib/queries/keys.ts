'use client'

import { usePanelSession } from '../../app/panel-session'

/**
 * Query keys are scoped by org + profile so switching profile never shows another
 * business's data. The session gate clears the whole cache on identity change / sign-out.
 */
export const panelRoot = ['panel'] as const

export function scopedKey(orgId: string, profileId: string, resource: string, ...parts: readonly unknown[]) {
  return [...panelRoot, orgId, profileId, resource, ...parts] as const
}

export function usePanelScope() {
  const { orgId, profileId } = usePanelSession()
  return { orgId, profileId }
}

/** Key for a resource list/detail under the active org + profile. */
export function useScopedKey(resource: string, ...parts: readonly unknown[]) {
  const { orgId, profileId } = usePanelScope()
  return scopedKey(orgId, profileId, resource, ...parts)
}