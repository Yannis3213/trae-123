import axios from 'axios';
import type { User, LoginResponse } from '../types/auth';
import type {
  AdjustmentOrder,
  OrderListParams,
  OrderListResponse,
  ExceptionType,
  ProcessingRecord,
  ExceptionReason,
} from '../types/order';
import type { AuditLog } from '../types/audit';
import type { Attachment } from '../types/attachment';
import type {
  BatchImportRequest,
  BatchImportResponse,
  BatchProcessRequest,
  BatchProcessResult,
  BatchResultsResponse,
  BatchRetryResponse,
  DashboardStats,
} from '../types/batch';

export interface ApiResponse<T> {
  code: number;
  message: string;
  data: T;
}

const api = axios.create({
  baseURL: '/api',
  timeout: 15000,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => {
    const data = response.data as ApiResponse<any>;
    if (data.code !== 0) {
      return Promise.reject(data.message || '请求失败');
    }
    return data.data;
  },
  (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      window.location.href = '/login';
    }
    const errMsg = error.response?.data?.message || error.message || '请求失败';
    return Promise.reject(errMsg);
  }
);

export const authApi = {
  login: (username: string, password: string): Promise<LoginResponse> =>
    api.post('/auth/login', { username, password }),

  logout: (): Promise<void> =>
    api.post('/auth/logout'),

  getCurrentUser: (): Promise<User> =>
    api.get('/auth/me'),
};

export const ordersApi = {
  list: (params: OrderListParams): Promise<OrderListResponse> =>
    api.get('/adjustment-orders', { params }),

  get: (id: number): Promise<AdjustmentOrder> =>
    api.get(`/adjustment-orders/${id}`),

  create: (data: Partial<AdjustmentOrder>): Promise<AdjustmentOrder> =>
    api.post('/adjustment-orders', data),

  update: (id: number, data: Partial<AdjustmentOrder> & { version: number }): Promise<AdjustmentOrder> =>
    api.put(`/adjustment-orders/${id}`, data),

  submit: (id: number, version: number): Promise<AdjustmentOrder> =>
    api.post(`/adjustment-orders/${id}/submit`, { version }),

  review: (id: number, version: number, remark?: string): Promise<AdjustmentOrder> =>
    api.post(`/adjustment-orders/${id}/review`, { version, remark }),

  returnOrder: (id: number, reason: string, reasonType: ExceptionType, version: number, detail?: string): Promise<AdjustmentOrder> =>
    api.post(`/adjustment-orders/${id}/return`, { reason, reason_type: reasonType, version, detail }),

  resubmit: (id: number, version: number): Promise<AdjustmentOrder> =>
    api.post(`/adjustment-orders/${id}/resubmit`, { version }),

  recheck: (id: number, version: number, remark?: string): Promise<AdjustmentOrder> =>
    api.post(`/adjustment-orders/${id}/recheck`, { version, remark }),

  archive: (id: number, version: number): Promise<AdjustmentOrder> =>
    api.post(`/adjustment-orders/${id}/archive`, { version }),

  getAuditLogs: (id: number): Promise<AuditLog[]> =>
    api.get(`/adjustment-orders/${id}/audit-logs`),

  getProcessingRecords: (id: number): Promise<ProcessingRecord[]> =>
    api.get(`/adjustment-orders/${id}/processing-records`),

  getExceptionReasons: (id: number): Promise<ExceptionReason[]> =>
    api.get(`/adjustment-orders/${id}/exception-reasons`),

  getAttachments: (id: number): Promise<Attachment[]> =>
    api.get(`/adjustment-orders/${id}/attachments`),

  uploadAttachment: (id: number, file: File, evidenceType?: string): Promise<Attachment> => {
    const formData = new FormData();
    formData.append('file', file);
    if (evidenceType) {
      formData.append('evidence_type', evidenceType);
    }
    return api.post(`/adjustment-orders/${id}/attachments`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  },
};

export const batchApi = {
  import: (data: BatchImportRequest): Promise<BatchImportResponse> =>
    api.post('/batch/import', data),

  process: (data: BatchProcessRequest): Promise<BatchProcessResult[]> =>
    api.post('/batch/process', data),

  getResults: (batchNo: string): Promise<BatchResultsResponse> =>
    api.get(`/batch/${batchNo}/results`),

  retry: (batchNo: string): Promise<BatchRetryResponse> =>
    api.post(`/batch/${batchNo}/retry`),
};

export const dashboardApi = {
  stats: (): Promise<DashboardStats> =>
    api.get('/dashboard/stats'),
};

export default api;
