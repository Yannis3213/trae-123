import axios from 'axios'
import { User, BaggageEvent, AuditTrail, BatchProcessResponse, BatchProcessRequest, StatusUpdateRequest, BaggageEventUpdate, Stats, BatchHistoryItem, BatchResultResponse } from '../types'

const BACKEND_PORT = 8005
const BASE_URL = `/api`

const api = axios.create({
  baseURL: BASE_URL,
  timeout: 10000
})

let authCredentials: { username: string; password: string } | null = null

export const setAuthCredentials = (username: string, password: string) => {
  authCredentials = { username, password }
  api.defaults.auth = { username, password }
}

export const clearAuthCredentials = () => {
  authCredentials = null
  api.defaults.auth = undefined
}

export const login = async (username: string, password: string): Promise<User> => {
  const response = await api.post<User>('/login', { username, password })
  setAuthCredentials(username, password)
  return response.data
}

export const getEvents = async (params?: {
  queue_type?: string
  status?: string
  event_type?: string
  is_overdue?: boolean
}): Promise<BaggageEvent[]> => {
  const response = await api.get<BaggageEvent[]>('/events', { params })
  return response.data
}

export const getEventDetail = async (eventId: number): Promise<BaggageEvent> => {
  const response = await api.get<BaggageEvent>(`/events/${eventId}`)
  return response.data
}

export const getAuditTrails = async (eventId: number): Promise<AuditTrail[]> => {
  const response = await api.get<AuditTrail[]>(`/events/${eventId}/audit-trails`)
  return response.data
}

export const updateEventStatus = async (
  eventId: number,
  data: StatusUpdateRequest
): Promise<BaggageEvent> => {
  const response = await api.put<BaggageEvent>(`/events/${eventId}/status`, data)
  return response.data
}

export const updateEvent = async (
  eventId: number,
  data: BaggageEventUpdate
): Promise<BaggageEvent> => {
  const response = await api.put<BaggageEvent>(`/events/${eventId}`, data)
  return response.data
}

export const batchProcess = async (
  data: BatchProcessRequest
): Promise<BatchProcessResponse> => {
  const response = await api.post<BatchProcessResponse>('/batch/process', data)
  return response.data
}

export const getStats = async (): Promise<Stats> => {
  const response = await api.get<Stats>('/stats')
  return response.data
}

export const getBatchHistory = async (): Promise<BatchHistoryItem[]> => {
  const response = await api.get<BatchHistoryItem[]>('/batch/history')
  return response.data
}

export const getBatchDetail = async (batchNo: string): Promise<BatchResultResponse[]> => {
  const response = await api.get<BatchResultResponse[]>(`/batch/${batchNo}`)
  return response.data
}

export default api
