import axios from 'axios';
import type {
  LoginRequest,
  LoginResponse,
  EnrollmentForm,
  FormListParams,
  FormListResponse,
  ApiResponse,
  BatchArchiveResult,
  FormUpdateData,
  AuditLog,
  StatisticsData,
} from '@/types';

const API_BASE_URL = 'http://localhost:8009/api';

const request = axios.create({
  baseURL: API_BASE_URL,
  timeout: 10000,
});

request.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

request.interceptors.response.use(
  (response) => {
    return response.data;
  },
  (error) => {
    return Promise.reject(error);
  }
);

export const login = async (params: LoginRequest): Promise<LoginResponse> => {
  const response: ApiResponse<LoginResponse> = await request.post('/auth/login', params);
  return response.data;
};

export const getFormList = async (params?: FormListParams): Promise<FormListResponse> => {
  const response: ApiResponse<FormListResponse> = await request.get('/enrollment-forms', { params });
  return response.data;
};

export const getFormStatistics = async (): Promise<StatisticsData> => {
  const response: ApiResponse<StatisticsData> = await request.get('/enrollment-forms/statistics');
  return response.data;
};

export const getFormDetail = async (id: number): Promise<EnrollmentForm> => {
  const response: ApiResponse<EnrollmentForm> = await request.get(`/enrollment-forms/${id}`);
  return response.data;
};

export const updateForm = async (id: number, data: FormUpdateData): Promise<EnrollmentForm> => {
  const response: ApiResponse<EnrollmentForm> = await request.put(`/enrollment-forms/${id}`, data);
  return response.data;
};

export const submitForm = async (id: number): Promise<void> => {
  const response: ApiResponse<void> = await request.post(`/enrollment-forms/${id}/submit`);
  return response.data;
};

export const approveForm = async (id: number, data: { remark?: string } = {}): Promise<void> => {
  const response: ApiResponse<void> = await request.post(`/enrollment-forms/${id}/approve`, data);
  return response.data;
};

export const rejectForm = async (id: number, data: { remark: string }): Promise<void> => {
  const response: ApiResponse<void> = await request.post(`/enrollment-forms/${id}/reject`, data);
  return response.data;
};

export const archiveForm = async (id: number): Promise<void> => {
  const response: ApiResponse<void> = await request.post(`/enrollment-forms/${id}/archive`);
  return response.data;
};

export const batchArchive = async (ids: number[]): Promise<BatchArchiveResult> => {
  const response: ApiResponse<BatchArchiveResult> = await request.post('/enrollment-forms/batch-archive', { ids });
  return response.data;
};

export const getAuditLogs = async (id: number): Promise<AuditLog[]> => {
  const response: ApiResponse<AuditLog[]> = await request.get(`/enrollment-forms/${id}/audit-logs`);
  return response.data;
};
