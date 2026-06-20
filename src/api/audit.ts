import api from './index'
import type { AuditTrail } from '@/types'

export interface AuditTrailParams {
  form_no?: string
  action?: string
  operator?: string
  start_date?: string
  end_date?: string
  page?: number
  page_size?: number
}

export function getAuditTrails(params?: AuditTrailParams) {
  return api.get<{ items: AuditTrail[]; total: number }>('/audit-trails', { params })
}
