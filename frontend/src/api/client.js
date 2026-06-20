const API_BASE = '/api'

export async function apiRequest(url, options = {}) {
  const fullUrl = url.startsWith('/') ? `${API_BASE}${url}` : `${API_BASE}/${url}`
  const config = {
    headers: {
      'Content-Type': 'application/json',
      ...options.headers,
    },
    ...options,
  }
  if (options.body && typeof options.body !== 'string') {
    config.body = JSON.stringify(options.body)
  }
  const res = await fetch(fullUrl, config)
  if (!res.ok) {
    throw new Error(`API Error: ${res.status}`)
  }
  return res.json()
}

export function getRoleApi(role) {
  return {
    getRoleInfo: () => apiRequest(`/${role}/role-info`),
    getStatistics: () => apiRequest(`/${role}/statistics`),
    listWarnings: (params = {}) => {
      const query = new URLSearchParams(params).toString()
      return apiRequest(`/${role}/risk-warnings${query ? '?' + query : ''}`)
    },
    getWarning: (id) => apiRequest(`/${role}/risk-warnings/${id}`),
    createWarning: (data) => apiRequest(`/${role}/risk-warnings`, {
      method: 'POST',
      body: data,
    }),
    updateWarning: (id, data) => apiRequest(`/${role}/risk-warnings/${id}`, {
      method: 'PUT',
      body: data,
    }),
    resubmitWarning: (id) => apiRequest(`/${role}/risk-warnings/${id}/resubmit`, {
      method: 'POST',
    }),
    dispatchWarning: (id, data) => apiRequest(`/${role}/risk-warnings/${id}/dispatch`, {
      method: 'POST',
      body: data,
    }),
    processWarning: (id, data) => apiRequest(`/${role}/risk-warnings/${id}/process`, {
      method: 'POST',
      body: data,
    }),
    returnWarning: (id, data) => apiRequest(`/${role}/risk-warnings/${id}/return`, {
      method: 'POST',
      body: data,
    }),
    reviewWarning: (id, data) => apiRequest(`/${role}/risk-warnings/${id}/review`, {
      method: 'POST',
      body: data,
    }),
    addAuditNote: (id, data) => apiRequest(`/${role}/risk-warnings/${id}/audit-notes`, {
      method: 'POST',
      body: data,
    }),
    addException: (id, data) => apiRequest(`/${role}/risk-warnings/${id}/exceptions`, {
      method: 'POST',
      body: data,
    }),
    addAttachment: (id, data) => apiRequest(`/${role}/risk-warnings/${id}/attachments?file_name=${encodeURIComponent(data.file_name)}&file_type=${data.file_type}&file_size=${data.file_size || 0}`, {
      method: 'POST',
    }),
    getBatchLedgerStats: () => apiRequest(`/${role}/batch-ledger/statistics`),
    listBatches: (params = {}) => {
      const query = new URLSearchParams(params).toString()
      return apiRequest(`/${role}/batch-ledger/batches${query ? '?' + query : ''}`)
    },
    getBatch: (id) => apiRequest(`/${role}/batch-ledger/batches/${id}`),
    listBatchDetails: (params = {}) => {
      const query = new URLSearchParams(params).toString()
      return apiRequest(`/${role}/batch-ledger/details${query ? '?' + query : ''}`)
    },
    getBatchDetail: (id) => apiRequest(`/${role}/batch-ledger/details/${id}`),
    listVariances: (params = {}) => {
      const query = new URLSearchParams(params).toString()
      return apiRequest(`/${role}/batch-ledger/variances${query ? '?' + query : ''}`)
    },
    getVariance: (id) => apiRequest(`/${role}/batch-ledger/variances/${id}`),
    resolveVariance: (id, data) => apiRequest(`/${role}/batch-ledger/variances/${id}/resolve`, {
      method: 'POST',
      body: data,
    }),
    listDuplicates: (params = {}) => {
      const query = new URLSearchParams(params).toString()
      return apiRequest(`/${role}/batch-ledger/duplicates${query ? '?' + query : ''}`)
    },
    getDuplicate: (id) => apiRequest(`/${role}/batch-ledger/duplicates/${id}`),
    disposeDuplicate: (id, data) => apiRequest(`/${role}/batch-ledger/duplicates/${id}/dispose`, {
      method: 'POST',
      body: data,
    }),
  }
}

export function listRoles() {
  return apiRequest('/roles')
}
