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
  evidenceFiles?: string[]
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
  responsiblePersonId?: number
  currentHandler: string
  currentHandlerName?: string
  currentHandlerId?: number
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
  total: number
  pending: number
  returned: number
  completed: number
  archived: number
  draft: number
  statusCounts: Record<string, number>
  priorityStats: { low: number; medium: number; high: number; urgent: number }
  priorityCounts: Record<string, number>
  exceptionCount: number
  trendStats: Array<{ date: string; returned: number; completed: number }>
  todoList: Receipt[]
}

function mapAttachmentFromBackend(raw: any): Attachment {
  return {
    id: String(raw.id),
    fileName: raw.fileName,
    fileType: raw.fileType,
    fileSize: raw.fileSize,
    url: raw.fileUrl,
    uploadTime: raw.uploadedAt,
    uploader: String(raw.uploadedBy),
  }
}

function mapProcessRecordFromBackend(raw: any): ProcessRecord {
  return {
    id: String(raw.id),
    time: raw.processedAt,
    operator: raw.operatorName,
    action: raw.actionType,
    fromStatus: raw.fromStatus,
    toStatus: raw.toStatus,
    result: raw.processResult,
    rejectReason: raw.rejectReason,
    evidenceFiles: Array.isArray(raw.evidenceFiles) ? raw.evidenceFiles : [],
    remark: raw.remark,
  }
}

function mapExceptionFromBackend(raw: any): ExceptionInfo {
  return {
    id: String(raw.id),
    type: raw.type,
    description: raw.description,
    reporter: raw.reportedByName || String(raw.reportedBy || ''),
    reportTime: raw.reportedAt,
    resolved: raw.resolved,
    resolver: raw.resolverName || (raw.resolverId ? String(raw.resolverId) : undefined),
    resolveTime: raw.resolvedAt,
  }
}

function mapAuditNoteFromBackend(raw: any): AuditNote {
  return {
    id: String(raw.id),
    time: raw.createdAt,
    operator: raw.operatorName,
    operationType: raw.action,
    content: raw.content,
  }
}

export function mapReceiptFromBackend(raw: any): Receipt {
  return {
    id: String(raw.id),
    receiptNo: raw.receiptNo,
    certificateType: raw.certType,
    certificateName: raw.certName,
    certificateNo: raw.certNo,
    receiverName: raw.recipientName,
    receiverIdCard: raw.recipientIdCard,
    receiverPhone: raw.recipientPhone,
    receiverAddress: raw.receiveAddress,
    priority: raw.priority,
    deadline: raw.deadline,
    responsiblePerson: raw.responsiblePersonName || String(raw.responsiblePersonId || ''),
    responsiblePersonName: raw.responsiblePersonName,
    responsiblePersonId: raw.responsiblePersonId,
    currentHandler: raw.currentHandlerName || String(raw.currentHandlerId || ''),
    currentHandlerName: raw.currentHandlerName,
    currentHandlerId: raw.currentHandlerId,
    status: raw.status,
    exceptionTags: Array.isArray(raw.exceptionTags) ? raw.exceptionTags : [],
    batchNo: raw.importBatchNo || '',
    importBatchId: raw.importBatchId ? String(raw.importBatchId) : undefined,
    source: raw.source,
    version: raw.version,
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
    attachments: (raw.attachments || []).map(mapAttachmentFromBackend),
    processRecords: (raw.processRecords || []).map(mapProcessRecordFromBackend),
    exceptions: (raw.exceptionReasons || []).map(mapExceptionFromBackend),
    exceptionReasons: (raw.exceptionReasons || []).map(mapExceptionFromBackend),
    auditNotes: (raw.auditNotes || []).map(mapAuditNoteFromBackend),
  }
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
  }).then(res => {
    if (res.data?.list) {
      res.data.list = res.data.list.map(mapReceiptFromBackend)
    }
    return res
  })
}

export function getReceiptDetailApi(id: string) {
  return request<any, { data: Receipt }>({
    url: `/cert-receipts/${id}`,
    method: 'get'
  }).then(res => {
    if (res.data) {
      res.data = mapReceiptFromBackend(res.data)
    }
    return res
  })
}

export function getReceiptStatsApi() {
  return request<any, { data: ReceiptStatsResponse }>({
    url: '/cert-receipts/stats',
    method: 'get'
  }).then(res => {
    if (res.data?.todoList) {
      res.data.todoList = res.data.todoList.map(mapReceiptFromBackend)
    }
    return res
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

export function batchExceptionReturnApi(items: Array<{ id: string | number; version: number }>, reason: string) {
  return request<any, { data: BatchStatusResponse }>({
    url: '/cert-receipts/batch-status',
    method: 'post',
    data: {
      items: items.map(item => ({
        id: Number(item.id),
        targetStatus: 'EXCEPTION_RETURN',
        version: item.version,
        rejectReason: reason
      })),
      continueOnError: true
    }
  })
}

export function batchSignCompleteApi(items: Array<{ id: string | number; version: number }>) {
  return request<any, { data: BatchStatusResponse }>({
    url: '/cert-receipts/batch-status',
    method: 'post',
    data: {
      items: items.map(item => ({
        id: Number(item.id),
        targetStatus: 'SIGN_COMPLETED',
        version: item.version,
        evidenceFiles: ['/uploads/batch-placeholder.pdf']
      })),
      continueOnError: true
    }
  })
}

export function batchArchiveApi(items: Array<{ id: string | number; version: number }>) {
  return request<any, { data: BatchStatusResponse }>({
    url: '/cert-receipts/batch-status',
    method: 'post',
    data: {
      items: items.map(item => ({
        id: Number(item.id),
        targetStatus: 'ARCHIVED',
        version: item.version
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
