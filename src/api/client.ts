import type {
  LoginRequest,
  LoginResponse,
  OrderListRequest,
  OrderListResponse,
  OrderCreateRequest,
  OrderDetail,
  OrderActionRequest,
  BatchActionRequest,
  BackendActionRequest,
  BackendBatchActionRequest,
  EvidenceSummary,
  StatisticsData,
  DemoExample,
} from '@/types'

const BASE_URL = '/api'

function getToken(): string | null {
  return localStorage.getItem('token')
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getToken()
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string>),
  }
  if (token) {
    headers['Authorization'] = `Bearer ${token}`
  }
  const res = await fetch(`${BASE_URL}${path}`, {
    ...options,
    headers,
  })
  const json = await res.json()
  if (!res.ok || json.code !== 200) {
    throw new Error(json.message || `HTTP ${res.status}`)
  }
  return json.data as T
}

export const api = {
  login(data: LoginRequest): Promise<LoginResponse> {
    return request('/auth/login', {
      method: 'POST',
      body: JSON.stringify(data),
    })
  },

  getOrders(params: OrderListRequest): Promise<OrderListResponse> {
    const query = new URLSearchParams()
    query.set('page', String(params.page))
    query.set('page_size', String(params.page_size))
    if (params.status) query.set('status', params.status)
    if (params.supplier) query.set('supplier', params.supplier)
    if (params.date_from) query.set('date_from', params.date_from)
    if (params.date_to) query.set('date_to', params.date_to)
    if (params.created_by) query.set('created_by', String(params.created_by))
    if (params.failure_type) query.set('failure_type', params.failure_type)
    return request(`/orders?${query.toString()}`)
  },

  getOrder(id: number): Promise<OrderDetail> {
    return request(`/orders/${id}`)
  },

  createOrder(data: OrderCreateRequest): Promise<Pick<OrderDetail, 'order'>> {
    return request('/orders', {
      method: 'POST',
      body: JSON.stringify(data),
    })
  },

  orderAction(id: number, data: BackendActionRequest): Promise<{ message: string }> {
    return request(`/orders/${id}/action`, {
      method: 'POST',
      body: JSON.stringify(data),
    })
  },

  batchAction(data: BackendBatchActionRequest): Promise<{ message: string }> {
    return request('/orders/batch', {
      method: 'POST',
      body: JSON.stringify(data),
    })
  },

  uploadAttachment(orderId: number, file: File): Promise<{ id: number; file_path: string }> {
    const formData = new FormData()
    formData.append('file', file)
    const token = getToken()
    return fetch(`${BASE_URL}/orders/${orderId}/attachments`, {
      method: 'POST',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: formData,
    }).then(res => {
      if (!res.ok) throw new Error('上传失败')
      return res.json().then(json => {
        if (json.code !== 200) throw new Error(json.message || '上传失败')
        return json.data
      })
    })
  },

  getEvidence(orderId: number): Promise<EvidenceSummary[]> {
    return request(`/orders/${orderId}/evidence`)
  },

  getStatistics(): Promise<StatisticsData> {
    return request('/statistics')
  },

  getDemoExamples(): Promise<DemoExample[]> {
    return request('/demo/examples')
  },
}
