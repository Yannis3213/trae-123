import type {
  ReplacementOrder,
  OrderDetail,
  CreateOrderRequest,
  ProcessOrderRequest,
  BatchProcessRequest,
  BatchProcessResponse,
  ImportRequest,
  ImportResponse,
  ImportBatchDetail,
  Attachment,
  CreateAttachmentRequest,
  PaginatedResponse,
  ProcessRecord,
  ListQueryParams,
  AuditTrailQueryParams,
  ProcessError,
} from '@/types'
import { useAppStore } from '@/store/useAppStore'

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const store = useAppStore.getState()
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Role': store.currentRole,
    'X-User-Id': store.currentUserId,
  }

  const res = await fetch(url, {
    ...options,
    headers: {
      ...headers,
      ...(options?.headers as Record<string, string>),
    },
  })

  if (!res.ok) {
    const body = await res.json().catch(() => ({ message: `HTTP ${res.status}` }))
    const err: ProcessError = {
      code: body.code || 'UNKNOWN',
      message: body.message || body.detail || `HTTP ${res.status}`,
      detail: body.detail || '',
      current_status: body.current_status || '',
      current_version: body.current_version || 0,
    }
    throw err
  }

  return res.json()
}

export const api = {
  listOrders(params?: ListQueryParams): Promise<PaginatedResponse<ReplacementOrder>> {
    const sp = new URLSearchParams()
    if (params?.status) sp.set('status', params.status)
    if (params?.role) sp.set('role', params.role)
    if (params?.page) sp.set('page', String(params.page))
    if (params?.page_size) sp.set('page_size', String(params.page_size))
    if (params?.keyword) sp.set('keyword', params.keyword)
    const qs = sp.toString()
    return request(`/api/replacement-orders${qs ? '?' + qs : ''}`)
  },

  getOrder(id: string): Promise<OrderDetail> {
    return request(`/api/replacement-orders/${id}`)
  },

  createOrder(data: CreateOrderRequest): Promise<ReplacementOrder> {
    return request('/api/replacement-orders', {
      method: 'POST',
      body: JSON.stringify(data),
    })
  },

  processOrder(id: string, data: ProcessOrderRequest): Promise<ReplacementOrder> {
    return request(`/api/replacement-orders/${id}/process`, {
      method: 'PUT',
      body: JSON.stringify(data),
    })
  },

  batchProcess(data: BatchProcessRequest): Promise<BatchProcessResponse> {
    return request('/api/replacement-orders/batch-process', {
      method: 'POST',
      body: JSON.stringify(data),
    })
  },

  importOrders(data: ImportRequest): Promise<ImportResponse> {
    return request('/api/replacement-orders/import', {
      method: 'POST',
      body: JSON.stringify(data),
    })
  },

  getImportBatch(batchId: string): Promise<ImportBatchDetail> {
    return request(`/api/import/${batchId}`)
  },

  getAuditTrail(params?: AuditTrailQueryParams): Promise<PaginatedResponse<ProcessRecord>> {
    const sp = new URLSearchParams()
    if (params?.order_id) sp.set('order_id', params.order_id)
    if (params?.role) sp.set('role', params.role)
    if (params?.action) sp.set('action', params.action)
    if (params?.start_date) sp.set('start_date', params.start_date)
    if (params?.end_date) sp.set('end_date', params.end_date)
    if (params?.page) sp.set('page', String(params.page))
    if (params?.page_size) sp.set('page_size', String(params.page_size))
    const qs = sp.toString()
    return request(`/api/audit-trail${qs ? '?' + qs : ''}`)
  },

  getAttachments(orderId: string): Promise<Attachment[]> {
    return request(`/api/replacement-orders/${orderId}/attachments`)
  },

  addAttachment(orderId: string, data: CreateAttachmentRequest): Promise<Attachment> {
    return request(`/api/replacement-orders/${orderId}/attachments`, {
      method: 'POST',
      body: JSON.stringify(data),
    })
  },
}
