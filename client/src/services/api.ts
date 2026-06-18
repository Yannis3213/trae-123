import axios from 'axios';
import type {
  User,
  LoginResponse,
  DeviationOrder,
  OrderListResponse,
  QueueItem,
  DeviationAttachment,
  ProcessingTrajectory,
  BatchOperation,
  BatchResult,
  DeviationWarning,
  ElectricityReview,
  CompensationConfirmation,
  ExceptionLog,
  StatisticsResponse,
  VerifyResponse,
} from '../types';

const api = axios.create({
  baseURL: '/api',
  timeout: 10000,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      window.location.href = '/login';
    }
    if (error.response?.data?.error) {
      error.message = error.response.data.error;
    } else if (error.response?.status === 403) {
      error.message = '无权限访问该资源';
    } else if (error.response?.status === 404) {
      error.message = '资源不存在';
    }
    return Promise.reject(error);
  }
);

export const authApi = {
  login: (username: string, password: string) =>
    api.post<LoginResponse>('/auth/login', { username, password }),
  logout: () => api.post('/auth/logout'),
  getCurrentUser: () => api.get<User>('/auth/me'),
};

export const orderApi = {
  getList: (params: {
    page?: number;
    page_size?: number;
    status?: string;
    record_type?: string;
    warning_level?: string;
    keyword?: string;
  }) => api.get<OrderListResponse>('/orders', { params }),
  getDetail: (id: number) => api.get<DeviationOrder>(`/orders/${id}`),
  updateStatus: (id: number, data: {
    status: string;
    processing_opinion?: string;
    audit_remark?: string;
    failure_reason?: string;
  }) => api.put<DeviationOrder>(`/orders/${id}/status`, data),
  getAttachments: (id: number) => api.get<DeviationAttachment[]>(`/orders/${id}/attachments`),
  getTrajectories: (id: number) => api.get<ProcessingTrajectory[]>(`/orders/${id}/trajectories`),
  getStatistics: () => api.get<StatisticsResponse>('/orders/statistics'),
};

export const batchApi = {
  process: (data: {
    order_ids: number[];
    action: 'accept' | 'approve' | 'feedback';
    processing_opinion?: string;
    audit_remark?: string;
  }) => api.post<{
    batch_id: number;
    batch_no: string;
    total_count: number;
    success_count: number;
    fail_count: number;
  }>('/batch/process', data),
  getList: (params?: { page?: number; page_size?: number }) =>
    api.get<{ total: number; list: BatchOperation[] }>('/batch', { params }),
  getDetail: (id: number) =>
    api.get<{ batch: BatchOperation; results: BatchResult[] }>(`/batch/${id}`),
};

export const dashboardApi = {
  getQueue: () => api.get<QueueItem[]>('/dashboard/queue'),
  verifyQueue: () => api.get<VerifyResponse>('/dashboard/verify'),
};

export const warningApi = {
  getList: (params?: { page?: number; page_size?: number; level?: string; order_id?: number }) =>
    api.get<{ total: number; list: DeviationWarning[] }>('/warnings', { params }),
  getDetail: (id: number, orderId?: number) =>
    api.get<DeviationWarning>(`/warnings/${id}`, {
      params: orderId ? { order_id: orderId } : undefined,
    }),
};

export const reviewApi = {
  getList: (params?: { page?: number; page_size?: number; month?: string; order_id?: number }) =>
    api.get<{ total: number; list: ElectricityReview[] }>('/reviews', { params }),
  getDetail: (id: number, orderId?: number) =>
    api.get<ElectricityReview>(`/reviews/${id}`, {
      params: orderId ? { order_id: orderId } : undefined,
    }),
};

export const compensationApi = {
  getList: (params?: { page?: number; page_size?: number; status?: string; order_id?: number }) =>
    api.get<{ total: number; list: CompensationConfirmation[] }>('/compensations', { params }),
  getDetail: (id: number, orderId?: number) =>
    api.get<CompensationConfirmation>(`/compensations/${id}`, {
      params: orderId ? { order_id: orderId } : undefined,
    }),
};

export const exceptionApi = {
  getList: (params?: { page?: number; page_size?: number; order_id?: number }) =>
    api.get<{ total: number; list: ExceptionLog[] }>('/exceptions', { params }),
};

export default api;
