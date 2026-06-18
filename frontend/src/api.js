const TOKEN_KEY = 'sv_token';
const USER_KEY = 'sv_user';

function getToken() {
  return localStorage.getItem(TOKEN_KEY) || '';
}

function setToken(token) {
  localStorage.setItem(TOKEN_KEY, token);
}

function getUser() {
  try { return JSON.parse(localStorage.getItem(USER_KEY) || 'null'); }
  catch { return null; }
}

function setUser(user) {
  localStorage.setItem(USER_KEY, JSON.stringify(user));
}

function clearAuth() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
}

async function request(url, options = {}) {
  const headers = Object.assign({ 'Content-Type': 'application/json' }, options.headers || {});
  const token = getToken();
  if (token) headers['Authorization'] = `Bearer ${token}`;
  const res = await fetch(url, Object.assign({ credentials: 'include' }, options, { headers }));
  if (res.status === 401) {
    clearAuth();
    if (window.location.hash !== '#/login') {
      window.location.hash = '#/login';
    }
    throw new Error('未登录或登录已过期');
  }
  let data = null;
  try { data = await res.json(); } catch (_) { data = null; }
  if (!res.ok) {
    const msg = (data && data.detail) || `请求失败 (${res.status})`;
    const err = new Error(msg);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

const api = {
  login: (body) => request('/api/auth/login', { method: 'POST', body: JSON.stringify(body) }),
  me: () => request('/api/auth/me'),
  roles: () => request('/api/auth/roles'),

  listRegistrars: () => request('/api/users/registrars'),
  listSupervisors: () => request('/api/users/supervisors'),
  listManagers: () => request('/api/users/managers'),

  exceptionTypes: () => request('/api/orders/exception_types'),
  statuses: () => request('/api/orders/statuses'),
  stats: () => request('/api/orders/stats'),
  list: (params = {}) => {
    const q = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => { if (v !== undefined && v !== null && v !== '') q.append(k, v); });
    const qs = q.toString();
    return request(`/api/orders/${qs ? '?' + qs : ''}`);
  },
  get: (id) => request(`/api/orders/${id}`),
  create: (body) => request('/api/orders/', { method: 'POST', body: JSON.stringify(body) }),
  update: (id, body) => request(`/api/orders/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  assign: (id, body) => request(`/api/orders/${id}/assign`, { method: 'POST', body: JSON.stringify(body) }),
  submitSupervisor: (id, body = {}) => request(`/api/orders/${id}/submit-supervisor`, { method: 'POST', body: JSON.stringify(body) }),
  submitManager: (id, body = {}) => request(`/api/orders/${id}/submit-manager`, { method: 'POST', body: JSON.stringify(body) }),
  rejectRegistrar: (id, body = {}) => request(`/api/orders/${id}/reject-registrar`, { method: 'POST', body: JSON.stringify(body) }),
  rejectSupervisor: (id, body = {}) => request(`/api/orders/${id}/reject-supervisor`, { method: 'POST', body: JSON.stringify(body) }),
  archive: (id, body = {}) => request(`/api/orders/${id}/archive`, { method: 'POST', body: JSON.stringify(body) }),
  audit: (id) => request(`/api/orders/${id}/audit`),
  batch: (body) => request('/api/orders/batch', { method: 'POST', body: JSON.stringify(body) }),
};

export { getToken, setToken, getUser, setUser, clearAuth, request, api };
