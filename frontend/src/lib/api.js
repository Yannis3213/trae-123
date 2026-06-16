const API_BASE = '';

function getToken() {
  return localStorage.getItem('complaint_token');
}

function setAuth(token) {
  if (token) {
    localStorage.setItem('complaint_token', token);
  }
}

function clearAuth() {
  localStorage.removeItem('complaint_token');
  localStorage.removeItem('complaint_user');
}

function setUser(user) {
  if (user) {
    localStorage.setItem('complaint_user', JSON.stringify(user));
  }
}

function getUser() {
  try {
    return JSON.parse(localStorage.getItem('complaint_user') || 'null');
  } catch {
    return null;
  }
}

async function request(path, options = {}) {
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {})
  };
  const token = getToken();
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const resp = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers
  });

  let data;
  try {
    data = await resp.json();
  } catch {
    data = null;
  }

  if (resp.status === 401) {
    clearAuth();
    if (typeof window !== 'undefined') {
      window.location.hash = '#/login';
    }
  }

  if (!resp.ok) {
    throw new Error(data?.error || `请求失败 (${resp.status})`);
  }

  return data;
}

const api = {
  login: (username, password) =>
    request('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password })
    }),
  me: () => request('/api/auth/me'),

  getComplaints: (params = {}) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') qs.append(k, v);
    });
    return request(`/api/complaints?${qs.toString()}`);
  },
  getComplaintStats: () => request('/api/complaints/stats'),
  getComplaint: (id) => request(`/api/complaints/${id}`),
  createComplaint: (data) =>
    request('/api/complaints', { method: 'POST', body: JSON.stringify(data) }),
  registerComplaint: (id, data) =>
    request(`/api/complaints/${id}/register`, {
      method: 'POST',
      body: JSON.stringify(data)
    }),
  returnRegister: (id, return_reason) =>
    request(`/api/complaints/${id}/return-register`, {
      method: 'POST',
      body: JSON.stringify({ return_reason })
    }),
  verifyComplaint: (id, data) =>
    request(`/api/complaints/${id}/verify`, {
      method: 'POST',
      body: JSON.stringify(data)
    }),
  archiveComplaint: (id, remark) =>
    request(`/api/complaints/${id}/archive`, {
      method: 'POST',
      body: JSON.stringify({ remark })
    }),
  getComplaintAudits: (id) => request(`/api/complaints/${id}/audits`),

  batchImport: (filename, rows) =>
    request('/api/batch/import', {
      method: 'POST',
      body: JSON.stringify({ filename, rows })
    }),
  getBatchList: (params = {}) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') qs.append(k, v);
    });
    return request(`/api/batch/list?${qs.toString()}`);
  },
  getBatch: (id) => request(`/api/batch/${id}`),

  getAudits: (params = {}) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') qs.append(k, v);
    });
    return request(`/api/audits?${qs.toString()}`);
  }
};

export { api, setAuth, clearAuth, setUser, getUser, getToken };
