import request from '@/utils/request'
import type { ReceiptFilter } from '@/stores/receipt'
import { ReceiptStatus, Priority, ExceptionTag } from '@/utils/constants'

export interface Attachment {
  id: string
  fileName: string
  fileType: string
  fileSize: number
  uploadTime: string
  uploader: string
  url: string
}

export interface ExceptionInfo {
  id: string
  type: ExceptionTag
  description: string
  reporter: string
  reportTime: string
  resolved: boolean
  resolver?: string
  resolveTime?: string
}

export interface AuditNote {
  id: string
  time: string
  operator: string
  operationType: string
  content: string
}

export interface ProcessRecord {
  id: string
  time: string
  operator: string
  action: string
  fromStatus?: ReceiptStatus
  toStatus?: ReceiptStatus
  result?: string
  rejectReason?: string
  evidenceFiles?: Attachment[]
  remark?: string
}

export interface Receipt {
  id: string
  receiptNo: string
  certificateType: string
  certificateName: string
  certificateNo: string
  receiverName: string
  receiverIdCard: string
  receiverPhone: string
  receiverAddress: string
  priority: Priority
  deadline: string
  responsiblePerson: string
  responsiblePersonName?: string
  currentHandler: string
  currentHandlerName?: string
  status: ReceiptStatus
  exceptionTags: ExceptionTag[]
  batchNo: string
  importBatchId?: string
  source: string
  version: number
  createdAt: string
  updatedAt: string
  attachments: Attachment[]
  processRecords: ProcessRecord[]
  exceptions: ExceptionInfo[]
  exceptionReasons?: ExceptionInfo[]
  auditNotes: AuditNote[]
}

export interface ReceiptListResponse {
  list: Receipt[]
  total: number
  page: number
  pageSize: number
}

export interface ReceiptStatsResponse {
  pending: number
  returned: number
  completed: number
  archived: number
  priorityStats: { low: number; medium: number; high: number; urgent: number }
  trendStats: Array<{ date: string; returned: number; completed: number }>
  todoList: Receipt[]
}

export function getReceiptListApi(filters: Partial<ReceiptFilter>) {
  const params: Record<string, any> = { ...filters }
  if (filters.responsiblePerson) {
    params.responsiblePersonId = filters.responsiblePerson
  }
  if (filters.currentHandler) {
    params.currentHandlerId = filters.currentHandler
  }
  if (filters.exceptionTag) {
    params.exceptionTags = filters.exceptionTag
  }
  if (filters.batchNo) {
    params.importBatchId = filters.batchNo
  }
  return request<any, { data: ReceiptListResponse }>({
    url: '/cert-receipts',
    method: 'get',
    params
  })
}

export function getReceiptDetailApi(id: string) {
  return request<any, { data: Receipt }>({
    url: `/cert-receipts/${id}`,
    method: 'get'
  })
}

export function getReceiptStatsApi() {
  return request<any, { data: ReceiptStatsResponse }>({
    url: '/cert-receipts/stats',
    method: 'get'
  })
}

export function createReceiptApi(data: any) {
  return request<any, { data: Receipt }>({
    url: '/cert-receipts',
    method: 'post',
    data
  })
}

export function submitReceiptApi(id: string, version: number) {
  return request<any, { data: Receipt }>({
    url: `/cert-receipts/${id}/status`,
    method: 'patch',
    data: { targetStatus: 'PENDING_SIGN', version }
  })
}

export interface ExceptionReturnParams {
  reason: string
  exceptionType: ExceptionTag
  attachments?: Attachment[]
  version: number
}

export function exceptionReturnApi(id: string, params: ExceptionReturnParams) {
  return request<any, { data: Receipt }>({
    url: `/cert-receipts/${id}/status`,
    method: 'patch',
    data: {
      targetStatus: 'EXCEPTION_RETURN',
      version: params.version,
      rejectReason: params.reason,
      evidenceFiles: params.attachments?.map(a => a.url) || []
    }
  })
}

export interface SignCompleteParams {
  result: string
  evidenceFiles: Attachment[]
  version: number
}

export function signCompleteApi(id: string, params: SignCompleteParams) {
  return request<any, { data: Receipt }>({
    url: `/cert-receipts/${id}/status`,
    method: 'patch',
    data: {
      targetStatus: 'SIGN_COMPLETED',
      version: params.version,
      evidenceFiles: params.evidenceFiles.map(f => f.url),
      remark: params.result
    }
  })
}

export function archiveReceiptApi(id: string, version: number) {
  return request<any, { data: Receipt }>({
    url: `/cert-receipts/${id}/status`,
    method: 'patch',
    data: { targetStatus: 'ARCHIVED', version }
  })
}

export function resubmitApi(id: string, version: number) {
  return request<any, { data: Receipt }>({
    url: `/cert-receipts/${id}/status`,
    method: 'patch',
    data: { targetStatus: 'PENDING_SIGN', version }
  })
}

export interface AddAuditNoteParams {
  content: string
  operationType: string
}

export function addAuditNoteApi(id: string, params: AddAuditNoteParams) {
  return request<any, { data: AuditNote }>({
    url: `/cert-receipts/${id}/audit-note`,
    method: 'post',
    data: { action: params.operationType, content: params.content }
  })
}

export interface BatchOperationResult {
  id: string
  receiptNo?: string
  success: boolean
  status?: string
  version?: number
  error?: string
  reason?: string
}

export interface BatchStatusResponse {
  total: number
  successCount: number
  failCount: number
  results: BatchOperationResult[]
}

export function batchExceptionReturnApi(ids: string[], reason: string, exceptionType: ExceptionTag) {
  return request<any, { data: BatchStatusResponse }>({
    url: '/cert-receipts/batch-status',
    method: 'post',
    data: {
      items: ids.map(id => ({
        id,
        targetStatus: 'EXCEPTION_RETURN',
        version: 1,
        rejectReason: reason
      })),
      continueOnError: true
    }
  })
}

export function batchSignCompleteApi(ids: string[]) {
  return request<any, { data: BatchStatusResponse }>({
    url: '/cert-receipts/batch-status',
    method: 'post',
    data: {
      items: ids.map(id => ({
        id,
        targetStatus: 'SIGN_COMPLETED',
        version: 1,
        evidenceFiles: ['/uploads/batch-placeholder.pdf']
      })),
      continueOnError: true
    }
  })
}

export function batchArchiveApi(ids: string[]) {
  return request<any, { data: BatchStatusResponse }>({
    url: '/cert-receipts/batch-status',
    method: 'post',
    data: {
      items: ids.map(id => ({
        id,
        targetStatus: 'ARCHIVED',
        version: 1
      })),
      continueOnError: true
    }
  })
}

export function uploadAttachmentApi(formData: FormData) {
  return request<any, { data: Attachment }>({
    url: '/attachments/upload',
    method: 'post',
    data: formData,
    headers: {
      'Content-Type': 'multipart/form-data'
    }
  })
}
