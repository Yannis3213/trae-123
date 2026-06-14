import type {
  UserInfo, RecordDetail, RecordListItem, BatchImportResult, StatsData,
  EvidenceType, SeverityLevel, BatchAuditResult
} from './types.js'

const BASE = '/api'

let currentToken: string | null = localStorage.getItem('ck_token')

export function getToken(): string | null {
  return currentToken
}

export function setToken(token: string | null) {
  currentToken = token
  if (token) {
    localStorage.setItem('ck_token', token)
  } else {
    localStorage.removeItem('ck_token')
  }
}

async function request(path: string, options: RequestInit = {}): Promise<any> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> || {}),
  }
  if (currentToken) {
    headers['x-session-token'] = currentToken
  }

  const res = await fetch(`${BASE}${path}`, {
    ...options,
    headers,
  })

  const data = await res.json()

  if (!res.ok) {
    const error = new Error(data.error || `HTTP ${res.status}`)
    ;(error as any).status = res.status
    ;(error as any).data = data
    throw error
  }

  return data
}

export const api = {
  auth: {
    login(username: string, password: string) {
      return request('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ username, password }),
      }) as Promise<{ token: string; user: UserInfo }>
    },
    logout() {
      return request('/auth/logout', { method: 'POST' })
    },
    me() {
      return request('/auth/me') as Promise<UserInfo>
    },
  },

  records: {
    list(params: {
      status?: string; batch_no?: string; role?: string; stage?: string;
      overdue?: string; mine?: string; page?: number; pageSize?: number
    } = {}) {
      const qs = new URLSearchParams()
      if (params.status) qs.set('status', params.status)
      if (params.batch_no) qs.set('batch_no', params.batch_no)
      if (params.role) qs.set('role', params.role)
      if (params.stage) qs.set('stage', params.stage)
      if (params.overdue) qs.set('overdue', params.overdue)
      if (params.mine) qs.set('mine', params.mine)
      if (params.page) qs.set('page', String(params.page))
      if (params.pageSize) qs.set('pageSize', String(params.pageSize))
      const query = qs.toString()
      return request(`/records${query ? '?' + query : ''}`) as Promise<{ items: RecordListItem[]; total: number; page: number; pageSize: number }>
    },
    get(id: string) {
      return request(`/records/${id}`) as Promise<RecordDetail>
    },
    create(data: { batch_no?: string; source?: string }) {
      return request('/records', {
        method: 'POST',
        body: JSON.stringify(data),
      }) as Promise<{ id: string; batchNo: string; status: string; processingStage: string }>
    },
    update(id: string, data: { version: number; batch_no?: string }) {
      return request(`/records/${id}`, {
        method: 'PUT',
        body: JSON.stringify(data),
      })
    },
    submit(id: string, data: { version: number; remark?: string }) {
      return request(`/records/${id}/submit`, {
        method: 'POST',
        body: JSON.stringify(data),
      })
    },
    qcApprove(id: string, data: {
      version: number; remark?: string
      attachReasons?: { reason_code: string; reason_text: string; severity?: SeverityLevel }[]
    }) {
      return request(`/records/${id}/qc-approve`, {
        method: 'POST',
        body: JSON.stringify(data),
      })
    },
    forwardManager(id: string, data: { version: number; remark?: string }) {
      return request(`/records/${id}/forward-manager`, {
        method: 'POST',
        body: JSON.stringify(data),
      })
    },
    return_(id: string, data: {
      version: number; remark?: string
      attachReasons?: { reason_code: string; reason_text: string; severity?: SeverityLevel }[]
    }) {
      return request(`/records/${id}/return`, {
        method: 'POST',
        body: JSON.stringify(data),
      })
    },
    addAnomalyReason(id: string, data: {
      version?: number; reason_code: string; reason_text: string; severity?: SeverityLevel
    }) {
      return request(`/records/${id}/anomaly-reason`, {
        method: 'POST',
        body: JSON.stringify(data),
      })
    },
    uploadAttachment(id: string, data: {
      file_name: string; file_type?: string; file_size?: number;
      evidence_type: EvidenceType; remark?: string
    }) {
      return request(`/records/${id}/attachment`, {
        method: 'POST',
        body: JSON.stringify(data),
      }) as Promise<{ id: string; fileName: string }>
    },
    deleteAttachment(id: string, attachmentId: string) {
      return request(`/records/${id}/attachment/${attachmentId}`, {
        method: 'DELETE',
      })
    },
    updateFoodSample(id: string, data: { version: number } & Record<string, any>) {
      return request(`/records/${id}/food-sample`, {
        method: 'PUT',
        body: JSON.stringify(data),
      })
    },
    updateTemperature(id: string, data: { version: number } & Record<string, any>) {
      return request(`/records/${id}/temperature`, {
        method: 'PUT',
        body: JSON.stringify(data),
      })
    },
    updateAnomaly(id: string, data: { version: number } & Record<string, any>) {
      return request(`/records/${id}/anomaly`, {
        method: 'PUT',
        body: JSON.stringify(data),
      })
    },
    batchAction(ids: string[], action: 'submit' | 'return' | 'archive' | 'qc_approve' | 'forward_manager', remark?: string) {
      return request('/records/batch-action', {
        method: 'POST',
        body: JSON.stringify({ ids, action, remark }),
      }) as Promise<BatchAuditResult>
    },
  },

  batch: {
    import_(source: string, records: any[]) {
      return request('/batch/import', {
        method: 'POST',
        body: JSON.stringify({ source, records }),
      }) as Promise<BatchImportResult>
    },
    history() {
      return request('/batch/history') as Promise<any[]>
    },
    detail(batchId: string) {
      return request(`/batch/${batchId}`) as Promise<any>
    },
    retry(batchId: string, detailIds: string[]) {
      return request('/batch/retry', {
        method: 'POST',
        body: JSON.stringify({ batchId, detailIds }),
      }) as Promise<{ results: any[]; successCount: number; failCount: number }>
    },
  },

  audit: {
    recordLogs(recordId: string) {
      return request(`/audit/record/${recordId}`) as Promise<{ processLogs: any[]; auditNotes: any[] }>
    },
    addNote(recordId: string, note: string) {
      return request('/audit/note', {
        method: 'POST',
        body: JSON.stringify({ recordId, note }),
      })
    },
    stats() {
      return request('/audit/stats') as Promise<StatsData>
    },
  },
}
