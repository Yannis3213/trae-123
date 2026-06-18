import type { ExpiryStatus } from '~/types'

export function useExpiry() {
  function computeExpiryStatus(dueDate: string): ExpiryStatus {
    if (!dueDate) return 'normal'
    const now = new Date()
    const due = new Date(dueDate)
    const diffMs = due.getTime() - now.getTime()
    const diffDays = diffMs / (1000 * 60 * 60 * 24)

    if (diffDays < 0) return 'overdue'
    if (diffDays <= 3) return 'approaching'
    return 'normal'
  }

  function getExpiryLabel(status: ExpiryStatus): string {
    const map: Record<ExpiryStatus, string> = {
      normal: '正常',
      approaching: '临期',
      overdue: '逾期'
    }
    return map[status]
  }

  function getExpiryColor(status: ExpiryStatus): string {
    const map: Record<ExpiryStatus, string> = {
      normal: '#059669',
      approaching: '#EA580C',
      overdue: '#DC2626'
    }
    return map[status]
  }

  return { computeExpiryStatus, getExpiryLabel, getExpiryColor }
}
