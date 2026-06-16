import type { User, GridEvent, AuditLog, EventStatus, Role, BatchResult } from './types'

const BASE = '/api'

async function req<T = any>(path: string, options: RequestInit = {}): Promise<{ code: number; data: T; message?: string }> {
  const resp = await fetch(BASE + path, {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options
  })
  if (!resp.ok) {
    const body = await resp.json().catch(() => ({}))
    throw new Error((body as any).message || `请求失败 ${resp.status}`)
  }
  return resp.json()
}

export const api = {
  health: () => fetch(BASE + '/health').then(r => r.json()),

  getUsers: () => req<User[]>('/users'),

  login: (username: string) => req<User>('/login', {
    method: 'POST',
    body: JSON.stringify({ username })
  }),

  getEvents: (params: {
    role?: Role
    userId?: string
    status?: EventStatus
    keyword?: string
    priority?: string
    overdue?: string
  }) => {
    const q = new URLSearchParams()
    Object.entries(params).forEach(([k, v]) => { if (v) q.set(k, v as string) })
    return req<{ list: GridEvent[]; total: number; stats: Record<string, number> }>(`/events?${q.toString()}`)
  },

  getEventDetail: (id: string) => req<{ event: GridEvent; audits: AuditLog[] }>(`/events/${id}`),

  processEvent: (params: {
    eventId: string
    operatorId: string
    action: 'sign' | 'return' | 'complete' | 'dispatch'
    result?: string
    returnReason?: string
    auditRemark?: string
    targetUserId?: string
  }) => req<GridEvent>('/events/process', {
    method: 'POST',
    body: JSON.stringify(params)
  }),

  batchProcess: (params: {
    eventIds: string[]
    operatorId: string
    action: 'sign' | 'return' | 'complete'
    result?: string
    returnReason?: string
    auditRemark?: string
  }) => req<{ results: BatchResult[]; allSuccess: boolean; summary: string }>('/events/batch', {
    method: 'POST',
    body: JSON.stringify(params)
  })
}
