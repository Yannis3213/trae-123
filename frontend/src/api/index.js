const BASE_URL = 'http://localhost:8006';

function getToken() {
  return localStorage.getItem('token') || '';
}

async function request(path, options = {}) {
  const token = getToken();
  const headers = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...options.headers,
  };

  const res = await fetch(`${BASE_URL}${path}`, { ...options, headers });

  if (!res.ok) {
    const err = await res.json().catch(() => ({ message: res.statusText }));
    throw new Error(err.message || err.detail || '请求失败');
  }

  const contentType = res.headers.get('content-type');
  if (contentType && contentType.includes('application/json')) {
    const json = await res.json();
    if (json.code === 0 && json.data !== undefined) {
      return json.data;
    }
    return json;
  }
  return res;
}

export async function login(username, password) {
  return request('/api/login', {
    method: 'POST',
    body: JSON.stringify({ username, password }),
  });
}

export async function getMe() {
  return request('/api/me');
}

export async function getOrders(filters = {}) {
  const params = new URLSearchParams();
  Object.entries(filters).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') params.set(k, v);
  });
  const qs = params.toString();
  return request(`/api/orders${qs ? `?${qs}` : ''}`);
}

export async function getOrderDetail(id) {
  return request(`/api/orders/${id}`);
}

export async function createOrder(data) {
  return request('/api/orders', {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

export async function updateOrder(id, data) {
  return request(`/api/orders/${id}`, {
    method: 'PUT',
    body: JSON.stringify(data),
  });
}

export async function reviewOrder(id, action, reason, version) {
  return request(`/api/orders/${id}/review`, {
    method: 'POST',
    body: JSON.stringify({ action, correction_reason: action === 'return' ? reason : '', version }),
  });
}

export async function confirmOrder(id) {
  return request(`/api/orders/${id}/confirm`, {
    method: 'POST',
    body: JSON.stringify({}),
  });
}

export async function correctOrder(id, data) {
  return request(`/api/orders/${id}/correct`, {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

export async function dispatchOrder(id, dispatchNote, version) {
  return request(`/api/orders/${id}/dispatch`, {
    method: 'POST',
    body: JSON.stringify({ dispatch_note: dispatchNote, version }),
  });
}

export async function callbackOrder(id, callbackResult, version) {
  return request(`/api/orders/${id}/callback`, {
    method: 'POST',
    body: JSON.stringify({ callback_result: callbackResult, version }),
  });
}

export async function getStats() {
  return request('/api/stats');
}

export async function getNotifications() {
  return request('/api/notifications');
}

export async function markNotificationRead(id) {
  return request(`/api/notifications/${id}/read`, {
    method: 'PUT',
  });
}

export async function exportOrders(filters = {}) {
  const params = new URLSearchParams();
  Object.entries(filters).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') params.set(k, v);
  });
  const qs = params.toString();
  const token = getToken();
  const res = await fetch(`${BASE_URL}/api/export${qs ? `?${qs}` : ''}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error('导出失败');
  const blob = await res.blob();
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `报修单_${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.URL.revokeObjectURL(url);
}
