import axios, { AxiosInstance, AxiosResponse, InternalAxiosRequestConfig } from 'axios';
import Cookies from 'js-cookie';
import {
  LoginRequest,
  LoginResponse,
  ContractReviewListResponse,
  ContractReview,
  ProcessRequest,
  BatchProcessRequest,
  BatchProcessResponse,
  AssignRequest,
  StatisticsResponse,
  WarningQueueResponse,
  UserSimple,
} from './types';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8006/api';

const api: AxiosInstance = axios.create({
  baseURL: API_BASE_URL,
  timeout: 30000,
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use(
  (config: InternalAxiosRequestConfig) => {
    const token = Cookies.get('access_token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    const role = Cookies.get('user_role');
    if (role) {
      config.headers['X-Role'] = role;
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

api.interceptors.response.use(
  (response: AxiosResponse) => response,
  (error) => {
    if (error.response?.status === 401) {
      Cookies.remove('access_token');
      Cookies.remove('user');
      Cookies.remove('user_role');
      if (typeof window !== 'undefined' && !window.location.pathname.includes('/login')) {
        window.location.href = '/login';
      }
    }
    return Promise.reject(error);
  }
);

export const authApi = {
  login: (data: LoginRequest): Promise<AxiosResponse<LoginResponse>> =>
    api.post('/auth/login', data),

  getCurrentUser: (): Promise<AxiosResponse> => api.get('/auth/me'),

  listUsers: (role?: string): Promise<AxiosResponse<UserSimple[]>> =>
    api.get('/auth/users', { params: { role } }),
};

export const contractApi = {
  list: (params: {
    page?: number;
    page_size?: number;
    status?: string;
    current_stage?: string;
    warning_status?: string;
    has_required_evidence?: boolean;
    keyword?: string;
    mine_only?: boolean;
  }): Promise<AxiosResponse<ContractReviewListResponse>> =>
    api.get('/contracts', { params }),

  get: (id: number): Promise<AxiosResponse<ContractReview>> =>
    api.get(`/contracts/${id}`),

  create: (data: any): Promise<AxiosResponse<ContractReview>> =>
    api.post('/contracts', data),

  update: (id: number, data: any): Promise<AxiosResponse<ContractReview>> =>
    api.put(`/contracts/${id}`, data),

  process: (id: number, data: ProcessRequest): Promise<AxiosResponse<ContractReview>> =>
    api.post(`/contracts/${id}/process`, data),

  assign: (id: number, data: ProcessRequest): Promise<AxiosResponse<ContractReview>> =>
    api.post(`/contracts/${id}/assign`, data),
};

export const batchApi = {
  assign: (data: AssignRequest): Promise<AxiosResponse<BatchProcessResponse>> =>
    api.post('/batch/assign', data),

  process: (data: BatchProcessRequest): Promise<AxiosResponse<BatchProcessResponse>> =>
    api.post('/batch/process', data),
};

export const statisticsApi = {
  get: (): Promise<AxiosResponse<StatisticsResponse>> => api.get('/statistics'),
};

export const warningApi = {
  get: (): Promise<AxiosResponse<WarningQueueResponse>> => api.get('/warnings'),
};

export const evidenceApi = {
  upload: (contractId: number, data: any): Promise<AxiosResponse> =>
    api.post(`/evidence/${contractId}/upload`, data),
};

export default api;
