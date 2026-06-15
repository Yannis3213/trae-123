const API_BASE = 'http://localhost:8006/api';

export async function apiRequest(endpoint, options = {}) {
  const url = `${API_BASE}${endpoint}`;
  
  const defaultHeaders = {
    'Content-Type': 'application/json'
  };

  const response = await fetch(url, {
    ...options,
    headers: {
      ...defaultHeaders,
      ...options.headers
    },
    credentials: 'include'
  });

  const data = await response.json();
  
  if (!response.ok) {
    throw new Error(data.message || '请求失败');
  }

  return data;
}

export function login(username, password) {
  return apiRequest('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ username, password })
  });
}

export function getDefects(params = {}) {
  const query = new URLSearchParams(params).toString();
  return apiRequest(`/defects${query ? '?' + query : ''}`);
}

export function getDefectDetail(id) {
  return apiRequest(`/defects/${id}`);
}

export function createDefect(data) {
  return apiRequest('/defects', {
    method: 'POST',
    body: JSON.stringify(data)
  });
}

export function submitReview(id, operator, remark = '') {
  return apiRequest(`/defects/${id}/submit-review`, {
    method: 'POST',
    body: JSON.stringify({ operator, remark })
  });
}

export function processDefect(id, operator, result, remark = '') {
  return apiRequest(`/defects/${id}/process`, {
    method: 'POST',
    body: JSON.stringify({ operator, result, remark })
  });
}

export function archiveDefect(id, operator, result, remark = '') {
  return apiRequest(`/defects/${id}/archive`, {
    method: 'POST',
    body: JSON.stringify({ operator, result, remark })
  });
}

export function auditDefect(id, operator, result, remark = '') {
  return apiRequest(`/defects/${id}/audit`, {
    method: 'POST',
    body: JSON.stringify({ operator, result, remark })
  });
}

export function batchSubmit(ids, operator) {
  return apiRequest('/defects/batch-submit', {
    method: 'POST',
    body: JSON.stringify({ ids, operator })
  });
}

export function batchAudit(ids, operator, result, remark = '') {
  return apiRequest('/defects/batch-audit', {
    method: 'POST',
    body: JSON.stringify({ ids, operator, result, remark })
  });
}

export function batchProcess(ids, operator, result, remark = '') {
  return apiRequest('/defects/batch-process', {
    method: 'POST',
    body: JSON.stringify({ ids, operator, result, remark })
  });
}

export function batchArchive(ids, operator, result, remark = '') {
  return apiRequest('/defects/batch-archive', {
    method: 'POST',
    body: JSON.stringify({ ids, operator, result, remark })
  });
}

export function getStatistics(role) {
  const query = role ? `?role=${role}` : '';
  return apiRequest(`/statistics${query}`);
}

export function getMonthEndQueue(role) {
  const query = role ? `?role=${role}` : '';
  return apiRequest(`/queue/month-end${query}`);
}

function isBrowser() {
  return typeof window !== 'undefined' && typeof localStorage !== 'undefined';
}

export function getCurrentUser() {
  if (!isBrowser()) return null;
  const userStr = localStorage.getItem('defect_user');
  if (userStr) {
    try {
      return JSON.parse(userStr);
    } catch (e) {
      return null;
    }
  }
  return null;
}

export function setCurrentUser(user) {
  if (!isBrowser()) return;
  localStorage.setItem('defect_user', JSON.stringify(user));
}

export function clearCurrentUser() {
  if (!isBrowser()) return;
  localStorage.removeItem('defect_user');
}

export const statusLabels = {
  pending_correction: '待补正',
  reviewing: '复核中',
  completed: '办结'
};

export const severityLabels = {
  high: '高',
  medium: '中',
  low: '低'
};

export const warningLabels = {
  high: '红色预警',
  normal: '黄色预警',
  low: '绿色预警'
};

export const roleLabels = {
  registrar: '缺陷处理登记员',
  auditor: '缺陷处理审核主管',
  reviewer: '软件外包项目组复核负责人'
};
