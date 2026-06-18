import axios from 'axios'
import type {
  AuditLog,
  CreateInspectionRequest,
  InspectionDetail,
  InspectionDetailResponse,
  InspectionStatistics,
  InspectionSummaryResponse,
  LoginRequest,
  LoginResponse,
  PaginatedResponse,
  StatusTransitionRequest,
  UnitInspection,
  UpdateInspectionRequest,
  UserInfo,
} from '@/types'
import { logout } from './auth'

const api = axios.create({
  baseURL: '/api',
  headers: {
    'Content-Type': 'application/json',
  },
})

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token')
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      logout()
      window.location.href = '/login'
    }
    return Promise.reject(error)
  }
)

export async function login(req: LoginRequest): Promise<LoginResponse> {
  const res = await api.post<LoginResponse>('/auth/login', req)
  return res.data
}

export async function getMe(): Promise<UserInfo> {
  const res = await api.get<UserInfo>('/auth/me')
  return res.data
}

interface ListInspectionsParams {
  status?: string
  page?: number
  page_size?: number
  search?: string
}

export async function getInspections(
  params?: ListInspectionsParams
): Promise<PaginatedResponse<InspectionSummaryResponse>> {
  const res = await api.get<PaginatedResponse<InspectionSummaryResponse>>('/inspections', {
    params,
  })
  return res.data
}

export async function getInspection(id: string): Promise<InspectionDetailResponse> {
  const res = await api.get<InspectionDetailResponse>(`/inspections/${id}`)
  return res.data
}

export async function createInspection(
  data: CreateInspectionRequest
): Promise<InspectionDetailResponse> {
  const res = await api.post<InspectionDetailResponse>('/inspections', data)
  return res.data
}

export async function updateInspection(
  id: string,
  data: UpdateInspectionRequest
): Promise<InspectionDetailResponse> {
  const res = await api.put<InspectionDetailResponse>(`/inspections/${id}`, data)
  return res.data
}

export async function transitionStatus(
  id: string,
  data: StatusTransitionRequest
): Promise<InspectionDetailResponse> {
  const res = await api.post<InspectionDetailResponse>(`/inspections/${id}/transition`, data)
  return res.data
}

export async function getAuditLogs(id: string): Promise<AuditLog[]> {
  const res = await api.get<AuditLog[]>(`/inspections/${id}/audit-logs`)
  return res.data
}

export async function getStatistics(): Promise<InspectionStatistics> {
  const res = await api.get<InspectionStatistics>('/statistics')
  return res.data
}

export default api
