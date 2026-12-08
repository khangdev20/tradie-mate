'use client'

import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { acceptEnquiry, fetchEnquiries, fetchEnquiry, fetchTemplates, fetchTraffic } from '../api/website'
import type { EnquiryListItem } from '../api/website'
import { usePanelSession } from '../../app/panel-session'
import { scopedKey } from './keys'

/** Enquiries list with "Load more" (ADR-0042 B3, D14/D15). `status` filters server-side. */
export function useEnquiries(status?: string) {
  const { orgId, profileId } = usePanelSession()
  const query = useInfiniteQuery({
    queryKey: scopedKey(orgId, profileId, 'enquiries', status ?? 'all'),
    queryFn: ({ pageParam }) => fetchEnquiries(pageParam, status),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  })
  const items: EnquiryListItem[] = query.data?.pages.flatMap((page) => page.items) ?? []
  return { ...query, items }
}

export function useEnquiry(id: string | undefined) {
  const { orgId, profileId } = usePanelSession()
  return useQuery({
    queryKey: scopedKey(orgId, profileId, 'enquiry', id ?? 'none'),
    queryFn: () => fetchEnquiry(id as string),
    enabled: !!id,
  })
}

export function useAcceptEnquiry() {
  const { orgId, profileId } = usePanelSession()
  const client = useQueryClient()
  return useMutation({
    mutationFn: (input: { id: string; key: string }) => acceptEnquiry(input.id, profileId, input.key),
    onSuccess: (_result, { id }) => {
      void client.invalidateQueries({ queryKey: scopedKey(orgId, profileId, 'enquiry', id) })
      void client.invalidateQueries({ queryKey: scopedKey(orgId, profileId, 'enquiries') })
      void client.invalidateQueries({ queryKey: scopedKey(orgId, profileId, 'schedule') })
    },
  })
}

export function useTraffic(range: '7d' | '30d' | '12m') {
  const { orgId, profileId } = usePanelSession()
  return useQuery({ queryKey: scopedKey(orgId, profileId, 'traffic', range), queryFn: () => fetchTraffic(range) })
}

export function useTemplates() {
  const { orgId, profileId } = usePanelSession()
  return useQuery({ queryKey: scopedKey(orgId, profileId, 'templates'), queryFn: fetchTemplates })
}
