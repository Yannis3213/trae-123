import { useAuthStore } from '@/store/authStore';

const API_BASE = '/api';

async function request<T>(
  url: string,
  options: RequestInit = {}
): Promise<T> {
  const token = useAuthStore.getState().token;
  
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> || {}),
  };
  
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  
  const response = await fetch(`${API_BASE}${url}`, {
    ...options,
    headers,
  });
  
  const data = await response.json();
  
  if (!response.ok) {
    throw new Error(data.error || data.errorMessage || '请求失败');
  }
  
  return data;
}

export const api = {
  login: (username: string, password: string) =>
    request('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    }),
  
  getAppointments: (params?: { status?: string; handler?: string }) => {
    const query = params ? new URLSearchParams(params as any).toString() : '';
    return request(`/appointments${query ? `?${query}` : ''}`);
  },
  
  getAppointmentDetail: (id: string) =>
    request(`/appointments/${id}`),
  
  updateStatus: (id: string, status: string, remark: string, version: number) =>
    request(`/appointments/${id}/status`, {
      method: 'POST',
      body: JSON.stringify({ status, remark, version }),
    }),
  
  batchUpdateStatus: (ids: string[], status: string, remark: string) =>
    request('/appointments/batch/status', {
      method: 'POST',
      body: JSON.stringify({ ids, status, remark }),
    }),
  
  uploadEvidence: (id: string, type: string, name: string, url: string) =>
    request(`/appointments/${id}/evidence`, {
      method: 'POST',
      body: JSON.stringify({ type, name, url }),
    }),
  
  getExceptions: (id: string) =>
    request(`/appointments/${id}/exceptions`),
  
  getStatistics: () =>
    request('/statistics'),
};
