const isBrowser = typeof window !== 'undefined' && typeof localStorage !== 'undefined';
const BASE = 'http://localhost:8008/api';

function getToken() {
  return isBrowser ? localStorage.getItem('token') : null;
}

async function request(path: string, options: RequestInit & { headers?: Record<string, string> } = {}): Promise<any> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json', ...(options.headers || {}) };
  const token = getToken();
  if (token) headers['Authorization'] = `Bearer ${token}`;
  const res = await fetch(`${BASE}${path}`, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}

export const api = {
  login: (body: any) => request('/auth/login', { method: 'POST', body: JSON.stringify(body) }),
  health: () => request('/health'),
  getUsers: () => request('/users'),
  getHandlers: () => request('/users/handlers'),
  getPlanOrders: (params: Record<string, any> = {}) => {
    const q = new URLSearchParams(Object.entries(params).filter(([k, v]) => v !== undefined && v !== '')).toString();
    return request(`/plan-orders${q ? '?' + q : ''}`);
  },
  getPlanOrder: (id: string | number) => request(`/plan-orders/${id}`),
  createPlanOrder: (body: any) => request('/plan-orders', { method: 'POST', body: JSON.stringify(body) }),
  updateStatus: (id: string | number, body: any) => request(`/plan-orders/${id}/status`, { method: 'PUT', body: JSON.stringify(body) }),
  returnOrder: (id: string | number, body: any) => request(`/plan-orders/${id}/return`, { method: 'PUT', body: JSON.stringify(body) }),
  batchProcess: (body: any) => request('/plan-orders/batch', { method: 'POST', body: JSON.stringify(body) }),
  getBatchResults: () => request('/batch-results'),
  getAuditTrails: (orderId?: string | number) => request(`/audit-trails${orderId ? '?order_id=' + orderId : ''}`),
  getMonthlyQueue: (params: Record<string, any> = {}) => {
    const q = new URLSearchParams(Object.entries(params).filter(([k, v]) => v !== undefined && v !== '')).toString();
    return request(`/monthly-queue${q ? '?' + q : ''}`);
  },
  getDashboard: () => request('/stats/dashboard')
};
