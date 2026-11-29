// WatermelonDB tạm tắt để chạy test login (chưa hợp RN 0.85).
// Lưu/đọc job offline là no-op. Danh sách job vẫn lấy từ API khi online.
// Khi nâng cấp WatermelonDB xong, khôi phục bản gốc (xem git history).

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
  // Offline storage tắt — không làm gì.
}

export async function getLocalJobs(): Promise<LocalJobInput[]> {
  // Offline storage tắt — không có bản local.
  return []
}
