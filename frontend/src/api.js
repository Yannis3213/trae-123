const BASE = '/api';

function buildQueryString(params) {
  if (!params) return '';
  const usp = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === '') continue;
    if (Array.isArray(value)) {
      usp.set(key, value.join(','));
    } else {
      usp.set(key, String(value));
    }
  }
  const str = usp.toString();
  return str ? `?${str}` : '';
}

async function request(path, options = {}) {
  const { method = 'GET', body, raw = false } = options;
  const headers = {};
  if (body && !raw) {
    headers['Content-Type'] = 'application/json';
  }
  const user = JSON.parse(localStorage.getItem('currentUser') || 'null');
  if (user && user.id) {
    headers['X-User-Id'] = String(user.id);
  }
  const config = { method, headers };
  if (body) {
    config.body = raw ? body : JSON.stringify(body);
  }
  const res = await fetch(`${BASE}${path}`, config);
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: res.statusText }));
    throw new Error(err.detail || err.message || '请求失败');
  }
  return res.json();
}

export const auth = {
  login: (username, password) =>
    request('/auth/login', { method: 'POST', body: { username, password } }),
  me: (userId) => request(`/auth/me?userId=${userId}`),
};

export const activities = {
  list: (params) => request(`/volunteer-activities${buildQueryString(params)}`),
  get: (id) => request(`/volunteer-activities/${id}`),
  create: (data) => request('/volunteer-activities', { method: 'POST', body: data }),
};

export const registrations = {
  list: (params) => request(`/registration-reviews${buildQueryString(params)}`),
  create: (data) => request('/registration-reviews', { method: 'POST', body: data }),
  review: (id, data) => request(`/registration-reviews/${id}/review`, { method: 'PUT', body: data }),
};

export const vouchers = {
  list: (params) => request(`/service-vouchers${buildQueryString(params)}`),
  get: (id) => request(`/service-vouchers/${id}`),
  create: (data) => request('/service-vouchers', { method: 'POST', body: data }),
  correct: (id, data) => request(`/service-vouchers/${id}/correct`, { method: 'PUT', body: data }),
  process: (id, data) => request(`/service-vouchers/${id}/process`, { method: 'PUT', body: data }),
  review: (id, data) => request(`/service-vouchers/${id}/review`, { method: 'PUT', body: data }),
  batchImport: (data) => request('/service-vouchers/batch-import', { method: 'POST', body: data }),
  getBatch: (batchId) => request(`/service-vouchers/batch/${batchId}`),
  retryBatch: (batchId, data) => request(`/service-vouchers/batch/${batchId}/retry`, { method: 'POST', body: data }),
  getAuditTrail: (id) => request(`/service-vouchers/${id}/audit-trail`),
};

export const auditTrail = {
  list: (params) => request(`/audit-trail${buildQueryString(params)}`),
};

export const attachments = {
  list: (voucherId) => request(`/service-vouchers/${voucherId}/attachments`),
  upload: (voucherId, file, userId) => {
    const fd = new FormData();
    fd.append('file', file);
    if (userId) fd.append('uploaded_by', String(userId));
    return request(`/service-vouchers/${voucherId}/attachments`, { method: 'POST', body: fd, raw: true });
  },
  download: (id) => `${BASE}/attachments/${id}/download`,
};

export const stats = {
  get: (params) => request(`/stats${buildQueryString(params)}`),
};
