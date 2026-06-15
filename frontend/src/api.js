const BASE = '/api';

async function request(path, options = {}) {
  const url = `${BASE}${path}`;
  const headers = { 'Content-Type': 'application/json', ...options.headers };
  const config = { ...options, headers };
  if (config.body && typeof config.body === 'object') {
    config.body = JSON.stringify(config.body);
  }
  const res = await fetch(url, config);
  const data = await res.json();
  return data;
}

export const api = {
  login: (username, password) => request('/auth/login', { method: 'POST', body: { username, password } }),
  getUsers: () => request('/users'),
  listRequisitions: (params = {}) => {
    const qs = new URLSearchParams();
    if (params.status) qs.set('status', params.status);
    if (params.stage) qs.set('stage', params.stage);
    if (params.responsible_person) qs.set('responsible_person', params.responsible_person);
    if (params.priority) qs.set('priority', params.priority);
    if (params.deadline_from) qs.set('deadline_from', params.deadline_from);
    if (params.deadline_to) qs.set('deadline_to', params.deadline_to);
    if (params.store_name) qs.set('store_name', params.store_name);
    if (params.keyword) qs.set('keyword', params.keyword);
    const query = qs.toString();
    return request(`/requisitions${query ? '?' + query : ''}`);
  },
  getRequisition: (id) => request(`/requisitions/${id}`),
  createRequisition: (data) => request('/requisitions', { method: 'POST', body: data }),
  updateRequisition: (id, data) => request(`/requisitions/${id}`, { method: 'PUT', body: data }),
  changeStatus: (id, data) => request(`/requisitions/${id}/action`, { method: 'POST', body: data }),
  batchAction: (data) => request('/requisitions/batch', { method: 'POST', body: data }),
  getOperationLogs: (id) => request(`/requisitions/${id}/logs`),
  getStats: () => request('/requisitions/stats'),
  resetSeed: () => request('/seed/reset', { method: 'POST' }),
};
