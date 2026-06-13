import axios from 'axios';
import { API_BASE, type ApiResp } from './types';

const http = axios.create({
  baseURL: API_BASE,
  timeout: 30000,
});

http.interceptors.response.use(
  (r) => r,
  (e) => {
    console.error('[API Error]', e?.message);
    return Promise.reject(e);
  }
);

async function get<T>(url: string, params?: any): Promise<ApiResp<T>> {
  const resp = await http.get<ApiResp<T>>(url, { params });
  return resp.data;
}

async function post<T>(url: string, data?: any): Promise<ApiResp<T>> {
  const resp = await http.post<ApiResp<T>>(url, data);
  return resp.data;
}

export const api = {
  health: () => get<any>('/api/health'),
  users: () => get<any>('/api/users'),
  roles: () => get<any>('/api/roles'),
  stats: (params?: any) => get<any>('/api/stats', params),
  records: (params?: any) => get<any>('/api/records', params),
  warnings: (params?: any) => get<any>('/api/warnings', params),
  recordDetail: (id: string, params?: any) => get<any>(`/api/records/${id}`, params),
  createRecord: (data: any) => post<any>('/api/records', data),
  doAction: (id: string, data: any) => post<any>(`/api/records/${id}/action`, data),
  batchAction: (data: any) => post<any>('/api/batch/action', data),
  batchOverduePush: (data: any) => post<any>('/api/batch/overdue_push', data),
};
