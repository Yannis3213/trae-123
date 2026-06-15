import request from '@/utils/request'
import { BatchStatus } from '@/utils/constants'

export interface BatchItem {
  id: string
  index: number
  rawData: string
  originalData?: any
  receiptId?: string
  receiptNo?: string
  success: boolean
  skipped?: boolean
  failReason?: string
  skipReason?: string
  errorMessage?: string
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

function mapBatchItemFromBackend(raw: any): BatchItem {
  const originalDataObj = typeof raw.originalData === 'string' 
    ? (() => { try { return JSON.parse(raw.originalData) } catch { return {} } })() 
    : (raw.originalData || {})
  return {
    id: String(raw.id),
    index: raw.rowIndex,
    rawData: typeof raw.originalData === 'string' ? raw.originalData : JSON.stringify(originalDataObj),
    originalData: originalDataObj,
    receiptId: raw.certReceiptId ? String(raw.certReceiptId) : undefined,
    receiptNo: raw.receiptNo || undefined,
    success: raw.success,
    skipped: raw.skipped,
    failReason: raw.errorMessage || raw.failReason || undefined,
    skipReason: raw.skipReason || undefined,
    errorMessage: raw.errorMessage || undefined,
  }
}

function mapBatchFromBackend(raw: any): Batch {
  return {
    id: String(raw.id),
    batchNo: raw.batchNo,
    source: raw.source,
    fileName: raw.fileName,
    total: raw.totalCount,
    successCount: raw.successCount,
    failCount: raw.failCount,
    importer: raw.importedByName || String(raw.importedBy || ''),
    importTime: raw.importedAt,
    status: raw.status,
    duplicateList: (raw.duplicateList || []).map(mapBatchItemFromBackend),
    conflictList: (raw.conflictList || []).map(mapBatchItemFromBackend),
    items: (raw.items || []).map(mapBatchItemFromBackend),
  }
}

export function getBatchListApi(params: { page?: number; pageSize?: number; keyword?: string }) {
  return request<any, { data: BatchListResponse }>({
    url: '/import/batches',
    method: 'get',
    params
  }).then((res: any) => {
    if (res.data?.list) {
      res.data.list = res.data.list.map(mapBatchFromBackend)
    }
    return res
  })
}

export function getBatchDetailApi(id: string) {
  return request<any, { data: Batch }>({
    url: `/import/batches/${id}`,
    method: 'get'
  }).then((res: any) => {
    if (res.data) {
      res.data = mapBatchFromBackend(res.data)
    }
    return res
  })
}

export function retryBatchItemApi(batchId: string, itemIds?: string[]) {
  const data: { itemIds?: number[] } = {}
  if (itemIds && itemIds.length > 0) {
    data.itemIds = itemIds.map(id => parseInt(id, 10))
  }
  return request<any, { data: Batch }>({
    url: `/import/batches/${batchId}/retry`,
    method: 'post',
    data
  })
}

export function confirmImportApi(id: string, params: { 
  confirmOverride: boolean; 
  overrideIds?: number[];
  skipIds?: number[];
}) {
  return request<any, { 
    data: { 
      batchId: string | number;
      processedCount: number;
      successCount: number;
      failCount: number;
      skippedCount: number;
      currentStatus: string;
      totalSuccessCount: number;
      totalFailCount: number;
      results: Array<{
        batchItemId: number;
        rowIndex: number;
        receiptNo?: string;
        success: boolean;
        skipped: boolean;
        error?: string;
        reason?: string;
        type?: string;
        certReceiptId?: number;
      }>
    } 
  }>({
    url: `/import/batches/${id}/confirm-import`,
    method: 'post',
    data: params
  })
}

export interface CreateImportBatchParams {
  batchNo: string
  source?: string
  fileName?: string
  items: Array<{
    receiptNo: string
    certType: string
    certName: string
    certNo: string
    recipientName: string
    recipientIdCard: string
    recipientPhone?: string
    receiveAddress?: string
    priority?: string
    deadline?: string
  }>
  confirmOverride?: boolean
  remark?: string
}

export function createImportBatchApi(data: CreateImportBatchParams) {
  return request<any, { data: Batch }>({
    url: '/import/batches',
    method: 'post',
    data
  })
}
