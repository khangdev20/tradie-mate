export type ReadinessState = 'positive' | 'warning' | 'danger' | 'todo'

export interface ReadinessItem {
  key: string
  name: string
  detail: string
  status: string
  state: ReadinessState
  route?: 'Documents' | 'PayoutSetup'
}

export interface OnboardingStatusPayload {
  onboarding_status?: string
  tradie?: {
    first_name?: string | null
    last_name?: string | null
    trade_type?: string | null
    abn_verified?: boolean
    abn_verification_status?: string | null
    business_name?: string | null
  } | null
  documents?: Array<{
    doc_type: string
    status: string
    expires_at?: string | null
  }>
  required_documents?: string[]
  blockers?: string[]
}

export interface TradeDocumentPayload {
  id: string
  docType: string
  documentNumber?: string | null
  issuer?: string | null
  status: string
  expiresAt?: string | null
  isExpired?: boolean
  daysUntilExpiry?: number | null
}

const DOC_LABELS: Record<string, string> = {
  TRADE_LICENCE: 'Trade licence',
  PUBLIC_LIABILITY_INSURANCE: 'Public liability insurance',
  WHITE_CARD: 'White Card',
  POLICE_CHECK: 'Police check',
  DRIVERS_LICENCE: 'Driver licence',
  ABN_CERTIFICATE: 'ABN certificate',
}

const TRADE_LABELS: Record<string, string> = {
  PLUMBER: 'Plumber',
  ELECTRICIAN: 'Electrician',
  CARPENTER: 'Carpenter',
  HVAC: 'HVAC',
  PAINTER: 'Painter',
  TILER: 'Tiler',
  ROOFER: 'Roofer',
  OTHER: 'Tradie',
}

export function formatTradeLabel(tradeType?: string | null): string {
  if (!tradeType) return 'Tradie'
  return TRADE_LABELS[tradeType.toUpperCase()] ?? tradeType
}

function formatDateShort(iso?: string | null): string | null {
  if (!iso) return null
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return null
  return d.toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: 'numeric' })
}

export function buildReadinessChecklist(
  onboarding: OnboardingStatusPayload | null,
  docs: TradeDocumentPayload[],
): ReadinessItem[] {
  const items: ReadinessItem[] = []
  const tradie = onboarding?.tradie

  // 1. ABN
  if (tradie?.abn_verified || tradie?.abn_verification_status === 'VERIFIED') {
    items.push({
      key: 'abn',
      name: 'ABN',
      detail: tradie.business_name || 'Verified with ABR',
      status: 'Checked',
      state: 'positive',
    })
  } else if (tradie?.abn_verification_status === 'PENDING_MANUAL_REVIEW') {
    items.push({
      key: 'abn',
      name: 'ABN',
      detail: tradie.business_name || 'Manual check in progress',
      status: 'In review',
      state: 'warning',
    })
  } else {
    items.push({
      key: 'abn',
      name: 'ABN',
      detail: 'Add your Australian Business Number',
      status: 'To do',
      state: 'todo',
    })
  }

  // 2. Documents (union of required_documents from onboarding + uploaded docs)
  const docByType = new Map<string, TradeDocumentPayload>()
  for (const d of docs) {
    docByType.set(d.docType, d)
  }
  const onboardingDocByType = new Map<string, { status: string; expires_at?: string | null }>()
  for (const d of onboarding?.documents ?? []) {
    onboardingDocByType.set(d.doc_type, d)
  }

  const orderedTypes = Array.from(
    new Set([
      ...(onboarding?.required_documents ?? ['TRADE_LICENCE', 'PUBLIC_LIABILITY_INSURANCE']),
      ...docs.map((d) => d.docType),
    ]),
  )

  for (const docType of orderedTypes) {
    const label = DOC_LABELS[docType] ?? docType.replace(/_/g, ' ')
    const full = docByType.get(docType)
    const summary = onboardingDocByType.get(docType)
    const status = (full?.status ?? summary?.status ?? 'MISSING').toUpperCase()
    const expiresAt = full?.expiresAt ?? summary?.expires_at ?? null
    const expiryText = formatDateShort(expiresAt)
    const computedDaysUntilExpiry = (() => {
      if (typeof full?.daysUntilExpiry === 'number') return full.daysUntilExpiry
      if (!expiresAt) return null
      const ms = new Date(expiresAt).getTime() - Date.now()
      return Number.isNaN(ms) ? null : Math.ceil(ms / (24 * 60 * 60 * 1000))
    })()

    if (status === 'MISSING') {
      items.push({
        key: `doc-${docType}`,
        name: label,
        detail: 'Required before taking jobs',
        status: 'To do',
        state: 'todo',
        route: 'Documents',
      })
      continue
    }

    if (full?.isExpired || status === 'EXPIRED' || (computedDaysUntilExpiry !== null && computedDaysUntilExpiry <= 0)) {
      items.push({
        key: `doc-${docType}`,
        name: label,
        detail: expiryText ? `Expired ${expiryText}` : 'Needs renewal',
        status: 'Expired',
        state: 'danger',
        route: 'Documents',
      })
      continue
    }

    if (
      status === 'EXPIRING_SOON' ||
      (computedDaysUntilExpiry !== null && computedDaysUntilExpiry <= 30)
    ) {
      items.push({
        key: `doc-${docType}`,
        name: label,
        detail: expiryText ? `Expires ${expiryText}` : 'Expiring soon',
        status: computedDaysUntilExpiry !== null ? `${Math.max(1, computedDaysUntilExpiry)} days left` : 'Expiring soon',
        state: 'warning',
        route: 'Documents',
      })
      continue
    }

    if (status === 'PENDING' || status === 'PENDING_REVIEW') {
      items.push({
        key: `doc-${docType}`,
        name: label,
        detail: expiryText ? `To ${expiryText}` : 'Submitted for check',
        status: 'In review',
        state: 'warning',
        route: 'Documents',
      })
      continue
    }

    const detailParts = [full?.issuer, expiryText ? `to ${expiryText}` : null].filter(Boolean)
    items.push({
      key: `doc-${docType}`,
      name: label,
      detail: detailParts.length > 0 ? detailParts.join(' · ') : 'Current',
      status: status === 'VERIFIED' ? 'Checked' : 'Current',
      state: 'positive',
      route: 'Documents',
    })
  }

  return items
}
