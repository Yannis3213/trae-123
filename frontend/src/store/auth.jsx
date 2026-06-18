import { createStore, produce } from 'solid-js/store';
import { createSignal } from 'solid-js';

const API_BASE = '/api';

async function request(url, options = {}) {
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  };
  const token = localStorage.getItem('meeting_token');
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  const fullUrl = url.startsWith('http') ? url : `${API_BASE}${url}`;
  const res = await fetch(fullUrl, {
    ...options,
    headers,
  });
  let data;
  const contentType = res.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    data = await res.json().catch(() => ({}));
  } else {
    data = res;
  }
  if (!res.ok) {
    const err = new Error((data && (data.message || data.error)) || `请求失败 (${res.status})`);
    err.status = res.status;
    err.data = data;
    if (res.status === 401) {
      localStorage.removeItem('meeting_token');
      localStorage.removeItem('meeting_user');
      if (typeof window !== 'undefined' && !location.pathname.includes('/login')) {
        location.href = '/login';
      }
    }
    throw err;
  }
  return data;
}

export const api = {
  login: (username, password) => request('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ username, password })
  }),
  logout: () => request('/auth/logout', { method: 'POST' }),
  getMe: () => request('/auth/me'),
  getUsers: () => request('/auth/users'),
  listOrders: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return request(`/orders${qs ? `?${qs}` : ''}`);
  },
  getOrder: (id) => request(`/orders/${id}`),
  createOrder: (payload) => request('/orders', {
    method: 'POST',
    body: JSON.stringify(payload)
  }),
  updateOrder: (id, payload) => request(`/orders/${id}`, {
    method: 'PUT',
    body: JSON.stringify(payload)
  }),
  correctOrder: (id, payload) => request(`/orders/${id}/correct`, {
    method: 'POST',
    body: JSON.stringify(payload)
  }),
  signOffOrder: (id, payload) => request(`/orders/${id}/sign_off`, {
    method: 'POST',
    body: JSON.stringify(payload)
  }),
  reviewOrder: (id, payload) => request(`/orders/${id}/review`, {
    method: 'POST',
    body: JSON.stringify(payload)
  }),
  archiveOrder: (id, payload) => request(`/orders/${id}/archive`, {
    method: 'POST',
    body: JSON.stringify(payload)
  }),
  returnOrder: (id, payload) => request(`/orders/${id}/return_for_correction`, {
    method: 'POST',
    body: JSON.stringify(payload)
  }),
  batchAction: (payload) => request('/orders/batch', {
    method: 'POST',
    body: JSON.stringify(payload)
  }),
  getDashboard: () => request('/stats/dashboard'),
  getMonthlyQueue: (onlyMy = false) => request(`/stats/monthly_queue?only_my=${onlyMy}`),
  exportCsv: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    const token = localStorage.getItem('meeting_token');
    const url = `${API_BASE}/stats/export${qs ? `?${qs}` : ''}`;
    const headers = new Headers();
    if (token) headers.append('Authorization', `Bearer ${token}`);
    return fetch(url, { headers }).then(async (r) => {
      const blob = await r.blob();
      const link = document.createElement('a');
      link.href = window.URL.createObjectURL(blob);
      const cd = r.headers.get('Content-Disposition') || '';
      const m = cd.match(/filename="?([^"]+)"?/);
      link.download = m ? m[1] : `meeting_orders_${Date.now()}.csv`;
      link.click();
      window.URL.revokeObjectURL(link.href);
    });
  },
};

const [authUser, setAuthUser] = createSignal(null);

function initAuth() {
  const saved = localStorage.getItem('meeting_user');
  const token = localStorage.getItem('meeting_token');
  if (saved && token) {
    try {
      setAuthUser(JSON.parse(saved));
    } catch {}
  }
}

initAuth();

export function useAuthStore() {
  const isAuthenticated = () => !!authUser();
  const currentUser = () => authUser();
  const userRole = () => authUser()?.role;
  const permissions = () => authUser()?.permissions || {};

  async function doLogin(username, password) {
    const r = await api.login(username, password);
    localStorage.setItem('meeting_token', r.token);
    localStorage.setItem('meeting_user', JSON.stringify(r.user));
    setAuthUser(r.user);
    return r;
  }

  async function doLogout() {
    try {
      await api.logout();
    } catch {}
    localStorage.removeItem('meeting_token');
    localStorage.removeItem('meeting_user');
    setAuthUser(null);
  }

  async function refreshUser() {
    try {
      const u = await api.getMe();
      localStorage.setItem('meeting_user', JSON.stringify(u));
      setAuthUser(u);
      return u;
    } catch {}
  }

  return {
    isAuthenticated,
    currentUser,
    userRole,
    permissions,
    doLogin,
    doLogout,
    refreshUser,
  };
}

export const [appStore, setAppStore] = createStore({
  toast: null,
  loading: {},
});

export function showToast(message, type = 'info') {
  setAppStore('toast', { message, type, id: Date.now() });
  setTimeout(() => setAppStore('toast', null), 3000);
}

export function setLoading(key, value) {
  setAppStore('loading', produce(s => { s[key] = value; }));
}
