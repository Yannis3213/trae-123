const API_BASE = 'http://localhost:8010';

export async function apiFetch(path, options = {}) {
  const headers = { 'Content-Type': 'application/json', ...options.headers };
  if (typeof window !== 'undefined') {
    try {
      const token = localStorage.getItem('auth_token');
      if (token) headers['x-auth-token'] = token;
    } catch {}
  }
  const res = await fetch(API_BASE + path, { ...options, headers });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    const err = new Error(data.message || `HTTP ${res.status}`);
    err.details = data;
    throw err;
  }
  return res.json();
}

export async function loginWithToken(token) {
  const res = await fetch(`${API_BASE}/api/users/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-auth-token': token },
    body: JSON.stringify({ token }),
  });
  if (!res.ok) throw new Error('登录失败，请检查 Token');
  const data = await res.json();
  return data.data;
}

export function getUser() {
  if (typeof window === 'undefined') return null;
  try {
    const u = localStorage.getItem('current_user');
    return u ? JSON.parse(u) : null;
  } catch {
    return null;
  }
}

export function setUser(user) {
  if (typeof window === 'undefined') return;
  localStorage.setItem('current_user', JSON.stringify(user));
}

export function clearUser() {
  if (typeof window === 'undefined') return;
  localStorage.removeItem('auth_token');
  localStorage.removeItem('current_user');
}
