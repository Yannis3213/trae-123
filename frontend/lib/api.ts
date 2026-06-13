import axios, { AxiosError, AxiosRequestConfig, InternalAxiosRequestConfig } from 'axios';
import {
  UserInfo, OrderListItem, OrderDetail, OrderCreate, OrderProcessReq,
  BatchProcessReq, BatchProcessResult, WarningQueueItem, DashboardStats,
  Equipment, ProcessingRecordResp, AuditNoteResp, ListResponse,
} from '@/types';

const BACKEND_PORT = 8106;
const FRONTEND_PORT = 3106;

export const API_BASE_URL =
  typeof window === 'undefined'
    ? `http://localhost:${BACKEND_PORT}`
    : `/api`;

const instance = axios.create({
  baseURL: API_BASE_URL,
  timeout: 30000,
  withCredentials: true,
});

instance.interceptors.request.use(
  (config: InternalAxiosRequestConfig) => {
    const token =
      typeof window !== 'undefined' ? localStorage.getItem('token') : null;
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error),
);

instance.interceptors.response.use(
  (resp) => resp.data,
  (error: AxiosError<any>) => {
    const status = error.response?.status;
    if (status === 401) {
      if (typeof window !== 'undefined') {
        localStorage.removeItem('token');
        localStorage.removeItem('user');
        if (!window.location.pathname.startsWith('/login')) {
          window.location.href = '/login';
        }
      }
    }
    const msg =
      error.response?.data?.detail ||
      error.response?.data?.message ||
      error.message ||
      '请求失败';
    return Promise.reject(new Error(msg));
  },
);

// Auth
export const apiLogin = (username: string, password: string) =>
  instance.post<any, { access_token: string; user: UserInfo }>('/auth/login', {
    username,
    password,
  });

export const apiGetMe = () => instance.get<any, UserInfo>('/auth/me');

// Equipment
export const apiListEquipments = (params?: {
  keyword?: string;
  category?: string;
  only_available?: boolean;
}) => instance.get<any, Equipment[]>('/equipments', { params });

export const apiGetEquipment = (id: number) =>
  instance.get<any, Equipment>(`/equipments/${id}`);

// Orders
export const apiListOrders = (params: {
  status?: string;
  keyword?: string;
  warning?: string;
  scope?: 'all' | 'my' | 'todo';
  page?: number;
  page_size?: number;
}) => instance.get<any, ListResponse<OrderListItem>>('/orders', { params });

export const apiGetOrder = (id: number) =>
  instance.get<any, OrderDetail>(`/orders/${id}`);

export const apiCreateOrder = (data: OrderCreate) =>
  instance.post<any, OrderDetail>('/orders', data);

export const apiProcessOrder = (id: number, data: OrderProcessReq) =>
  instance.post<any, OrderDetail>(`/orders/${id}/process`, data);

export const apiBatchProcess = (data: BatchProcessReq) =>
  instance.post<any, BatchProcessResult[]>('/orders/batch-process', data);

export const apiOrderRecords = (id: number) =>
  instance.get<any, ProcessingRecordResp[]>(`/orders/${id}/records`);

export const apiOrderAudit = (id: number) =>
  instance.get<any, AuditNoteResp[]>(`/orders/${id}/audit`);

// Warning
export const apiWarningQueue = (params?: { level?: string }) =>
  instance.get<any, WarningQueueItem[]>('/warning-queue', { params });

export const apiPushOverdue = (order_ids: number[]) =>
  instance.post<any, BatchProcessResult[]>('/warning-queue/push-overdue', {
    order_ids,
  });

// Stats
export const apiStats = () =>
  instance.get<any, DashboardStats>('/stats');

export { BACKEND_PORT, FRONTEND_PORT };
