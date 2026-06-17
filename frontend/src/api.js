const API_BASE = '/api';

export function currentUser() {
  try {
    const u = localStorage.getItem('inspection_user');
    return u ? JSON.parse(u) : null;
  } catch { return null; }
}

export function saveUser(user) {
  localStorage.setItem('inspection_user', JSON.stringify(user));
}

export function clearUser() {
  localStorage.removeItem('inspection_user');
}

function authHeaders() {
  const u = currentUser();
  return {
    'Content-Type': 'application/json',
    'X-Username': u?.username || '',
    'X-Role': u?.role || '',
    'X-Name': encodeURIComponent(u?.name || '')
  };
}

async function request(method, path, body) {
  const opts = { method, headers: authHeaders() };
  if (body !== undefined) opts.body = JSON.stringify(body);
  const res = await fetch(API_BASE + path, opts);
  const data = await res.json();
  if (!res.ok || data.code !== 0) {
    throw new Error(data.message || `请求失败 (HTTP ${res.status})`);
  }
  return data;
}

export const api = {
  // auth
  login: (username, password) => request('POST', '/auth/login', { username, password }),
  getUsers: () => request('GET', '/auth/users'),
  getHandlers: (role) => request('GET', `/auth/role/${role}/handlers`),

  // orders
  listOrders: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return request('GET', `/orders${qs ? '?' + qs : ''}`);
  },
  queueStats: () => request('GET', '/orders/queue/stats'),
  getOrder: (id) => request('GET', `/orders/${id}`),
  createOrder: (body) => request('POST', '/orders', body),
  updateOrder: (id, body) => request('PUT', `/orders/${id}`, body),
  updateStatus: (id, body) => request('PUT', `/orders/${id}/status`, body),

  // batch
  batchImport: (body) => request('POST', '/batch/import', body),
  listBatches: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return request('GET', `/batch${qs ? '?' + qs : ''}`);
  },
  getBatch: (id) => request('GET', `/batch/${id}`),
  getBatchFailures: (id) => request('GET', `/batch/${id}/failures`),

  // audit
  getOrderAudit: (orderId) => request('GET', `/audit/order/${orderId}`),
  getBatchAudit: (batchId) => request('GET', `/audit/batch/${batchId}`),
  getAllAudit: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return request('GET', `/audit/all${qs ? '?' + qs : ''}`);
  }
};

export const ROLE_NAME = {
  customer_service: '客服管家',
  maintenance_supervisor: '维修主管',
  project_manager: '项目经理'
};

export const STATUS_LIST = ['待签收', '异常回传', '签收完成'];
export const CATEGORY_LIST = ['公共巡检', '隐患整改', '复查关闭'];
