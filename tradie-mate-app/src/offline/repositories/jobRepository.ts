// WatermelonDB is disabled for login testing due to RN 0.85 incompatibility.
// Offline job reads and writes are no-ops. The job list still comes from the API when online.
// Restore the original implementation after upgrading WatermelonDB (see Git history).

export interface LocalJobInput {
  id: string
  title: string
  status: string
  description?: string | null
  address?: string | null
  customerName?: string | null
  scheduledAt?: string | null
  photos?: string[] | null
  notes?: string | null
}

export async function saveLocalJobs(_jobs: LocalJobInput[]): Promise<void> {
  // No-op while offline storage is disabled.
}

export async function getLocalJobs(): Promise<LocalJobInput[]> {
  // No local copy while offline storage is disabled.
  return []
}
