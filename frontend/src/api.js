const BASE = '/api';

async function request(path, opts = {}) {
  const headers = { 'Content-Type': 'application/json', ...(opts.headers || {}) };
  const user = localStorage.getItem('mo_user');
  if (user) {
    try {
      const u = JSON.parse(user);
      headers['X-Username'] = u.username;
    } catch (_) {}
  }
  const res = await fetch(BASE + path, { ...opts, headers });
  const ct = res.headers.get('content-type') || '';
  const data = ct.includes('application/json') ? await res.json() : await res.text();
  if (!res.ok) {
    const msg = typeof data === 'object' ? data.detail || `请求失败 (${res.status})` : `请求失败 (${res.status})`;
    throw new Error(msg);
  }
  return data;
}

export const api = {
  login: (username, password) => request('/login', { method: 'POST', body: JSON.stringify({ username, password }) }),
  me: () => request('/me'),
  roleConfig: () => request('/role-config'),
  listOrders: (params = {}) => {
    const q = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => { if (v !== undefined && v !== null && v !== '') q.append(k, v); });
    return request('/orders' + (q.toString() ? '?' + q.toString() : ''));
  },
  getOrder: (id) => request('/orders/' + id),
  createOrder: (body) => request('/orders', { method: 'POST', body: JSON.stringify(body) }),
  updateOrder: (id, body) => request('/orders/' + id, { method: 'PUT', body: JSON.stringify(body) }),
  actionOrder: (id, action, body = {}) => request(`/orders/${id}/action/${action}`, { method: 'POST', body: JSON.stringify(body) }),
  batchAction: (body) => request('/orders/batch-action', { method: 'POST', body: JSON.stringify(body) }),
  listAuditTrails: (params = {}) => {
    const q = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => { if (v !== undefined && v !== null && v !== '') q.append(k, v); });
    return request('/audit-trails' + (q.toString() ? '?' + q.toString() : ''));
  },
  importOrders: (rows, mode = 'skip_conflict') =>
    request('/import?mode=' + mode, { method: 'POST', body: JSON.stringify({ rows }) }),
  listImportBatches: () => request('/import/batches'),
  listImportRecords: (batchId) => {
    const q = batchId ? '?batch_id=' + batchId : '';
    return request('/import/records' + q);
  },
  retryImport: (record_ids, mode = 'skip_conflict') =>
    request('/import/retry', { method: 'POST', body: JSON.stringify({ record_ids, mode }) }),
};

export function getUser() {
  try { return JSON.parse(localStorage.getItem('mo_user') || 'null'); } catch { return null; }
}
export function setUser(u) { localStorage.setItem('mo_user', JSON.stringify(u)); }
export function clearUser() { localStorage.removeItem('mo_user'); }
