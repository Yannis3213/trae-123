const API_BASE = '/api';

function getToken() {
  return localStorage.getItem('token');
}

async function request(path, options = {}) {
  const token = getToken();
  const headers = {
    'Content-Type': 'application/json',
    ...options.headers,
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  if (response.status === 401) {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    window.location.href = '/login';
    throw new Error('未授权');
  }

  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || '请求失败');
  }
  return data;
}

export const api = {
  login: (username, password) => request('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ username, password }),
  }),

  getCurrentUser: () => request('/auth/me'),

  getOrders: (params = {}) => {
    const query = new URLSearchParams(params).toString();
    return request(`/orders?${query}`);
  },

  getOrderDetail: (id) => request(`/orders/${id}`),

  createOrder: (data) => request('/orders', {
    method: 'POST',
    body: JSON.stringify(data),
  }),

  updateOrder: (id, data) => request(`/orders/${id}`, {
    method: 'PUT',
    body: JSON.stringify(data),
  }),

  processOrder: (id, action, remark) => request(`/orders/${id}/process`, {
    method: 'POST',
    body: JSON.stringify({ action, remark }),
  }),

  importOrders: (records) => request('/import', {
    method: 'POST',
    body: JSON.stringify(records),
  }),

  getImportBatches: (params = {}) => {
    const query = new URLSearchParams(params).toString();
    return request(`/import/batches?${query}`);
  },

  getBatchRecords: (batchId) => request(`/import/records/${batchId}`),

  retryImport: (recordId, overwrite = false) => request(`/import/retry/${recordId}`, {
    method: 'POST',
    body: JSON.stringify({ overwrite }),
  }),

  getNotifications: (status) => {
    const query = status ? `?status=${status}` : '';
    return request(`/notifications${query}`);
  },

  markNotificationRead: (id) => request(`/notifications/${id}/read`, {
    method: 'PUT',
  }),

  markAllNotificationsRead: () => request('/notifications/read-all', {
    method: 'PUT',
  }),

  getUnreadCount: () => request('/notifications/unread-count'),

  getStatistics: () => request('/statistics'),
};

export const statusMap = {
  pending_assignment: { label: '待分派', color: '#faad14' },
  transferred: { label: '已转办', color: '#1890ff' },
  visited: { label: '已回访', color: '#52c41a' },
  archived: { label: '已归档', color: '#8c8c8c' },
};

export const roleMap = {
  registrar: '理疗服务登记员',
  supervisor: '理疗服务审核主管',
  reviewer: '中医馆复核负责人',
  pharmacy: '药房管理员',
};

export const actionMap = {
  create: '创建',
  update: '更新',
  transfer: '转办',
  visit: '回访',
  archive: '归档',
  reject: '驳回',
  import: '导入创建',
  overwrite: '导入覆盖',
  'import_retry': '重试导入',
};
