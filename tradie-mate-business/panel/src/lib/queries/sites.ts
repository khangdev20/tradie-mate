'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  createSite,
  fetchSite,
  fetchSiteVersions,
  fetchSites,
  publishSite,
  rollbackSite,
  saveDraft,
  switchTemplate,
} from '../api/sites'
import { usePanelSession } from '../../app/panel-session'
import { scopedKey } from './keys'

export function useSites() {
  const { orgId, profileId } = usePanelSession()
  return useQuery({ queryKey: scopedKey(orgId, profileId, 'sites'), queryFn: fetchSites })
}

export function useSite(siteId: string | undefined) {
  const { orgId, profileId } = usePanelSession()
  return useQuery({
    queryKey: scopedKey(orgId, profileId, 'site', siteId ?? 'none'),
    queryFn: () => fetchSite(siteId as string),
    enabled: !!siteId,
  })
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
    mutationFn: (vars: { id: string; idempotencyKey: string; draftRevision: number }) =>
      publishSite(vars.id, profileId, vars.idempotencyKey, vars.draftRevision),
    onSuccess: (_data, vars) => {
      qc.invalidateQueries({ queryKey: scopedKey(orgId, profileId, 'sites') })
      qc.invalidateQueries({ queryKey: scopedKey(orgId, profileId, 'site', vars.id) })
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

export function useSaveDraft() {
  const qc = useQueryClient()
  const { orgId, profileId } = usePanelSession()
  return useMutation({
    mutationFn: (vars: { id: string; draft: unknown; revision: number }) =>
      saveDraft(vars.id, vars.draft, vars.revision, profileId),
    onSuccess: (data, vars) => {
      // Keep the open editor's local draft; only refresh the list revision badge.
      qc.setQueryData(scopedKey(orgId, profileId, 'site', vars.id), (prev: unknown) => {
        if (!prev || typeof prev !== 'object') return prev
        return { ...prev, draftRevision: data.draftRevision, draft: vars.draft }
      })
      qc.invalidateQueries({ queryKey: scopedKey(orgId, profileId, 'sites') })
    },
  })
}

export function useCreateSite() {
  const qc = useQueryClient()
  const { orgId, profileId } = usePanelSession()
  return useMutation({
    mutationFn: (vars: { slug: string; templateId: string }) => createSite(vars, profileId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: scopedKey(orgId, profileId, 'sites') })
    },
  })
}

export function useSwitchTemplate() {
  const qc = useQueryClient()
  const { orgId, profileId } = usePanelSession()
  return useMutation({
    mutationFn: (vars: { id: string; templateId: string; revision: number }) =>
      switchTemplate(vars.id, vars.templateId, vars.revision, profileId),
    onSuccess: (_data, vars) => {
      qc.invalidateQueries({ queryKey: scopedKey(orgId, profileId, 'site', vars.id) })
      qc.invalidateQueries({ queryKey: scopedKey(orgId, profileId, 'sites') })
    },
  })
}
