const API_BASE = '/api';

function getHeaders() {
  const user = JSON.parse(localStorage.getItem('currentUser') || 'null');
  const headers = {
    'Content-Type': 'application/json',
  };
  if (user) {
    headers['X-User-ID'] = user.id;
    headers['X-User-Name'] = user.name;
    headers['X-User-Role'] = user.role;
  }
  return headers;
}

async function request(url, options = {}) {
  const config = {
    ...options,
    headers: {
      ...getHeaders(),
      ...options.headers,
    },
  };

  if (options.body && typeof options.body === 'object' && !(options.body instanceof FormData)) {
    config.body = JSON.stringify(options.body);
  }

  try {
    const response = await fetch(`${API_BASE}${url}`, config);
    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.message || data.error || '请求失败');
    }
    return data;
  } catch (error) {
    console.error('API Error:', error);
    throw error;
  }
}

export function login(username) {
  return request('/auth/login', {
    method: 'POST',
    body: { username },
  });
}

export function getCurrentUser() {
  return request('/auth/current-user', {
    method: 'GET',
  });
}

export function getStats() {
  return request('/stats', {
    method: 'GET',
  });
}

export function listMaintenanceOrders(params = {}) {
  const searchParams = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') {
      searchParams.append(key, value);
    }
  });
  return request(`/maintenance-orders?${searchParams.toString()}`, {
    method: 'GET',
  });
}

export function getMaintenanceOrder(id) {
  return request(`/maintenance-orders/${id}`, {
    method: 'GET',
  });
}

export function createMaintenanceOrder(data) {
  return request('/maintenance-orders', {
    method: 'POST',
    body: data,
  });
}

export function updateMaintenanceOrder(id, data) {
  return request(`/maintenance-orders/${id}`, {
    method: 'PUT',
    body: data,
  });
}

export function deleteMaintenanceOrder(id) {
  return request(`/maintenance-orders/${id}`, {
    method: 'DELETE',
  });
}

export function submitOrder(id, data) {
  return request(`/maintenance-orders/${id}/submit`, {
    method: 'POST',
    body: data,
  });
}

export function returnOrder(id, data) {
  return request(`/maintenance-orders/${id}/return`, {
    method: 'POST',
    body: data,
  });
}

export function getAuditLogs(id) {
  return request(`/maintenance-orders/${id}/audit-logs`, {
    method: 'GET',
  });
}

export function getProcessingRecords(id) {
  return request(`/maintenance-orders/${id}/processing-records`, {
    method: 'GET',
  });
}

export function listAttachments(id) {
  return request(`/maintenance-orders/${id}/attachments`, {
    method: 'GET',
  });
}

export function createAttachment(id, data) {
  return request(`/maintenance-orders/${id}/attachments`, {
    method: 'POST',
    body: data,
  });
}

export function deleteAttachment(orderId, attachmentId) {
  return request(`/maintenance-orders/${orderId}/attachments/${attachmentId}`, {
    method: 'DELETE',
  });
}

export function batchImportOrders(data) {
  return request('/maintenance-orders/batch-import', {
    method: 'POST',
    body: data,
  });
}

export function batchProcessOrders(data) {
  return request('/maintenance-orders/batch-process', {
    method: 'POST',
    body: data,
  });
}

export function listInstruments(params = {}) {
  const searchParams = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') {
      searchParams.append(key, value);
    }
  });
  return request(`/instruments?${searchParams.toString()}`, {
    method: 'GET',
  });
}

export function listUsers(params = {}) {
  const searchParams = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') {
      searchParams.append(key, value);
    }
  });
  return request(`/users?${searchParams.toString()}`, {
    method: 'GET',
  });
}

export function listBatchImports() {
  return request('/batch-imports', {
    method: 'GET',
  });
}

export function getBatchImportDetail(id) {
  return request(`/batch-imports/${id}`, {
    method: 'GET',
  });
}
