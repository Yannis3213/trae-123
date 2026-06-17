const API_BASE = 'http://localhost:8009/api';

function getToken() {
  return localStorage.getItem('pr_token') || '';
}

function setToken(token) {
  localStorage.setItem('pr_token', token);
}

function clearAuth() {
  localStorage.removeItem('pr_token');
  localStorage.removeItem('pr_user');
}

function getUser() {
  const u = localStorage.getItem('pr_user');
  return u ? JSON.parse(u) : null;
}

function setUser(user) {
  localStorage.setItem('pr_user', JSON.stringify(user));
}

async function request(path, { method = 'GET', body, headers = {} } = {}) {
  const options = {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...headers,
    },
  };

  const token = getToken();
  if (token) {
    options.headers.Authorization = `Bearer ${token}`;
  }

  if (body) {
    options.body = JSON.stringify(body);
  }

  try {
    const res = await fetch(`${API_BASE}${path}`, options);
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || `请求失败 (HTTP ${res.status})`);
    }
    return data;
  } catch (err) {
    if (err.message.includes('认证')) {
      clearAuth();
    }
    throw err;
  }
}

export const api = {
  getToken,
  setToken,
  clearAuth,
  getUser,
  setUser,

  login: (username, password) => request('/auth/login', { method: 'POST', body: { username, password } }),
  me: () => request('/auth/me'),

  listClues: (status) => request(`/clues${status ? `?status=${status}` : ''}`),
  getClue: (id) => request(`/clues/${id}`),
  createClue: (data) => request('/clues', { method: 'POST', body: data }),
  updateClueStatus: (id, status) => request(`/clues/${id}/status`, { method: 'PUT', body: { status } }),

  listJudgments: (status) => request(`/judgments${status ? `?status=${status}` : ''}`),
  getJudgment: (id) => request(`/judgments/${id}`),
  createJudgment: (data) => request('/judgments', { method: 'POST', body: data }),

  listForms: (params = {}) => {
    const qs = Object.entries(params).filter(([,v]) => v).map(([k,v]) => `${k}=${v}`).join('&');
    return request(`/forms${qs ? `?${qs}` : ''}`);
  },
  getForm: (id) => request(`/forms/${id}`),
  createForm: (data) => request('/forms', { method: 'POST', body: data }),
  processForm: (data) => request('/forms/process', { method: 'POST', body: data }),
  batchForms: (data) => request('/forms/batch', { method: 'POST', body: data }),
  getStats: () => request('/forms/stats'),
  getMonthEndQueue: (params = {}) => {
    const qs = Object.entries(params).filter(([,v]) => v).map(([k,v]) => `${k}=${v}`).join('&');
    return request(`/forms/month-end-queue${qs ? `?${qs}` : ''}`);
  },
  listAuditTrails: (formId) => request(`/forms/audit-trails${formId ? `?form_id=${formId}` : ''}`),
};
