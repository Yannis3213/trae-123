import axios from 'axios'
import type {
  AuditLog,
  CreateInspectionRequest,
  InspectionDetail,
  InspectionStatistics,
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
): Promise<PaginatedResponse<UnitInspection>> {
  const res = await api.get<PaginatedResponse<UnitInspection>>('/inspections', {
    params,
  })
  return res.data
}

export async function getInspection(id: string): Promise<InspectionDetail> {
  const res = await api.get<InspectionDetail>(`/inspections/${id}`)
  return res.data
}

export async function createInspection(
  data: CreateInspectionRequest
): Promise<UnitInspection> {
  const res = await api.post<UnitInspection>('/inspections', data)
  return res.data
}

export async function updateInspection(
  id: string,
  data: UpdateInspectionRequest
): Promise<UnitInspection> {
  const res = await api.put<UnitInspection>(`/inspections/${id}`, data)
  return res.data
}

export async function transitionStatus(
  id: string,
  data: StatusTransitionRequest
): Promise<UnitInspection> {
  const res = await api.post<UnitInspection>(`/inspections/${id}/transition`, data)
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
