'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { fetchSiteVersions, fetchSites, publishSite, rollbackSite } from '../api/sites'
import { usePanelSession } from '../../app/panel-session'
import { scopedKey } from './keys'

export function useSites() {
  const { orgId, profileId } = usePanelSession()
  return useQuery({ queryKey: scopedKey(orgId, profileId, 'sites'), queryFn: fetchSites })
}

/** Poll every 5s while a build is queued/building; stop on a final state. */
export function useSiteVersions(siteId: string | undefined) {
  const { orgId, profileId } = usePanelSession()
  return useQuery({
    queryKey: scopedKey(orgId, profileId, 'site-versions', siteId ?? 'none'),
    queryFn: () => fetchSiteVersions(siteId as string),
    enabled: !!siteId,
    refetchInterval: (query) => {
      const items = query.state.data?.items ?? []
      return items.some((v) => v.status === 'queued' || v.status === 'building') ? 5000 : false
    },
  })
}

export function usePublishSite() {
  const qc = useQueryClient()
  const { orgId, profileId } = usePanelSession()
  return useMutation({
    mutationFn: (vars: { id: string; idempotencyKey: string }) => publishSite(vars.id, profileId, vars.idempotencyKey),
    onSuccess: (_data, vars) => {
      qc.invalidateQueries({ queryKey: scopedKey(orgId, profileId, 'sites') })
      qc.invalidateQueries({ queryKey: scopedKey(orgId, profileId, 'site-versions', vars.id) })
    },
  })
}

export function useRollbackSite() {
  const qc = useQueryClient()
  const { orgId, profileId } = usePanelSession()
  return useMutation({
    mutationFn: (vars: { id: string; versionId: string; idempotencyKey: string }) =>
      rollbackSite(vars.id, vars.versionId, profileId, vars.idempotencyKey),
    onSuccess: (_data, vars) => {
      qc.invalidateQueries({ queryKey: scopedKey(orgId, profileId, 'sites') })
      qc.invalidateQueries({ queryKey: scopedKey(orgId, profileId, 'site-versions', vars.id) })
    },
  })
}