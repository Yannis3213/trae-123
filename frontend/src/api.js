const BASE = '/api';

async function request(path, options = {}) {
  const res = await fetch(BASE + path, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
  const json = await res.json();
  if (json.code !== 200) {
    throw new Error(json.message || '请求失败');
  }
  return json.data;
}

export const api = {
  login: (username, password) =>
    request('/auth/login', { method: 'POST', body: { username, password } }),
  getUsers: () => request('/auth/users'),

  listCertificates: (params = {}) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') qs.set(k, v);
    });
    return request('/certificates' + (qs.toString() ? `?${qs.toString()}` : ''));
  },
  getCertificate: (id) => request(`/certificates/${id}`),
  getTransitions: (id, role) =>
    request(`/certificates/${id}/transitions?role=${encodeURIComponent(role)}`),
  getBatchTransitions: (ids, role) =>
    request(`/certificates/batch-transitions?ids=${encodeURIComponent(ids.join(','))}&role=${encodeURIComponent(role)}`),
  createCertificate: (data) =>
    request('/certificates', { method: 'POST', body: data }),
  processCertificate: (id, data) =>
    request(`/certificates/${id}/process`, { method: 'POST', body: data }),
  batchProcess: (ids, dto) =>
    request('/certificates/batch-process', { method: 'POST', body: { ids, dto } }),
  getAuditTrails: (id) => request(`/certificates/${id}/audit-trails`),
  getMonthEndQueue: () => request('/certificates/month-end-queue'),
  refreshWarnings: () => request('/certificates/refresh-warnings'),
  updateWarning: (id, warningLevel) =>
    request(`/certificates/${id}/warning`, { method: 'PUT', body: { warningLevel } }),
};
