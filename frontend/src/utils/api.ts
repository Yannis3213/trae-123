const API_BASE = 'http://localhost:8003';

interface RequestOptions {
  method?: string;
  body?: any;
  headers?: Record<string, string>;
}

export async function request<T = any>(path: string, options: RequestOptions = {}): Promise<T> {
  const token = typeof localStorage !== 'undefined' ? localStorage.getItem('consultation_token') : null;
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...options.headers
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const resp = await fetch(`${API_BASE}${path}`, {
    method: options.method || 'GET',
    headers,
    body: options.body ? JSON.stringify(options.body) : undefined
  });

  const data = await resp.json();
  if (data.code !== 200 && resp.status !== 200) {
    throw new Error(data.message || '请求失败');
  }
  return data.data;
}

export function saveAuth(token: string, user: any) {
  localStorage.setItem('consultation_token', token);
  localStorage.setItem('consultation_user', JSON.stringify(user));
}

export function clearAuth() {
  localStorage.removeItem('consultation_token');
  localStorage.removeItem('consultation_user');
}

export function getAuth(): { token: string | null; user: any | null } {
  if (typeof localStorage === 'undefined') {
    return { token: null, user: null };
  }
  const token = localStorage.getItem('consultation_token');
  const userStr = localStorage.getItem('consultation_user');
  return {
    token,
    user: userStr ? JSON.parse(userStr) : null
  };
}

export const ROLE_LABELS: Record<string, string> = {
  dept_secretary: '科室秘书',
  qc_doctor: '质控医生',
  medical_director: '医务部主任'
};

export const STATUS_LABELS: Record<string, string> = {
  pending: '待接单',
  accepted: '已接单',
  verified: '核验通过',
  passed: '验收通过',
  rejected: '已驳回'
};

export const STATUS_COLORS: Record<string, string> = {
  pending: '#ff9500',
  accepted: '#007aff',
  verified: '#34c759',
  passed: '#5856d6',
  rejected: '#ff3b30'
};

export const PRIORITY_LABELS: Record<string, string> = {
  normal: '普通',
  urgent: '紧急',
  emergency: '急会诊'
};

export const PRIORITY_COLORS: Record<string, string> = {
  normal: '#8e8e93',
  urgent: '#ff9500',
  emergency: '#ff3b30'
};

export const BUSINESS_LINE_LABELS: Record<string, string> = {
  registration: '会诊申请单登记',
  verification: '过程核验',
  archiving: '复核归档'
};

export const BUSINESS_LINE_COLORS: Record<string, string> = {
  registration: '#5ac8fa',
  verification: '#ffcc00',
  archiving: '#34c759'
};
