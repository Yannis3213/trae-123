import axios from 'axios'
import type {
  ApiResponse,
  LoginResponse,
  RepairQuote,
  PaginatedResponse,
  QuoteAttachment,
  ProcessingRecord,
  User,
  QuoteStatus,
  AttachmentType,
  TransitionRequest,
  BatchTransitionRequest,
  BatchTransitionResult,
  ImportRequest,
  ImportItemResult,
  UpdateActualAmountRequest,
} from '@/types'

const api = axios.create({
  baseURL: 'http://localhost:8006',
  timeout: 10000,
  headers: {
    'Content-Type': 'application/json',
  },
})

api.interceptors.request.use(
  (config) => {
    if (typeof window !== 'undefined') {
      const token = localStorage.getItem('token')
      if (token) {
        config.headers.Authorization = `Bearer ${token}`
      }
    }
    return config
  },
  (error) => Promise.reject(error)
)

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      if (typeof window !== 'undefined') {
        localStorage.removeItem('token')
        localStorage.removeItem('user')
        localStorage.removeItem('role')
      }
    }
    return Promise.reject(error)
  }
)

export const authApi = {
  login: (username: string, password: string) =>
    api.post<ApiResponse<LoginResponse>>('/api/login', { username, password }),

  getMe: () =>
    api.get<ApiResponse<User>>('/api/me'),

  logout: () =>
    api.post<ApiResponse<void>>('/api/logout'),
}

export const quotesApi = {
  list: (params?: {
    page?: number
    page_size?: number
    status?: QuoteStatus
    keyword?: string
    is_overdue?: boolean
  }) =>
    api.get<ApiResponse<PaginatedResponse<RepairQuote>>>('/api/quotes', { params }),

  get: (id: string) =>
    api.get<ApiResponse<RepairQuote>>(`/api/quotes/${id}`),

  create: (data: Partial<RepairQuote>) =>
    api.post<ApiResponse<RepairQuote>>('/api/quotes', data),

  update: (id: string, data: Partial<RepairQuote> & { version: number }) =>
    api.put<ApiResponse<RepairQuote>>(`/api/quotes/${id}`, data),

  transition: (id: string, data: TransitionRequest) =>
    api.post<ApiResponse<RepairQuote>>(`/api/quotes/${id}/transition`, data),

  batchTransition: (data: BatchTransitionRequest) =>
    api.post<ApiResponse<{ total: number; success_count: number; fail_count: number; results: BatchTransitionResult[] }>>(
      '/api/quotes/batch-transition',
      data
    ),

  uploadAttachment: (id: string, data: { type: AttachmentType; file_name: string; file_path: string; file_size: number }) =>
    api.post<ApiResponse<QuoteAttachment>>(`/api/quotes/${id}/attachments`, data),

  deleteAttachment: (quoteId: string, attachmentId: number) =>
    api.delete<ApiResponse<void>>(`/api/quotes/${quoteId}/attachments/${attachmentId}`),

  getRecords: (id: string) =>
    api.get<ApiResponse<ProcessingRecord[]>>(`/api/quotes/${id}/records`),

  getStatistics: () =>
    api.get<ApiResponse<Record<QuoteStatus, number>>>('/api/quotes/statistics'),

  import: (data: ImportRequest) =>
    api.post<ApiResponse<{ batch: any; imported_count: number; results: ImportItemResult[] }>>('/api/quotes/import', data),

  updateActualAmount: (id: string, data: UpdateActualAmountRequest) =>
    api.put<ApiResponse<RepairQuote>>(`/api/quotes/${id}/actual-amount`, data),
}

export default api
