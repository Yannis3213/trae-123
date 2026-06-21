import { API_BASE, type LoginResponse, type User } from '../types';

const TOKEN_KEY = 'krc_token';
const USER_KEY = 'krc_user';

export const store = {
  getToken() {
    return localStorage.getItem(TOKEN_KEY) || '';
  },
  setToken(t: string) {
    localStorage.setItem(TOKEN_KEY, t);
  },
  clearToken() {
    localStorage.removeItem(TOKEN_KEY);
    document.cookie = 'krc_token=;expires=Thu, 01 Jan 1970 00:00:00 GMT;path=/';
  },
  getUser(): User | null {
    try {
      const s = localStorage.getItem(USER_KEY);
      return s ? JSON.parse(s) : null;
    } catch {
      return null;
    }
  },
  setUser(u: User) {
    localStorage.setItem(USER_KEY, JSON.stringify(u));
  },
  clearUser() {
    localStorage.removeItem(USER_KEY);
  },
};

function headers(isJson = true): Record<string, string> {
  const h: Record<string, string> = { Accept: 'application/json' };
  if (isJson) h['Content-Type'] = 'application/json';
  const t = store.getToken();
  if (t) h.Authorization = `Bearer ${t}`;
  return h;
}

async function handleRes<T>(res: Response): Promise<T> {
  const text = await res.text();
  let data: any = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  if (!res.ok) {
    const msg = typeof data === 'object' ? (data?.message || data?.error || res.statusText) : (data || res.statusText);
    const err = new Error(Array.isArray(msg) ? msg.join('; ') : String(msg));
    (err as any).status = res.status;
    (err as any).data = data;
    throw err;
  }
  return data as T;
}

export const api = {
  async login(username: string, password: string): Promise<LoginResponse> {
    const res = await fetch(`${API_BASE}/auth/login`, {
      method: 'POST',
      credentials: 'include',
      headers: headers(true),
      body: JSON.stringify({ username, password }),
    });
    const data = await handleRes<LoginResponse>(res);
    store.setToken(data.accessToken);
    store.setUser(data.user);
    return data;
  },
  async logout() {
    try {
      await fetch(`${API_BASE}/auth/logout`, { method: 'POST', credentials: 'include', headers: headers(false) });
    } finally {
      store.clearToken();
      store.clearUser();
    }
  },
  async me(): Promise<User> {
    const res = await fetch(`${API_BASE}/auth/me`, { credentials: 'include', headers: headers() });
    const u = await handleRes<User>(res);
    store.setUser(u);
    return u;
  },
  async users(): Promise<User[]> {
    const res = await fetch(`${API_BASE}/auth/users`, { credentials: 'include', headers: headers() });
    return handleRes<User[]>(res);
  },

  orders: {
    list(params: Record<string, any> = {}) {
      const qs = new URLSearchParams();
      Object.entries(params).forEach(([k, v]) => {
        if (v === undefined || v === null || v === '') return;
        qs.append(k, String(v));
      });
      return fetch(`${API_BASE}/orders?${qs}`, { credentials: 'include', headers: headers() }).then(handleRes);
    },
    create(body: any) {
      return fetch(`${API_BASE}/orders`, { method: 'POST', credentials: 'include', headers: headers(), body: JSON.stringify(body) }).then(handleRes);
    },
    get(id: string) {
      return fetch(`${API_BASE}/orders/${id}`, { credentials: 'include', headers: headers() }).then(handleRes);
    },
    update(id: string, body: any) {
      return fetch(`${API_BASE}/orders/${id}`, { method: 'PUT', credentials: 'include', headers: headers(), body: JSON.stringify(body) }).then(handleRes);
    },
    advance(id: string, body: any) {
      return fetch(`${API_BASE}/orders/${id}/advance`, { method: 'POST', credentials: 'include', headers: headers(), body: JSON.stringify(body) }).then(handleRes);
    },
    batchAdvance(body: any) {
      return fetch(`${API_BASE}/orders/batch-advance`, { method: 'POST', credentials: 'include', headers: headers(), body: JSON.stringify(body) }).then(handleRes);
    },
    audit(id: string) {
      return fetch(`${API_BASE}/orders/${id}/audit`, { credentials: 'include', headers: headers() }).then(handleRes);
    },
  },

  audit: {
    list(params: Record<string, any> = {}) {
      const qs = new URLSearchParams();
      Object.entries(params).forEach(([k, v]) => { if (v !== undefined && v !== null && v !== '') qs.append(k, String(v)); });
      return fetch(`${API_BASE}/audit?${qs}`, { credentials: 'include', headers: headers() }).then(handleRes);
    },
    byOrder(orderId: string) {
      return fetch(`${API_BASE}/audit?orderId=${orderId}`, { credentials: 'include', headers: headers() }).then(handleRes);
    },
  },

  queue: {
    list(params: Record<string, any> = {}) {
      const qs = new URLSearchParams();
      Object.entries(params).forEach(([k, v]) => { if (v !== undefined && v !== null && v !== '') qs.append(k, String(v)); });
      return fetch(`${API_BASE}/queue?${qs}`, { credentials: 'include', headers: headers() }).then(handleRes);
    },
    overview(monthTag?: string) {
      return fetch(`${API_BASE}/queue/overview${monthTag ? `?monthTag=${monthTag}` : ''}`, { credentials: 'include', headers: headers() }).then(handleRes);
    },
    sync(monthTag?: string) {
      return fetch(`${API_BASE}/queue/sync${monthTag ? `?monthTag=${monthTag}` : ''}`, { method: 'POST', credentials: 'include', headers: headers() }).then(handleRes);
    },
    remind(id: string) {
      return fetch(`${API_BASE}/queue/${id}/remind`, { method: 'POST', credentials: 'include', headers: headers() }).then(handleRes);
    },
  },

  stats: {
    dashboard() {
      return fetch(`${API_BASE}/stats/dashboard`, { credentials: 'include', headers: headers() }).then(handleRes);
    },
  },
};
