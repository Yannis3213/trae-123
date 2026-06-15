const BASE_URL = 'http://localhost:8010/api';

function getToken() {
  return localStorage.getItem('token');
}

async function request(path, options = {}) {
  const token = getToken();
  const headers = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...options.headers,
  };

  const res = await fetch(`${BASE_URL}${path}`, {
    ...options,
    headers,
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(err.error || err.message || err.detail || '请求失败');
  }

  return res.json();
}

export async function login(username, password) {
  return request('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ username, password }),
  });
}

export async function getMe() {
  return request('/auth/me');
}

export async function getApplications(params = {}) {
  const query = new URLSearchParams(params).toString();
  const path = query ? `/applications?${query}` : '/applications';
  return request(path);
}

export async function getApplication(id) {
  return request(`/applications/${id}`);
}

export async function createApplication(data) {
  return request('/applications', {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

export async function updateStatus(id, data) {
  return request(`/applications/${id}/status`, {
    method: 'PUT',
    body: JSON.stringify(data),
  });
}

export async function batchUpdate(data) {
  return request('/applications/batch', {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

export async function getEvidence(appId, evidenceType) {
  return request(`/applications/${appId}/evidence/${evidenceType}`);
}

export async function updateEvidence(appId, evidenceType, data, version) {
  const payload = { ...data };
  if (version !== undefined) payload.version = version;
  return request(`/applications/${appId}/evidence/${evidenceType}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export async function getStats() {
  return request('/stats');
}

export async function getAlerts() {
  return request('/alerts');
}

export async function uploadAttachment(appId, data) {
  return request(`/applications/${appId}/attachments`, {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

export async function getAttachments(appId) {
  return request(`/applications/${appId}/attachments`);
}

const ACCOUNT_MAP = {
  manager: { username: 'manager01', password: '123456' },
  supervisor: { username: 'supervisor01', password: '123456' },
  president: { username: 'president01', password: '123456' },
};

export async function loginByRole(role) {
  const account = ACCOUNT_MAP[role];
  if (!account) throw new Error('无效的角色');
  return login(account.username, account.password);
}
