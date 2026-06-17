const API_BASE = 'http://localhost:8006';

type FetchOptions = {
  method?: string;
  body?: any;
  headers?: Record<string, string>;
  noAuth?: boolean;
  formData?: FormData;
  query?: Record<string, any>;
};

export async function api<T = any>(path: string, opts: FetchOptions = {}): Promise<T> {
  const url = new URL(path.startsWith('/') ? `${API_BASE}${path}` : path);
  if (opts.query) {
    Object.entries(opts.query).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') url.searchParams.set(k, String(v));
    });
  }

  const headers: Record<string, string> = { ...opts.headers };
  if (!opts.noAuth) {
    const token = localStorage.getItem('tg_token');
    if (token) headers['Authorization'] = `Bearer ${token}`;
  }

  let body: any = undefined;
  if (opts.formData) {
    body = opts.formData;
  } else if (opts.body !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(opts.body);
  }

  const method = opts.method || (body ? 'POST' : 'GET');
  const res = await fetch(url.toString(), { method, headers, body, credentials: 'include' });

  if (res.status === 401) {
    localStorage.removeItem('tg_token');
    localStorage.removeItem('tg_user');
    if (!location.pathname.startsWith('/')) {
    } else if (location.pathname !== '/') {
      location.href = '/';
    }
    throw new Error('未登录或登录已过期');
  }

  let data: any = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }

  if (!res.ok) {
    const msg = data?.detail || `请求失败 (${res.status})`;
    throw new Error(typeof msg === 'string' ? msg : JSON.stringify(msg));
  }
  return data as T;
}

export function saveAuth(token: string, user: any) {
  localStorage.setItem('tg_token', token);
  localStorage.setItem('tg_user', JSON.stringify(user));
}

export function getAuth() {
  try {
    const token = localStorage.getItem('tg_token');
    const userStr = localStorage.getItem('tg_user');
    return { token, user: userStr ? JSON.parse(userStr) : null };
  } catch { return { token: null, user: null }; }
}

export function clearAuth() {
  localStorage.removeItem('tg_token');
  localStorage.removeItem('tg_user');
}

export const ROLE = {
  REGISTRAR: 'registrar',
  AUDITOR: 'auditor',
  REVIEWER: 'reviewer'
};

export function fmtDT(s: string | Date | undefined) {
  if (!s) return '-';
  const d = typeof s === 'string' ? new Date(s) : s;
  if (isNaN(d.getTime())) return String(s);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

export function fmtD(s: string | Date | undefined) {
  if (!s) return '-';
  const d = typeof s === 'string' ? new Date(s) : s;
  if (isNaN(d.getTime())) return String(s);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export const STATUS_COLOR_CLASS: Record<string, string> = {
  gray: 'bg-gray-100 text-gray-700 border-gray-200',
  blue: 'bg-blue-50 text-blue-700 border-blue-200',
  orange: 'bg-orange-50 text-orange-700 border-orange-200',
  red: 'bg-red-50 text-red-700 border-red-200',
  purple: 'bg-purple-50 text-purple-700 border-purple-200',
  cyan: 'bg-cyan-50 text-cyan-700 border-cyan-200',
  indigo: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  teal: 'bg-teal-50 text-teal-700 border-teal-200',
  green: 'bg-green-50 text-green-700 border-green-200',
  rose: 'bg-rose-50 text-rose-700 border-rose-200'
};

export const ORDER_STATUS_CLASS: Record<string, string> = {
  '待登记': 'bg-gray-100 text-gray-700 border-gray-200',
  '待核验': 'bg-blue-50 text-blue-700 border-blue-200',
  '缺材料': 'bg-orange-50 text-orange-700 border-orange-200',
  '逾期': 'bg-rose-50 text-rose-700 border-rose-200',
  '退回': 'bg-purple-50 text-purple-700 border-purple-200',
  '核验通过': 'bg-teal-50 text-teal-700 border-teal-200',
  '待复核': 'bg-cyan-50 text-cyan-700 border-cyan-200',
  '复核通过': 'bg-indigo-50 text-indigo-700 border-indigo-200',
  '已归档': 'bg-green-50 text-green-700 border-green-200',
  '并发冲突': 'bg-red-50 text-red-700 border-red-200'
};

export const BATCH_STATUS_CLASS: Record<string, string> = {
  '新增': 'bg-green-50 text-green-700 border-green-200',
  '覆盖': 'bg-blue-50 text-blue-700 border-blue-200',
  '冲突': 'bg-orange-50 text-orange-700 border-orange-200',
  '失败': 'bg-red-50 text-red-700 border-red-200',
  '已重试': 'bg-cyan-50 text-cyan-700 border-cyan-200',
  '成功': 'bg-teal-50 text-teal-700 border-teal-200'
};

export { API_BASE };
