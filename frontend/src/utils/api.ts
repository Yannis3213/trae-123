import axios, { AxiosInstance, AxiosRequestConfig, AxiosResponse, InternalAxiosRequestConfig } from 'axios';
import type { ApiResponse, User } from '../types';
import type {
  Inspection,
  FilterParams,
  PageResult,
  CreateInspectionForm,
  UpdateInspectionForm,
  BatchResult,
  Attachment,
  ProcessingRecord,
  LoginParams,
  UserInfo,
} from '../types/inspection';

const TOKEN_KEY = 'auth_token';
const USER_KEY = 'current_user';

const api: AxiosInstance = axios.create({
  baseURL: 'http://localhost:8003/api',
  timeout: 10000,
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use(
  (config: InternalAxiosRequestConfig) => {
    const token = localStorage.getItem(TOKEN_KEY);
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

api.interceptors.response.use(
  (response: AxiosResponse<ApiResponse>) => {
    const res = response.data;
    if (res.code !== 200) {
      console.error('API Error:', res.message);
      return Promise.reject(new Error(res.message || '请求失败'));
    }
    return response;
  },
  (error) => {
    if (error.response) {
      const status = error.response.status;
      if (status === 401) {
        localStorage.removeItem(TOKEN_KEY);
        localStorage.removeItem(USER_KEY);
        window.location.href = '/login';
        return Promise.reject(new Error('登录已过期，请重新登录'));
      }
      if (status === 403) {
        return Promise.reject(new Error('没有权限访问该资源'));
      }
      if (status === 404) {
        return Promise.reject(new Error('请求的资源不存在'));
      }
      if (status >= 500) {
        return Promise.reject(new Error('服务器错误，请稍后重试'));
      }
    } else if (error.request) {
      return Promise.reject(new Error('网络连接失败，请检查网络'));
    }
    return Promise.reject(error);
  }
);

export const request = <T = unknown>(config: AxiosRequestConfig): Promise<T> => {
  return api.request<unknown, AxiosResponse<ApiResponse<T>>>(config).then((res) => res.data.data);
};

export const get = <T = unknown>(url: string, config?: AxiosRequestConfig): Promise<T> => {
  return request<T>({ ...config, method: 'GET', url });
};

export const post = <T = unknown>(url: string, data?: unknown, config?: AxiosRequestConfig): Promise<T> => {
  return request<T>({ ...config, method: 'POST', url, data });
};

export const put = <T = unknown>(url: string, data?: unknown, config?: AxiosRequestConfig): Promise<T> => {
  return request<T>({ ...config, method: 'PUT', url, data });
};

export const del = <T = unknown>(url: string, config?: AxiosRequestConfig): Promise<T> => {
  return request<T>({ ...config, method: 'DELETE', url });
};

export const authApi = {
  login(params: LoginParams): Promise<UserInfo> {
    return post<UserInfo>('/auth/login', params);
  },

  getCurrentUser(): Promise<UserInfo> {
    return get<UserInfo>('/auth/me');
  },
};

export const inspectionApi = {
  getInspections(params?: FilterParams): Promise<PageResult<Inspection>> {
    return get<PageResult<Inspection>>('/inspections', { params });
  },

  getInspectionDetail(id: string | number): Promise<Inspection> {
    return get<Inspection>(`/inspections/${id}`);
  },

  createInspection(data: CreateInspectionForm): Promise<Inspection> {
    return post<Inspection>('/inspections', data);
  },

  updateInspection(id: string | number, data: UpdateInspectionForm): Promise<Inspection> {
    return put<Inspection>(`/inspections/${id}`, data);
  },

  submitInspection(id: string | number, version: number): Promise<Inspection> {
    return post<Inspection>(`/inspections/${id}/submit`, { version });
  },

  verifyInspection(
    id: string | number,
    data: { result: string; remark?: string; version: number }
  ): Promise<Inspection> {
    return post<Inspection>(`/inspections/${id}/verify`, data);
  },

  reviewInspection(
    id: string | number,
    data: { result: string; remark?: string; version: number }
  ): Promise<Inspection> {
    return post<Inspection>(`/inspections/${id}/review`, data);
  },

  returnInspection(
    id: string | number,
    data: { remark: string; version: number }
  ): Promise<Inspection> {
    return post<Inspection>(`/inspections/${id}/return`, data);
  },

  batchVerify(data: { ids: number[]; result: string; remark?: string }): Promise<BatchResult> {
    return post<BatchResult>('/inspections/batch/verify', data);
  },

  batchReview(data: { ids: number[]; result: string; remark?: string }): Promise<BatchResult> {
    return post<BatchResult>('/inspections/batch/review', data);
  },

  batchPushOverdue(data: { ids: number[]; remark?: string }): Promise<BatchResult> {
    return post<BatchResult>('/inspections/batch/push-overdue', data);
  },
};

export const attachmentApi = {
  uploadAttachment(data: FormData): Promise<Attachment> {
    return post<Attachment>('/attachments', data, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });
  },

  getAttachments(inspectionId: string | number): Promise<Attachment[]> {
    return get<Attachment[]>(`/attachments/inspection/${inspectionId}`);
  },
};

export const recordApi = {
  getProcessingRecords(inspectionId: string | number): Promise<ProcessingRecord[]> {
    return get<ProcessingRecord[]>(`/records/inspection/${inspectionId}`);
  },
};

export default api;
