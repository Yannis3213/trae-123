import api from './index'
import type { BatchImport, BatchImportItem } from '@/types'

export interface BatchImportItemInput {
  form_no: string
  title: string
}

export function batchImport(items: BatchImportItemInput[]) {
  return api.post<BatchImport & { items: BatchImportItem[] }>('/batch-imports', { items })
}

export function getBatchImports() {
  return api.get<{ items: BatchImport[]; total: number }>('/batch-imports')
}

export function getBatchImportDetail(batchId: number) {
  return api.get<BatchImport & { items: BatchImportItem[] }>(`/batch-imports/${batchId}`)
}

export function batchAdvance(batchId: number, targetStatus: string) {
  return api.post(`/batch-imports/${batchId}/advance`, { target_status: targetStatus })
}
