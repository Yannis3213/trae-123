const BASE_URL = '/api';

function getToken() {
  return localStorage.getItem('token') || '';
}

async function request(url, options = {}) {
  const token = getToken();
  const headers = {
    ...(options.headers || {})
  };
  if (options.body) {
    headers['Content-Type'] = 'application/json';
  }
  if (token) {
    headers['X-Token'] = token;
  }

  const res = await fetch(BASE_URL + url, {
    ...options,
    headers,
    body: options.body ? JSON.stringify(options.body) : undefined
  });

  let data;
  try {
    data = await res.json();
  } catch (e) {
    data = { code: -1, message: '服务器响应异常', data: null };
  }

  if (res.status === 401) {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    if (location.hash !== '#/login') {
      location.hash = '#/login';
    }
  }

  return data;
}

export const api = {
  login: (username, password) => request('/auth/login', { method: 'POST', body: { username, password } }),
  getMe: () => request('/auth/me'),
  getUsers: () => request('/auth/users'),

  getDeclarations: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return request('/declarations' + (qs ? '?' + qs : ''));
  },
  getDeclaration: (id) => request(`/declarations/${id}`),
  createDeclaration: (data) => request('/declarations', { method: 'POST', body: data }),
  updateMaterials: (id, data) => request(`/declarations/${id}/materials`, { method: 'PUT', body: data }),
  approveDeclaration: (id, data = {}) => request(`/declarations/${id}/approve`, { method: 'POST', body: data }),
  rejectDeclaration: (id, reason, data = {}) => request(`/declarations/${id}/reject`, { method: 'POST', body: { reason, ...data } }),
  releaseDeclaration: (id, data = {}) => request(`/declarations/${id}/release`, { method: 'POST', body: data }),
  batchProcess: (items, action) => {
    const body = Array.isArray(items[0]) || typeof items[0] === 'number'
      ? { ids: items, action }
      : { items, action };
    return request('/declarations/batch', { method: 'POST', body });
  },

  getAttachments: (id) => request(`/declarations/${id}/attachments`),
  addAttachment: (id, data) => request(`/declarations/${id}/attachments`, { method: 'POST', body: data }),

  getLogs: (id) => request(`/declarations/${id}/logs`),
  getAnomalyCauses: (id) => request(`/declarations/${id}/anomaly-causes`),

  getStats: () => request('/stats/summary')
};

export function getCurrentUser() {
  try {
    const u = localStorage.getItem('user');
    return u ? JSON.parse(u) : null;
  } catch (e) {
    return null;
  }
}

export function setAuth(token, user) {
  localStorage.setItem('token', token);
  localStorage.setItem('user', JSON.stringify(user));
}

export function clearAuth() {
  localStorage.removeItem('token');
  localStorage.removeItem('user');
}

export function formatDate(dateStr) {
  if (!dateStr) return '-';
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return dateStr;
  const pad = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function formatShortDate(dateStr) {
  if (!dateStr) return '-';
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return dateStr;
  const pad = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function statusClass(status) {
  const map = {
    '待审核': 'status-pending',
    '审核通过': 'status-approved',
    '已同步': 'status-synced'
  };
  return map[status] || '';
}

export function subStatusClass(sub) {
  const map = {
    '正常': 'sub-normal',
    '缺材料': 'sub-missing',
    '逾期': 'sub-overdue',
    '退回补正': 'sub-rejected',
    '状态冲突': 'sub-conflict'
  };
  return map[sub] || '';
}
