import type {
  ApiResponse,
  User,
  FirstInspection,
  PaginationResult,
  ProcessRequest,
  BatchProcessRequest,
  BatchProcessResult,
  Statistics,
  Attachment,
} from './types';

const API_BASE = '/api';

function getToken(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem('token');
}

export function setToken(token: string) {
  localStorage.setItem('token', token);
}

export function clearAuth() {
  localStorage.removeItem('token');
  localStorage.removeItem('user');
}

export function saveUser(user: User) {
  localStorage.setItem('user', JSON.stringify(user));
}

export function getStoredUser(): User | null {
  if (typeof window === 'undefined') return null;
  const u = localStorage.getItem('user');
  if (!u) return null;
  try {
    return JSON.parse(u);
  } catch {
    return null;
  }
}

async function request<T = unknown>(
  path: string,
  options: RequestInit = {}
): Promise<ApiResponse<T>> {
  const token = getToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string>),
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });
  const data = (await res.json()) as ApiResponse<T>;
  return data;
}

export async function login(username: string, password: string) {
  return request<{ token: string; user: User }>('/login', {
    method: 'POST',
    body: JSON.stringify({ username, password }),
  });
}

export async function getMe() {
  return request<User>('/me');
}

export async function listUsers(role?: string) {
  const q = role ? `?role=${role}` : '';
  return request<User[]>(`/users${q}`);
}

export async function getStatistics() {
  return request<Statistics>('/statistics');
}

export interface ListQuery {
  status?: string;
  warning_level?: string;
  keyword?: string;
  initiator_id?: string;
  handler_id?: string;
  material_code?: string;
  production_line?: string;
  start_date?: string;
  end_date?: string;
  scope?: string;
  page?: number;
  size?: number;
}

export async function listInspections(q: ListQuery = {}) {
  const params = new URLSearchParams();
  Object.entries(q).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') {
      params.append(k, String(v));
    }
  });
  const qs = params.toString() ? `?${params.toString()}` : '';
  return request<PaginationResult<FirstInspection>>(`/inspections${qs}`);
}

export async function getInspection(id: string) {
  return request<FirstInspection>(`/inspections/${id}`);
}

export async function createInspection(payload: Partial<FirstInspection>) {
  return request<{ id: string; inspection_no: string }>('/inspections', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function processInspection(payload: ProcessRequest) {
  return request('/inspections/process', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function batchProcess(payload: BatchProcessRequest) {
  return request<BatchProcessResult>('/inspections/batch', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function uploadAttachment(
  inspectionId: string,
  fileName: string,
  evidenceType: string
) {
  return request<Attachment>('/inspections/attachments', {
    method: 'POST',
    body: JSON.stringify({
      inspection_id: inspectionId,
      file_name: fileName,
      evidence_type: evidenceType,
      file_type: fileName.split('.').pop() || '',
    }),
  });
}

export function formatDate(s?: string): string {
  if (!s) return '-';
  try {
    const d = new Date(s);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    const h = String(d.getHours()).padStart(2, '0');
    const mi = String(d.getMinutes()).padStart(2, '0');
    return `${y}-${m}-${day} ${h}:${mi}`;
  } catch {
    return s;
  }
}

export function deadlineDiff(deadline: string): string {
  try {
    const diff = new Date(deadline).getTime() - Date.now();
    const abs = Math.abs(diff);
    const hours = Math.floor(abs / 3600000);
    const days = Math.floor(hours / 24);
    const remainH = hours % 24;
    if (diff < 0) {
      if (days > 0) return `逾期 ${days}天${remainH}小时`;
      return `逾期 ${hours}小时`;
    }
    if (days > 0) return `剩余 ${days}天${remainH}小时`;
    if (hours > 0) return `剩余 ${hours}小时`;
    const m = Math.floor(abs / 60000);
    return `剩余 ${m}分钟`;
  } catch {
    return '-';
  }
}
