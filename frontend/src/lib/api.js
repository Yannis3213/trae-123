const BASE = '/api';

function getToken() {
  return localStorage.getItem('token');
}

async function request(path, options = {}) {
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
  const token = getToken();
  if (token) headers['Authorization'] = `Bearer ${token}`;
  const res = await fetch(`${BASE}${path}`, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}

export const api = {
  login: (body) => request('/auth/login', { method: 'POST', body: JSON.stringify(body) }),
  health: () => request('/health'),
  getUsers: () => request('/users'),
  getHandlers: () => request('/users/handlers'),
  getPlanOrders: (params = {}) => {
    const q = new URLSearchParams(Object.entries(params).filter(([k,v]) => v !== undefined && v !== '')).toString();
    return request(`/plan-orders${q ? '?' + q : ''}`);
  },
  getPlanOrder: (id) => request(`/plan-orders/${id}`),
  createPlanOrder: (body) => request('/plan-orders', { method: 'POST', body: JSON.stringify(body) }),
  updateStatus: (id, body) => request(`/plan-orders/${id}/status`, { method: 'PUT', body: JSON.stringify(body) }),
  returnOrder: (id, body) => request(`/plan-orders/${id}/return`, { method: 'PUT', body: JSON.stringify(body) }),
  batchProcess: (body) => request('/plan-orders/batch', { method: 'POST', body: JSON.stringify(body) }),
  getBatchResults: () => request('/batch-results'),
  getAuditTrails: (orderId) => request(`/audit-trails${orderId ? '?order_id=' + orderId : ''}`),
  getMonthlyQueue: (params = {}) => {
    const q = new URLSearchParams(Object.entries(params).filter(([k,v]) => v !== undefined && v !== '')).toString();
    return request(`/monthly-queue${q ? '?' + q : ''}`);
  },
  getDashboard: () => request('/stats/dashboard')
};
