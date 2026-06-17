import { apiBase } from '$lib/config';

async function request(method, path, data = null, options = {}) {
  const config = {
    method,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
    },
    ...options,
  };

  if (data !== null && method !== 'GET') {
    config.body = JSON.stringify(data);
  }

  const url = `${apiBase}${path}`;
  const res = await fetch(url, config);

  if (!res.ok) {
    let error = { message: '请求失败' };
    try {
      error = await res.json();
    } catch (e) {
      error.message = `HTTP ${res.status}`;
    }
    throw { status: res.status, ...error };
  }

  if (res.status === 204) return null;
  return res.json();
}

export const api = {
  get: (path, options) => request('GET', path, null, options),
  post: (path, data, options) => request('POST', path, data, options),
  put: (path, data, options) => request('PUT', path, data, options),
  patch: (path, data, options) => request('PATCH', path, data, options),
  del: (path, options) => request('DELETE', path, null, options),

  upload: (path, formData) => {
    return request('POST', path, null, {
      headers: {},
      body: formData,
    });
  },
};

export function formatDate(dateStr) {
  if (!dateStr) return '-';
  const d = new Date(dateStr);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function formatDateTime(dateStr) {
  if (!dateStr) return '-';
  const d = new Date(dateStr);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const hours = String(d.getHours()).padStart(2, '0');
  const minutes = String(d.getMinutes()).padStart(2, '0');
  return `${year}-${month}-${day} ${hours}:${minutes}`;
}

export function formatAmount(amount) {
  if (amount === null || amount === undefined) return '-';
  return Number(amount).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
