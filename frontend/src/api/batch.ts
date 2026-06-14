import request from '@/utils/request'
import { BatchStatus } from '@/utils/constants'

export interface BatchItem {
  id: string
  index: number
  rawData: string
  receiptId?: string
  receiptNo?: string
  success: boolean
  failReason?: string
}

export interface Batch {
  id: string
  batchNo: string
  source: string
  fileName: string
  total: number
  successCount: number
  failCount: number
  importer: string
  importTime: string
  status: BatchStatus
  duplicateList: BatchItem[]
  conflictList: BatchItem[]
  items: BatchItem[]
}

export interface BatchListResponse {
  list: Batch[]
  total: number
  page: number
  pageSize: number
}

export function getBatchListApi(params: { page?: number; pageSize?: number; keyword?: string }) {
  return request<any, { data: BatchListResponse }>({
    url: '/import/batches',
    method: 'get',
    params
  })
}

export function getBatchDetailApi(id: string) {
  return request<any, { data: Batch }>({
    url: `/import/batches/${id}`,
    method: 'get'
  })
}

export function retryBatchItemApi(batchId: string, itemIds?: string[]) {
  return request<any, { data: Batch }>({
    url: `/import/batches/${batchId}/retry`,
    method: 'post',
    data: itemIds ? { itemIds } : {}
  })
}

export function confirmImportApi(id: string) {
  return request<any, { data: { success: number; fail: number } }>({
    url: `/import/batches/${id}/confirm-import`,
    method: 'post',
    data: { confirmOverride: true }
  })
}

export function createMockImportBatchApi(data?: any) {
  return request<any, { data: Batch }>({
    url: '/import/batches',
    method: 'post',
    data: data || {}
  })
}
