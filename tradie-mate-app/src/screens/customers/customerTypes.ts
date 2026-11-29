export interface Customer {
  id: string
  name: string
  phone: string
  email: string | null
  suburb: string | null
  state: string | null
  totalJobs: number
  totalSpentCents: number
  lastJobAt: string | null
  source: string
}

export interface CustomerDetails extends Customer {
  address: string | null
  postcode: string | null
  notes: string | null
  jobs: Array<{
    id: string
    title: string
    status: string
    scheduledAt: string | null
    completedAt: string | null
    createdAt: string
  }>
}

export const customerKeys = {
  lists: (tradieId: string | null) => ['customers', tradieId, 'list'] as const,
  detail: (tradieId: string | null, customerId?: string) => ['customers', tradieId, 'detail', customerId] as const,
}
