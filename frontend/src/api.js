const API_BASE = '/api';

function getToken() {
  return localStorage.getItem('token') || '';
}

function setToken(token) {
  localStorage.setItem('token', token);
}

function clearToken() {
  localStorage.removeItem('token');
  localStorage.removeItem('user');
}

function getUser() {
  const u = localStorage.getItem('user');
  return u ? JSON.parse(u) : null;
}

function setUser(user) {
  localStorage.setItem('user', JSON.stringify(user));
}

async function request(url, options = {}) {
  const headers = {
    'Content-Type': 'application/json',
    ...options.headers
  };
  const token = getToken();
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const response = await fetch(`${API_BASE}${url}`, {
    ...options,
    headers
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    if (response.status === 401) {
      clearToken();
      window.dispatchEvent(new CustomEvent('auth-required'));
    }
    const error = new Error(data.error || `请求失败 (${response.status})`);
    error.status = response.status;
    error.errorType = data.error_type;
    throw error;
  }

  return data;
}

export const api = {
  login: (username, password) => request('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ username, password })
  }),

  getMe: () => request('/auth/me'),

  getSettlements: (params = {}) => {
    const q = new URLSearchParams(params).toString();
    return request(`/settlements?${q}`);
  },

  getSettlement: (id) => request(`/settlements/${id}`),

  createSettlement: (data) => request('/settlements', {
    method: 'POST',
    body: JSON.stringify(data)
  }),

  auditSettlement: (id, data) => request(`/settlements/${id}/audit`, {
    method: 'POST',
    body: JSON.stringify(data)
  }),

  rejectSettlement: (id, data) => request(`/settlements/${id}/reject`, {
    method: 'POST',
    body: JSON.stringify(data)
  }),

  syncSettlement: (id, data) => request(`/settlements/${id}/sync`, {
    method: 'POST',
    body: JSON.stringify(data)
  }),

  correctSettlement: (id, data) => request(`/settlements/${id}/correct`, {
    method: 'POST',
    body: JSON.stringify(data)
  }),

  getReconciliations: (params = {}) => {
    const q = new URLSearchParams(params).toString();
    return request(`/reconciliations?${q}`);
  },

  getReconciliation: (id) => request(`/reconciliations/${id}`),

  confirmReconciliation: (id, data) => request(`/reconciliations/${id}/confirm`, {
    method: 'POST',
    body: JSON.stringify(data)
  }),

  syncReconciliation: (id, data) => request(`/reconciliations/${id}/sync`, {
    method: 'POST',
    body: JSON.stringify(data)
  }),

  getPayments: (params = {}) => {
    const q = new URLSearchParams(params).toString();
    return request(`/payments?${q}`);
  },

  getPayment: (id) => request(`/payments/${id}`),

  auditPayment: (id, data) => request(`/payments/${id}/audit`, {
    method: 'POST',
    body: JSON.stringify(data)
  }),

  archivePayment: (id, data) => request(`/payments/${id}/archive`, {
    method: 'POST',
    body: JSON.stringify(data)
  }),

  importSettlements: (data, filename) => request('/import/settlements', {
    method: 'POST',
    body: JSON.stringify({ data, filename })
  }),

  getImportRecords: (params = {}) => {
    const q = new URLSearchParams(params).toString();
    return request(`/import/records?${q}`);
  },

  getImportErrors: (recordId) => request(`/import/records/${recordId}/errors`),

  retryImportError: (errorId, data = {}) => request(`/import/retry/${errorId}`, {
    method: 'POST',
    body: JSON.stringify(data)
  })
};

export { getToken, setToken, clearToken, getUser, setUser };
