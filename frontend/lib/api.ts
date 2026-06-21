import axios, { AxiosError, AxiosInstance, InternalAxiosRequestConfig, AxiosResponse } from 'axios';
import type {
  ApiResponse,
  LoginRequest,
  LoginResponse,
  BudgetAdjustment,
  DocumentDetailDTO,
  PaginatedResponse,
  FetchDocsParams,
  AdjustRequest,
  DeptConfirmRequest,
  RegisterRequest,
  CorrectRequest,
  BatchProcessRequest,
  BatchProcessResponse,
  StatsResponse,
  User,
  AuditTrail,
  Attachment,
  AddAttachmentRequest,
} from './types';

const getToken = (): string | null => {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem('token');
};

const api: AxiosInstance = axios.create({
  baseURL: '/api',
  timeout: 30000,
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use(
  (config: InternalAxiosRequestConfig) => {
    const token = getToken();
    if (token && config.headers) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error: AxiosError) => {
    return Promise.reject(error);
  }
);

api.interceptors.response.use(
  (response: AxiosResponse) => {
    return response.data;
  },
  (error: AxiosError<ApiResponse<unknown>>) => {
    if (error.response) {
      const { status, data } = error.response;

      if (status === 401) {
        if (typeof window !== 'undefined') {
          localStorage.removeItem('token');
          localStorage.removeItem('role');
          localStorage.removeItem('user');
          if (!window.location.pathname.includes('/login')) {
            window.location.href = '/login';
          }
        }
      }

      return Promise.reject({
        status,
        message: data?.message || '请求失败，请稍后重试',
        data: data?.data,
      });
    }

    if (error.code === 'ECONNABORTED') {
      return Promise.reject({
        message: '请求超时，请稍后重试',
      });
    }

    if (!error.response) {
      return Promise.reject({
        message: '网络连接失败，请检查网络设置',
      });
    }

    return Promise.reject(error);
  }
);

const unwrap = <T>(res: ApiResponse<T>): T => {
  if (!res.success) {
    throw new Error(res.message || '操作失败');
  }
  return res.data as T;
};

export async function login(username: string, password: string): Promise<LoginResponse> {
  const data: LoginRequest = { username, password };
  const res = await api.post<ApiResponse<LoginResponse>, LoginResponse>('/login', data);
  return unwrap({ success: true, data: res } as ApiResponse<LoginResponse>);
}

export async function fetchDocs(
  params?: FetchDocsParams
): Promise<PaginatedResponse<BudgetAdjustment>> {
  const res = await api.get<
    ApiResponse<PaginatedResponse<BudgetAdjustment>>,
    PaginatedResponse<BudgetAdjustment>
  >('/docs', { params });
  return unwrap({ success: true, data: res } as ApiResponse<PaginatedResponse<BudgetAdjustment>>);
}

export async function fetchDoc(id: string): Promise<DocumentDetailDTO> {
  const res = await api.get<ApiResponse<DocumentDetailDTO>, DocumentDetailDTO>(`/docs/${id}`);
  return unwrap({ success: true, data: res } as ApiResponse<DocumentDetailDTO>);
}

export async function createDoc(data: {
  title: string;
  department: string;
  original_budget: number;
  adjusted_amount: number;
  reason: string;
}): Promise<BudgetAdjustment> {
  const res = await api.post<ApiResponse<BudgetAdjustment>, BudgetAdjustment>('/docs', data);
  return unwrap({ success: true, data: res } as ApiResponse<BudgetAdjustment>);
}

export async function updateDoc(
  id: string,
  data: Partial<{
    title: string;
    department: string;
    original_budget: number;
    adjusted_amount: number;
    reason: string;
    status: string;
    due_date: string;
  }>
): Promise<BudgetAdjustment> {
  const res = await api.put<ApiResponse<BudgetAdjustment>, BudgetAdjustment>(`/docs/${id}`, data);
  return unwrap({ success: true, data: res } as ApiResponse<BudgetAdjustment>);
}

export async function deleteDoc(id: string): Promise<void> {
  await api.delete(`/docs/${id}`);
}

export async function submitDoc(id: string): Promise<BudgetAdjustment> {
  const res = await api.post<ApiResponse<BudgetAdjustment>, BudgetAdjustment>(
    `/docs/${id}/submit`,
    {}
  );
  return unwrap({ success: true, data: res } as ApiResponse<BudgetAdjustment>);
}

export async function adjustDoc(id: string, data: AdjustRequest): Promise<BudgetAdjustment> {
  const res = await api.post<ApiResponse<BudgetAdjustment>, BudgetAdjustment>(
    `/docs/${id}/adjust`,
    data
  );
  return unwrap({ success: true, data: res } as ApiResponse<BudgetAdjustment>);
}

export async function deptConfirmDoc(
  id: string,
  data: DeptConfirmRequest
): Promise<BudgetAdjustment> {
  const res = await api.post<ApiResponse<BudgetAdjustment>, BudgetAdjustment>(
    `/docs/${id}/dept-confirm`,
    data
  );
  return unwrap({ success: true, data: res } as ApiResponse<BudgetAdjustment>);
}

export async function registerDoc(id: string, data: RegisterRequest): Promise<BudgetAdjustment> {
  const res = await api.post<ApiResponse<BudgetAdjustment>, BudgetAdjustment>(
    `/docs/${id}/register`,
    data
  );
  return unwrap({ success: true, data: res } as ApiResponse<BudgetAdjustment>);
}

export async function approveDoc(id: string): Promise<BudgetAdjustment> {
  const res = await api.post<ApiResponse<BudgetAdjustment>, BudgetAdjustment>(
    `/docs/${id}/approve`,
    {}
  );
  return unwrap({ success: true, data: res } as ApiResponse<BudgetAdjustment>);
}

export async function correctDoc(id: string, data: CorrectRequest): Promise<BudgetAdjustment> {
  const res = await api.post<ApiResponse<BudgetAdjustment>, BudgetAdjustment>(
    `/docs/${id}/correct`,
    data
  );
  return unwrap({ success: true, data: res } as ApiResponse<BudgetAdjustment>);
}

export async function batchProcess(
  data: BatchProcessRequest
): Promise<BatchProcessResponse> {
  const res = await api.post<ApiResponse<BatchProcessResponse>, BatchProcessResponse>(
    '/docs/batch-process',
    data
  );
  return unwrap({ success: true, data: res } as ApiResponse<BatchProcessResponse>);
}

export async function fetchAuditTrails(id: string): Promise<AuditTrail[]> {
  const res = await api.get<ApiResponse<AuditTrail[]>, AuditTrail[]>(`/docs/${id}/audit-trails`);
  return unwrap({ success: true, data: res } as ApiResponse<AuditTrail[]>);
}

export async function addAttachment(
  docId: string,
  data: AddAttachmentRequest
): Promise<Attachment> {
  const res = await api.post<ApiResponse<Attachment>, Attachment>(
    `/docs/${docId}/attachments`,
    data
  );
  return unwrap({ success: true, data: res } as ApiResponse<Attachment>);
}

export async function deleteAttachment(id: string): Promise<void> {
  await api.delete(`/attachments/${id}`);
}

export async function fetchStats(): Promise<StatsResponse> {
  const res = await api.get<ApiResponse<StatsResponse>, StatsResponse>('/stats');
  return unwrap({ success: true, data: res } as ApiResponse<StatsResponse>);
}

export async function fetchUsers(): Promise<User[]> {
  const res = await api.get<ApiResponse<User[]>, User[]>('/users');
  return unwrap({ success: true, data: res } as ApiResponse<User[]>);
}

export default api;
