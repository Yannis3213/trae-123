import axios, { AxiosInstance, InternalAxiosRequestConfig } from 'axios';
import { message } from 'antd';
import { useAuthStore } from '../store/auth';

const request: AxiosInstance = axios.create({
  baseURL: '/api',
  timeout: 30000,
});

request.interceptors.request.use(
  (config: InternalAxiosRequestConfig) => {
    const token = useAuthStore.getState().token;
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

request.interceptors.response.use(
  (response) => response.data,
  (error) => {
    if (error.response) {
      const { status, data } = error.response;
      if (status === 401) {
        useAuthStore.getState().logout();
        message.error('登录已过期，请重新登录');
        if (window.location.pathname !== '/login') {
          window.location.href = '/login';
        }
      } else if (status === 403) {
        message.error(data?.message || '权限不足');
      } else {
        message.error(data?.message || error.message || '请求失败');
      }
    } else {
      message.error('网络连接失败');
    }
    return Promise.reject(error);
  }
);

export default request;

export interface ApiResponse<T = any> {
  data: T;
  code?: number;
  message?: string;
}

export const loginApi = (username: string, password: string) =>
  request.post<any, { accessToken: string; user: any }>('/auth/login', {
    username,
    password,
  });

export const getMeApi = () => request.get<any, any>('/auth/me');

export const getInvitationsApi = (params: any) =>
  request.get<any, any>('/invitations', { params });

export const getInvitationDetailApi = (id: string) =>
  request.get<any, any>(`/invitations/${id}`);

export const createInvitationApi = (data: any) =>
  request.post<any, any>('/invitations', data);

export const updateInvitationApi = (id: string, data: any) =>
  request.put<any, any>(`/invitations/${id}`, data);

export const submitInvitationApi = (id: string, remark?: string) =>
  request.post<any, any>(`/invitations/${id}/submit`, { remark });

export const processInvitationApi = (
  id: string,
  action: string,
  remark?: string
) =>
  request.post<any, any>(`/invitations/${id}/process`, { action, remark });

export const reviewInvitationApi = (
  id: string,
  action: 'archive' | 'reject' | 'return',
  remark?: string
) => request.post<any, any>(`/invitations/${id}/review`, { action, remark });

export const supplementEvidenceApi = (
  id: string,
  evidence: string,
  exception?: string
) =>
  request.post<any, any>(`/invitations/${id}/evidence`, {
    evidence,
    exception,
  });

export const getAuditTrailApi = (id: string) =>
  request.get<any, any>(`/invitations/${id}/audit`);

export const checkDuplicatesApi = (params: any) =>
  request.get<any, any[]>('/invitations/check/duplicates', { params });

export const getAttachmentsApi = (invitationId: string) =>
  request.get<any, any[]>(`/attachments/invitation/${invitationId}`);

export const uploadAttachmentApi = (
  invitationId: string,
  formData: FormData
) =>
  request.post<any, any>(`/attachments/invitation/${invitationId}`, formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });

export const deleteAttachmentApi = (id: string) =>
  request.delete<any, any>(`/attachments/${id}`);

export const importValidateApi = (rows: any[]) =>
  request.post<any, any[]>('/import/validate', { rows });

export const importExecuteApi = (validations: any[], batchNo?: string) =>
  request.post<any, any>('/import/execute', { validations, batchNo });

export const importUploadApi = (file: File) => {
  const formData = new FormData();
  formData.append('file', file);
  return request.post<any, any>('/import/upload', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
};
