import api from './index'
import type { BatchImport, BatchImportItem, BatchAdvanceItemInput, BatchAdvanceResultItem } from '@/types'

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

export function batchAdvance(batchId: number, items: BatchAdvanceItemInput[]) {
  return api.post<{
    batch_id: number
    batch_no: string
    advanced_count: number
    fail_count: number
    results: BatchAdvanceResultItem[]
  }>(`/batch-imports/${batchId}/advance`, { items })
}
