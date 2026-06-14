export const useAuth = () => useState('auth', () => ({
  user: null as any,
  token: '',
  isLoggedIn: false,
}))

export const useApi = () => {
  const config = useRuntimeConfig()
  const baseUrl = config.public.apiBase

  const getAuthHeaders = () => {
    const auth = useAuth()
    return {
      'Content-Type': 'application/json',
      'X-User-Id': auth.value.user?.id?.toString() || '',
    }
  }

  const request = async (path: string, options: any = {}) => {
    const url = `${baseUrl}${path}`
    const headers = { ...getAuthHeaders(), ...(options.headers || {}) }
    try {
      const res = await $fetch(url, { ...options, headers })
      return { data: res, error: null }
    } catch (err: any) {
      const errorData = err?.data || { detail: err.message || '请求失败', error_type: 'unknown' }
      return { data: null, error: errorData }
    }
  }

  return {
    login: (username: string, password: string) =>
      request('/auth/login', { method: 'POST', body: { username, password } }),
    
    getMe: () => request('/auth/me'),
    
    switchRole: (role: string) =>
      request('/auth/switch-role', { method: 'POST', body: { role } }),
    
    listUsers: () => request('/auth/users'),

    listApplications: (params: any = {}) => {
      const qs = Object.entries(params).filter(([_, v]) => v !== null && v !== undefined && v !== '').map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&')
      return request(`/applications${qs ? '?' + qs : ''}`)
    },

    getApplication: (id: number) => request(`/applications/${id}`),
    
    createApplication: (data: any) => request('/applications', { method: 'POST', body: data }),
    
    updateApplication: (id: number, data: any) => request(`/applications/${id}`, { method: 'PUT', body: data }),
    
    workflowAction: (id: number, data: any) => request(`/applications/${id}/workflow`, { method: 'POST', body: data }),

    listAttachments: (appId: number) => request(`/applications/${appId}/attachments`),
    
    createAttachment: (appId: number, data: any) => request(`/applications/${appId}/attachments`, { method: 'POST', body: data }),
    
    deleteAttachment: (appId: number, attId: number) => request(`/applications/${appId}/attachments/${attId}`, { method: 'DELETE' }),

    listRecords: (appId: number) => request(`/applications/${appId}/records`),
    
    listAuditNotes: (appId: number) => request(`/applications/${appId}/audit-notes`),
    
    createAuditNote: (appId: number, data: any) => request(`/applications/${appId}/audit-notes`, { method: 'POST', body: data }),

    listExceptions: (appId: number) => request(`/applications/${appId}/exceptions`),
    
    createException: (appId: number, data: any) => request(`/applications/${appId}/exceptions`, { method: 'POST', body: data }),
    
    resolveException: (appId: number, exId: number) => request(`/applications/${appId}/exceptions/${exId}/resolve`, { method: 'POST' }),

    calcRepayment: (data: any) => request('/applications/repayment-calc', { method: 'POST', body: data }),

    queueSummary: () => request('/applications/queues/summary'),

    precheckWorkflow: (id: number, action: string, version: number, status?: string) => {
      const qp: string[] = [`action=${encodeURIComponent(action)}`, `version=${version}`]
      if (status) qp.push(`status=${encodeURIComponent(status)}`)
      return request(`/applications/${id}/check?${qp.join('&')}`, { method: 'POST' })
    },

    listConflicts: (appId: number) => request(`/applications/${appId}/conflicts`),

    listLedgerDiffs: (appId: number) => request(`/applications/${appId}/ledger-diffs`),

    batchProcess: (data: any) => request('/batch/process', { method: 'POST', body: data }),

    batchPrecheck: (data: any) => request('/batch/precheck', { method: 'POST', body: data }),

    retryBatchResult: (batchResultId: number) =>
      request(`/batch/${batchResultId}/retry`, { method: 'POST' }),
    
    listBatchResults: (params: any = {}) => {
      const qs = Object.entries(params).filter(([_, v]) => v).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&')
      return request(`/batch/results${qs ? '?' + qs : ''}`)
    },
    
    importBatch: (data: any) => request('/batch/import', { method: 'POST', body: data }),
    
    listImportBatches: () => request('/batch/import-batches'),

    statsOverview: () => request('/stats/overview'),
    
    statsByStatus: () => request('/stats/by-status'),
    
    statsByHandler: () => request('/stats/by-handler'),
    
    statsBatchSummary: () => request('/stats/batch-summary'),
  }
}
