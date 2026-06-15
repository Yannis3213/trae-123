const API_BASE = 'http://localhost:8010';

function getToken() {
  try {
    return localStorage.getItem('auth_token');
  } catch {
    return null;
  }
}

export function getUser() {
  try {
    const u = localStorage.getItem('current_user');
    return u ? JSON.parse(u) : null;
  } catch {
    return null;
  }
}

export function setUser(user) {
  localStorage.setItem('auth_token', user.token);
  localStorage.setItem('current_user', JSON.stringify(user));
}

export function clearUser() {
  localStorage.removeItem('auth_token');
  localStorage.removeItem('current_user');
}

export async function apiFetch(path, options = {}) {
  const token = getToken();
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  };
  if (token) headers['x-auth-token'] = token;

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });
  const text = await res.text();
  let data;
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { error: text };
  }
  if (!res.ok) {
    throw new Error(data.error || `请求失败 (${res.status})`);
  }
  return data;
}

export async function loginWithToken(token) {
  const res = await fetch(`${API_BASE}/api/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || '登录失败');
  return data;
}
