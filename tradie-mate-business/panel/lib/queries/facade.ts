'use client'

import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  fetchCustomer, fetchCustomerJobs, fetchCustomers, fetchInvoices, fetchPaymentsSummary, remindInvoice, saveCustomerNotes,
} from '../api/facade'
import { usePanelSession } from '../../app/panel-session'
import { scopedKey } from './keys'

/**
 * Cursor list with "Load more" (ADR-0039, ADR-0042 D14). `items` is every loaded row.
 * Keys stay scoped by org + profile.
 */
function useCursorList<T>(
  key: readonly unknown[],
  fetchPage: (cursor?: string) => Promise<{ items: T[]; nextCursor: string | null }>,
) {
  const query = useInfiniteQuery({
    queryKey: key,
    queryFn: ({ pageParam }) => fetchPage(pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  })
  const items = query.data?.pages.flatMap((page) => page.items) ?? []
  return { ...query, items }
}

/** `owing` adds the server-side "Owing" filter (ADR-0042 B2); it is part of the query key so paging stays correct. */
export function useCustomers(owing = false) {
  const { orgId, profileId } = usePanelSession()
  return useCursorList(scopedKey(orgId, profileId, 'customers', owing ? 'owing' : 'all'), (cursor) => fetchCustomers(cursor, owing))
}

/** A customer's job + invoice history (ADR-0042 B1). */
export function useCustomerJobs(id: string | undefined) {
  const { orgId, profileId } = usePanelSession()
  return useCursorList(
    scopedKey(orgId, profileId, 'customer-jobs', id ?? 'none'),
    (cursor) => fetchCustomerJobs(id as string, cursor),
  )
}

export function useCustomer(id: string | undefined) {
  const { orgId, profileId } = usePanelSession()
  return useQuery({
    queryKey: scopedKey(orgId, profileId, 'customer', id ?? 'none'),
    queryFn: () => fetchCustomer(id as string),
    enabled: !!id,
  })
}

export function usePaymentsSummary() {
  const { orgId, profileId } = usePanelSession()
  return useQuery({ queryKey: scopedKey(orgId, profileId, 'payments-summary'), queryFn: fetchPaymentsSummary })
}

export function useInvoices() {
  const { orgId, profileId } = usePanelSession()
  return useCursorList(scopedKey(orgId, profileId, 'invoices'), fetchInvoices)
}

export function useSaveCustomerNotes() {
  const qc = useQueryClient()
  const { orgId, profileId } = usePanelSession()
  return useMutation({
    mutationFn: (vars: { id: string; notes: string; idempotencyKey: string }) =>
      saveCustomerNotes(vars.id, vars.notes, profileId, vars.idempotencyKey),
    onSuccess: (_d, vars) => {
      qc.invalidateQueries({ queryKey: scopedKey(orgId, profileId, 'customer', vars.id) })
      qc.invalidateQueries({ queryKey: scopedKey(orgId, profileId, 'customers') })
    },
  })
}

export function useRemindInvoice() {
  const qc = useQueryClient()
  const { orgId, profileId } = usePanelSession()
  return useMutation({
    mutationFn: (vars: { id: string; idempotencyKey: string }) => remindInvoice(vars.id, profileId, vars.idempotencyKey),
    onSuccess: () => qc.invalidateQueries({ queryKey: scopedKey(orgId, profileId, 'invoices') }),
  })
}
// —— Wave 2/3 ——
import {
  fetchOverview, fetchReports, fetchQuotes, fetchQuotesSummary, fetchReviews, fetchReviewsSummary,
  fetchSchedule, nudgeQuotes, replyToReview, assignJob,
} from '../api/facade'

export function useOverview() {
  const { orgId, profileId } = usePanelSession()
  return useQuery({ queryKey: scopedKey(orgId, profileId, 'overview'), queryFn: fetchOverview })
}
export function useReports(period: string) {
  const { orgId, profileId } = usePanelSession()
  return useQuery({ queryKey: scopedKey(orgId, profileId, 'reports', period), queryFn: () => fetchReports(period) })
}
export function useQuotesSummary() {
  const { orgId, profileId } = usePanelSession()
  return useQuery({ queryKey: scopedKey(orgId, profileId, 'quotes-summary'), queryFn: fetchQuotesSummary })
}
export function useQuotes() {
  const { orgId, profileId } = usePanelSession()
  return useCursorList(scopedKey(orgId, profileId, 'quotes'), fetchQuotes)
}
export function useReviewsSummary() {
  const { orgId, profileId } = usePanelSession()
  return useQuery({ queryKey: scopedKey(orgId, profileId, 'reviews-summary'), queryFn: fetchReviewsSummary })
}
/** `profileId` filters reviews to one tradie server-side (ADR-0042 B1); it is part of the query key. */
export function useReviews(profileId?: string) {
  const { orgId, profileId: pid } = usePanelSession()
  return useCursorList(scopedKey(orgId, pid, 'reviews', profileId ?? 'all'), (cursor) => fetchReviews(cursor, profileId))
}
export function useSchedule(from: string, to: string) {
  const { orgId, profileId } = usePanelSession()
  return useQuery({ queryKey: scopedKey(orgId, profileId, 'schedule', from, to), queryFn: () => fetchSchedule(from, to) })
}
export function useNudgeQuotes() {
  const qc = useQueryClient()
  const { orgId, profileId } = usePanelSession()
  return useMutation({
    mutationFn: (vars: { idempotencyKey: string }) => nudgeQuotes(profileId, vars.idempotencyKey),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: scopedKey(orgId, profileId, 'quotes') })
      qc.invalidateQueries({ queryKey: scopedKey(orgId, profileId, 'quotes-summary') })
    },
  })
}
export function useReplyToReview() {
  const qc = useQueryClient()
  const { orgId, profileId } = usePanelSession()
  return useMutation({
    mutationFn: (vars: { id: string; reply: string; idempotencyKey: string }) => replyToReview(vars.id, vars.reply, profileId, vars.idempotencyKey),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: scopedKey(orgId, profileId, 'reviews') })
      qc.invalidateQueries({ queryKey: scopedKey(orgId, profileId, 'reviews-summary') })
    },
  })
}
export function useAssignJob() {
  const qc = useQueryClient()
  const { orgId, profileId } = usePanelSession()
  return useMutation({
    mutationFn: (vars: { jobId: string; profileId: string; day: string; idempotencyKey: string }) =>
      assignJob(vars.jobId, vars.profileId, vars.day, profileId, vars.idempotencyKey),
    onSuccess: () => qc.invalidateQueries({ queryKey: scopedKey(orgId, profileId, 'schedule') }),
  })
}
