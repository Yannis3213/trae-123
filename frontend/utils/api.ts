export const API_BASE = 'http://localhost:8009/api';

export const STATUS_MAP: Record<string, string> = {
  pending: '待签收',
  abnormal: '异常回传',
  completed: '签收完成',
  backorder: '缺货补发中',
};

export const ROLE_MAP: Record<string, string> = {
  teacher: '教务老师',
  headteacher: '班主任',
  principal: '校区校长',
};

export function getUser() {
  const userStr = localStorage.getItem('user');
  if (userStr) {
    try {
      return JSON.parse(userStr);
    } catch {
      return null;
    }
  }
  return null;
}

export function setUser(user: any) {
  localStorage.setItem('user', JSON.stringify(user));
}

export function clearUser() {
  localStorage.removeItem('user');
}

export async function apiCall(url: string, options: RequestInit = {}) {
  const user = getUser();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> || {}),
  };

  if (user) {
    headers['x-user-id'] = String(user.id);
    headers['x-user-role'] = user.role;
  }

  const response = await fetch(`${API_BASE}${url}`, {
    ...options,
    headers,
  });

  const data = await response.json();
  return data;
}

export function formatDate(dateStr: string) {
  if (!dateStr) return '-';
  const date = new Date(dateStr);
  return date.toLocaleString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatDateOnly(dateStr: string) {
  if (!dateStr) return '-';
  const date = new Date(dateStr);
  return date.toLocaleDateString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
}

export function getStatusClass(status: string) {
  const map: Record<string, string> = {
    pending: 'status-pending',
    abnormal: 'status-abnormal',
    completed: 'status-completed',
    backorder: 'status-backorder',
  };
  return map[status] || 'status-pending';
}

export function getStatusLabel(status: string) {
  return STATUS_MAP[status] || status;
}
