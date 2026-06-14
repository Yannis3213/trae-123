import axios from 'axios'
import type {
  User,
  AfterSalesOrder,
  ProcessRecord,
  AuditNote,
  ExceptionReason,
  Attachment,
  ImportBatch,
  ImportResult,
  BatchProcessResult,
  ApiResponse
} from '../types'

const request = axios.create({
  baseURL: '/api',
  timeout: 30000
})

request.interceptors.request.use(config => {
  const user = localStorage.getItem('currentUser')
  if (user) {
    const u: User = JSON.parse(user)
    config.headers['X-User-Id'] = u.id
    config.headers['X-User-Role'] = u.role
    config.headers['X-User-Token'] = u.token
  }
  return config
})

request.interceptors.response.use(
  response => response.data,
  error => {
    const data = error.response?.data || { code: 500, message: error.message, data: null }
    return Promise.reject(data)
  }
)

export const authApi = {
  login: (username: string, password: string): Promise<ApiResponse<User>> =>
    request.post('/auth/login', { username, password }),
  getDemoUsers: (): Promise<ApiResponse<User[]>> =>
    request.get('/auth/demo-users')
}

export const orderApi = {
  list: (params?: {
    status?: string
    keyword?: string
    handler?: string
    is_overdue?: boolean
    page?: number
    page_size?: number
  }): Promise<ApiResponse<{ list: AfterSalesOrder[]; total: number }>> =>
    request.get('/orders', { params }),

  detail: (id: string): Promise<ApiResponse<{
    order: AfterSalesOrder
    attachments: Attachment[]
    records: ProcessRecord[]
    audit_notes: AuditNote[]
    exceptions: ExceptionReason[]
  }>> => request.get(`/orders/${id}`),

  create: (data: Partial<AfterSalesOrder>): Promise<ApiResponse<AfterSalesOrder>> =>
    request.post('/orders', data),

  accept: (id: string, version: number): Promise<ApiResponse<AfterSalesOrder>> =>
    request.post(`/orders/${id}/accept`, { version }),

  process: (id: string, data: {
    version: number
    action: 'approve' | 'return' | 'reject'
    evidence_files?: string[]
    remark?: string
    exception_reason?: string
  }): Promise<ApiResponse<AfterSalesOrder>> =>
    request.post(`/orders/${id}/process`, data),

  review: (id: string, data: {
    version: number
    action: 'pass' | 'return' | 'reject'
    evidence_files?: string[]
    remark?: string
  }): Promise<ApiResponse<AfterSalesOrder>> =>
    request.post(`/orders/${id}/review`, data),

  correct: (id: string, data: {
    version: number
    updates: Partial<AfterSalesOrder>
    remark?: string
  }): Promise<ApiResponse<AfterSalesOrder>> =>
    request.post(`/orders/${id}/correct`, data),

  stats: (): Promise<ApiResponse<{
    total: number
    pending_accept: number
    accepted: number
    review_passed: number
    overdue: number
    returned: number
  }>> => request.get('/orders/stats')
}

export const importApi = {
  importBatch: (data: {
    source: string
    orders: Partial<AfterSalesOrder>[]
  }): Promise<ApiResponse<{
    batch: ImportBatch
    results: ImportResult[]
  }>> => request.post('/import/batch', data),

  listBatches: (): Promise<ApiResponse<ImportBatch[]>> =>
    request.get('/import/batches'),

  batchDetail: (batchId: string): Promise<ApiResponse<{
    batch: ImportBatch
    results: ImportResult[]
  }>> => request.get(`/import/batches/${batchId}`),

  retryFailed: (batchId: string): Promise<ApiResponse<{
    batch: ImportBatch
    results: ImportResult[]
  }>> => request.post(`/import/retry/${batchId}`)
}

export const batchApi = {
  process: (data: {
    action: 'accept' | 'process' | 'review'
    order_ids: string[]
    version_map: Record<string, number>
    evidence_files?: string[]
    remark?: string
  }): Promise<ApiResponse<BatchProcessResult[]>> =>
    request.post('/batch/process', data),

  retryFailed: (auditLogId: string, data: {
    action: 'accept' | 'process' | 'review'
    order_ids: string[]
    version_map: Record<string, number>
    evidence_files?: string[]
    remark?: string
  }): Promise<ApiResponse<BatchProcessResult[]>> =>
    request.post(`/batch/retry/${auditLogId}`, data),

  auditLog: (): Promise<ApiResponse<any[]>> =>
    request.get('/batch/audit-log')
}

export const auditApi = {
  list: (orderId?: string): Promise<ApiResponse<AuditNote[]>> =>
    request.get('/audit', { params: { order_id: orderId } }),

  exceptions: (params?: { resolved?: boolean; reason_code?: string }): Promise<ApiResponse<ExceptionReason[]>> =>
    request.get('/audit/exceptions', { params }),

  processRecords: (orderId: string): Promise<ApiResponse<ProcessRecord[]>> =>
    request.get(`/audit/records/${orderId}`)
}
