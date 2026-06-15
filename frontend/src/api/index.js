const BASE_URL = '';

async function request(method, path, body) {
  const options = {
    method,
    headers: { 'Content-Type': 'application/json' },
  };
  if (body) {
    options.body = JSON.stringify(body);
  }
  const res = await fetch(`${BASE_URL}${path}`, options);
  if (res.status === 409) {
    const data = await res.json();
    const err = new Error(data.error || '状态冲突，数据已被其他人员修改');
    err.status = 409;
    throw err;
  }
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || `请求失败: ${res.status}`);
  }
  return res.json();
}

export function getApplications(params) {
  const query = new URLSearchParams(params).toString();
  return request('GET', `/api/applications${query ? '?' + query : ''}`);
}

export function getApplication(id) {
  return request('GET', `/api/applications/${id}`);
}

export function createApplication(data) {
  return request('POST', '/api/applications', data);
}

export function updateApplication(id, data) {
  return request('PUT', `/api/applications/${id}`, data);
}

export function processApplication(id, data) {
  return request('POST', `/api/applications/${id}/process`, data);
}

export function batchProcess(data) {
  return request('POST', '/api/applications/batch-process', data);
}

export function getWarningQueue(role) {
  return request('GET', `/api/applications/warning-queue?role=${role}`);
}

export function getStats(role) {
  return request('GET', `/api/stats?role=${role}`);
}

export function addAttachment(data) {
  return request('POST', '/api/attachments', data);
}

export function deleteAttachment(id) {
  return request('DELETE', `/api/attachments/${id}`);
}

export function addAuditNote(data) {
  return request('POST', '/api/audit-notes', data);
}

export function addExceptionReason(data) {
  return request('POST', '/api/exception-reasons', data);
}

export function getRoles() {
  return request('GET', '/api/roles');
}
