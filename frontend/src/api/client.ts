const BASE_URL = '/api';

const ROLE_KEY = 'currentRole';
const DEFAULT_ROLE = '企业客服';

export function getCurrentRole(): string {
  return localStorage.getItem(ROLE_KEY) || DEFAULT_ROLE;
}

export function setCurrentRole(role: string): void {
  localStorage.setItem(ROLE_KEY, role);
}

function getHeaders(): Record<string, string> {
  return {
    'Content-Type': 'application/json',
    'X-User-Role': encodeURIComponent(getCurrentRole()),
  };
}

function buildQueryString(params?: Record<string, string | number | boolean | undefined>): string {
  if (!params) return '';
  const parts: string[] = [];
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== '') {
      parts.push(encodeURIComponent(key) + '=' + encodeURIComponent(String(value)));
    }
  });
  return parts.length > 0 ? '?' + parts.join('&') : '';
}

export async function apiGet<T = unknown>(path: string, params?: Record<string, string | number | boolean | undefined>): Promise<T> {
  const qs = buildQueryString(params);
  const res = await fetch(BASE_URL + path + qs, {
    method: 'GET',
    headers: getHeaders(),
  });
  if (!res.ok) {
    throw new Error(`GET ${path} failed: ${res.status} ${res.statusText}`);
  }
  return res.json();
}

export async function apiPost<T = unknown>(path: string, body?: unknown): Promise<T> {
  const res = await fetch(BASE_URL + path, {
    method: 'POST',
    headers: getHeaders(),
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    throw new Error(`POST ${path} failed: ${res.status} ${res.statusText}`);
  }
  return res.json();
}
