export const API_BASE_URL = 'http://localhost:8004'

export interface User {
  id: number
  username: string
  real_name: string
  role: string
}

export interface ReturnOrder {
  id: number
  order_no: string
  order_type: string
  status: string
  customer_name: string
  product_name: string
  product_sku: string
  quantity: number
  version: number
  current_handler?: User | null
  created_at: string
  updated_at: string
}

export interface ProcessingTrack {
  id: number
  from_status?: string | null
  to_status: string
  handler_name: string
  handler_role: string
  action: string
  comment?: string | null
  processed_at: string
}

export interface Attachment {
  id: number
  file_name: string
  file_size: number
  uploaded_at: string
}

export interface ReturnOrderDetail extends ReturnOrder {
  return_reason?: string | null
  warehouse_entry_evidence?: string | null
  quality_evidence?: string | null
  location_evidence?: string | null
  location_code?: string | null
  quality_result?: string | null
  tracks: ProcessingTrack[]
  attachments: Attachment[]
  import_error?: string | null
  corrected_from_import_detail_id?: number | null
  corrected_from_batch_no?: string | null
  corrected_from_row_number?: number | null
}

export interface BatchImport {
  id: number
  batch_no: string
  file_name: string
  total_count: number
  success_count: number
  failed_count: number
  status: string
  imported_by_name: string
  imported_at: string
}

export interface ImportDetail {
  id: number
  row_number: number
  order_no: string
  success: boolean
  error_message?: string | null
  order_id?: number | null
  customer_name?: string | null
  product_name?: string | null
  product_sku?: string | null
  quantity?: number | null
  return_reason?: string | null
  order_type?: string | null
  corrected_by_name?: string | null
  corrected_at?: string | null
}

export interface CorrectedOrder {
  id: number
  order_no: string
  status: string
  order_type: string
  created_at: string
}

export interface ImportDetailFull {
  id: number
  batch_import_id: number
  batch_no: string
  row_number: number
  order_no: string
  success: boolean
  error_message?: string | null
  order_id?: number | null
  customer_name?: string | null
  product_name?: string | null
  product_sku?: string | null
  quantity?: number | null
  return_reason?: string | null
  order_type?: string | null
  raw_data?: string | null
  corrected_by_id?: number | null
  corrected_by_name?: string | null
  corrected_at?: string | null
  corrected_orders: CorrectedOrder[]
}

export interface BatchImportDetail extends BatchImport {
  details: ImportDetail[]
}

export interface OrderStatistics {
  total: number
  pending_assign: number
  transferred: number
  visited: number
  by_type: Record<string, number>
}

export function getAuthToken(): string | null {
  if (typeof window === 'undefined') return null
  return localStorage.getItem('auth_token')
}

export function setAuthToken(token: string) {
  localStorage.setItem('auth_token', token)
}

export function clearAuthToken() {
  localStorage.removeItem('auth_token')
  localStorage.removeItem('current_user')
}

export function getCurrentUser(): User | null {
  if (typeof window === 'undefined') return null
  const userStr = localStorage.getItem('current_user')
  return userStr ? JSON.parse(userStr) : null
}

export function setCurrentUser(user: User) {
  localStorage.setItem('current_user', JSON.stringify(user))
}

export async function apiRequest<T>(
  endpoint: string,
  options: RequestInit = {}
): Promise<{ success: boolean; message?: string; data: T }> {
  const token = getAuthToken()
  const headers: Record<string, string> = {
    ...(options.headers as Record<string, string> || {}),
  }

  if (token) {
    headers['Authorization'] = `Bearer ${token}`
  }

  if (!(options.body instanceof FormData) && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json'
  }

  const response = await fetch(`${API_BASE_URL}${endpoint}`, {
    ...options,
    headers,
  })

  const data = await response.json().catch(() => ({}))

  if (!response.ok) {
    const errorMessage = data.detail || data.message || `请求失败: ${response.status}`
    throw new Error(errorMessage)
  }

  return data
}

export const STATUS_COLORS: Record<string, string> = {
  '待分派': 'bg-amber-100 text-amber-800 border-amber-300',
  '已转办': 'bg-blue-100 text-blue-800 border-blue-300',
  '已回访': 'bg-green-100 text-green-800 border-green-300',
}

export const TYPE_COLORS: Record<string, string> = {
  '正常': 'bg-gray-100 text-gray-800 border-gray-300',
  '缺材料': 'bg-orange-100 text-orange-800 border-orange-300',
  '逾期': 'bg-red-100 text-red-800 border-red-300',
  '退回补正': 'bg-purple-100 text-purple-800 border-purple-300',
  '状态冲突': 'bg-pink-100 text-pink-800 border-pink-300',
}

export const IMPORT_STATUS_COLORS: Record<string, string> = {
  '成功': 'bg-green-100 text-green-800 border-green-300',
  '失败': 'bg-red-100 text-red-800 border-red-300',
  '部分成功': 'bg-amber-100 text-amber-800 border-amber-300',
}
