'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { createDomain, fetchDomains, removeDomain, setPrimaryDomain, verifyDomain } from '../api/domains'
import { usePanelSession } from '../../app/panel-session'
import { scopedKey } from './keys'

export function useDomains(siteId: string | undefined) {
  const { orgId, profileId } = usePanelSession()
  return useQuery({
    queryKey: scopedKey(orgId, profileId, 'domains', siteId ?? 'none'),
    queryFn: () => fetchDomains(siteId as string),
    enabled: !!siteId,
  })
}

function useDomainMutation(fn: (vars: { siteId: string; domainId: string; profileId: string }) => Promise<unknown>) {
  const qc = useQueryClient()
  const { orgId, profileId } = usePanelSession()
  return useMutation({
    mutationFn: (vars: { siteId: string; domainId: string }) => fn({ ...vars, profileId }),
    onSuccess: (_d, vars) => qc.invalidateQueries({ queryKey: scopedKey(orgId, profileId, 'domains', vars.siteId) }),
  })
}

export function useVerifyDomain() {
  return useDomainMutation(({ siteId, domainId, profileId }) => verifyDomain(siteId, domainId, profileId))
}

export function useSetPrimaryDomain() {
  return useDomainMutation(({ siteId, domainId, profileId }) => setPrimaryDomain(siteId, domainId, profileId))
}

export function useRemoveDomain() {
  return useDomainMutation(({ siteId, domainId, profileId }) => removeDomain(siteId, domainId, profileId))
}

export function useCreateDomain() {
  const qc = useQueryClient()
  const { orgId, profileId } = usePanelSession()
  return useMutation({
    mutationFn: (vars: { siteId: string; hostname: string; idempotencyKey: string }) =>
      createDomain(vars.siteId, vars.hostname, profileId, vars.idempotencyKey),
    onSuccess: (_d, vars) => qc.invalidateQueries({ queryKey: scopedKey(orgId, profileId, 'domains', vars.siteId) }),
  })
}