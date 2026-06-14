const API_BASE = '/api';

const getCurrentUser = () => {
  const stored = localStorage.getItem('currentUser');
  return stored ? JSON.parse(stored) : {
    role: 'personnel',
    userId: 'user_001',
    userName: '人事专员-李明',
  };
};

const setCurrentUser = (user) => {
  localStorage.setItem('currentUser', JSON.stringify(user));
};

const getHeaders = () => {
  const user = getCurrentUser();
  return {
    'Content-Type': 'application/json',
    'X-Role': user.role,
    'X-User-Id': user.userId,
    'X-User-Name': encodeURIComponent(user.userName),
  };
};

const request = async (url, options = {}) => {
  const headers = { ...getHeaders(), ...options.headers };
  if (options.version) {
    headers['X-Version'] = options.version;
  }

  try {
    const response = await fetch(`${API_BASE}${url}`, {
      ...options,
      headers,
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.message || `HTTP ${response.status}`);
    }

    if (data.code !== 0) {
      throw new Error(data.message || '请求失败');
    }

    return data.data;
  } catch (error) {
    console.error(`[API Error] ${url}:`, error);
    throw error;
  }
};

export const api = {
  getCurrentUser,
  setCurrentUser,

  health: () => request('/health'),

  listTransfers: (params = {}) => {
    const query = new URLSearchParams(params).toString();
    return request(`/transfers${query ? `?${query}` : ''}`);
  },

  getTransfer: (id) => request(`/transfers/${id}`),

  createTransfer: (data) => request('/transfers', {
    method: 'POST',
    body: JSON.stringify(data),
  }),

  updateTransfer: (id, data, version) => request(`/transfers/${id}`, {
    method: 'PUT',
    body: JSON.stringify(data),
    version,
  }),

  processTransfer: (id, data, version) => request(`/transfers/${id}/process`, {
    method: 'POST',
    body: JSON.stringify(data),
    version,
  }),

  returnTransfer: (id, data, version) => request(`/transfers/${id}/return`, {
    method: 'POST',
    body: JSON.stringify(data),
    version,
  }),

  getTransferAudit: (id) => request(`/transfers/${id}/audit`),

  addAuditNote: (id, data) => request(`/transfers/${id}/audit-note`, {
    method: 'POST',
    body: JSON.stringify(data),
  }),

  addAttachment: (id, data) => request(`/transfers/${id}/attachments`, {
    method: 'POST',
    body: JSON.stringify(data),
  }),

  getStatistics: () => request('/statistics'),

  batchImport: (data) => request('/batch/import', {
    method: 'POST',
    body: JSON.stringify(data),
  }),

  listBatches: () => request('/batch/list'),

  batchProcess: (data) => request('/batch/process', {
    method: 'POST',
    body: JSON.stringify(data),
  }),

  getBatchResults: (batchId) => request(`/batch/results/${batchId}`),

  batchRetry: (data) => request('/batch/retry', {
    method: 'POST',
    body: JSON.stringify(data),
  }),

  getBatchAudit: (batchId) => request(`/batch/audit/${batchId}`),

  checkLedger: (data) => request('/ledger/check', {
    method: 'POST',
    body: JSON.stringify(data),
  }),
};

export const ROLES = {
  personnel: { key: 'personnel', name: '人事专员', color: '#1890ff' },
  compensation: { key: 'compensation', name: '薪酬主管', color: '#722ed1' },
  hrbp: { key: 'hrbp', name: 'HRBP负责人', color: '#13c2c2' },
};

export const STATUS_MAP = {
  pending: { key: 'pending', name: '待审核', color: '#1890ff' },
  approved: { key: 'approved', name: '审核通过', color: '#faad14' },
  synced: { key: 'synced', name: '已同步', color: '#52c41a' },
  returned: { key: 'returned', name: '已退回', color: '#f5222d' },
};

export const TRANSFER_TYPES = {
  promotion: '晋升',
  transfer: '调岗',
  salary: '调薪',
  demotion: '降职',
};

export const PRIORITY_MAP = {
  high: { key: 'high', name: '高', color: '#f5222d' },
  normal: { key: 'normal', name: '中', color: '#faad14' },
  low: { key: 'low', name: '低', color: '#52c41a' },
};

export const formatDate = (dateStr) => {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  return d.toLocaleDateString('zh-CN');
};

export const formatDateTime = (dateStr) => {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  return d.toLocaleString('zh-CN');
};

export const getHandlerName = (handlerKey) => {
  if (!handlerKey) return '-';
  return ROLES[handlerKey]?.name || handlerKey;
};

export const getStatusBadge = (status) => {
  const s = STATUS_MAP[status] || { name: status, color: '#8c8c8c' };
  return `<span style="display:inline-block;padding:2px 8px;border-radius:10px;background:${s.color}20;color:${s.color};font-size:12px;">${s.name}</span>`;
};
