import axios, { AxiosInstance, AxiosRequestConfig, AxiosResponse, InternalAxiosRequestConfig } from 'axios';
import type {
  Inspection,
  FilterParams,
  PageResult,
  CreateInspectionForm,
  UpdateInspectionForm,
  BatchResult,
  LoginParams,
  UserInfo,
  LoginResponse,
  InspectionResult,
  Attachment,
  EvidenceType,
} from '../types/inspection';

const TOKEN_KEY = 'token';
const USER_KEY = 'current_user';

function toSnakeCase(str: string): string {
  return str.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`);
}

function toSnakeCaseObject(obj: Record<string, unknown>): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const key in obj) {
    if (Object.prototype.hasOwnProperty.call(obj, key)) {
      const value = obj[key];
      const snakeKey = toSnakeCase(key);
      if (Array.isArray(value)) {
        result[snakeKey] = value;
      } else if (typeof value === 'object' && value !== null) {
        result[snakeKey] = toSnakeCaseObject(value as Record<string, unknown>);
      } else {
        result[snakeKey] = value;
      }
    }
  }
  return result;
}

function toCamelCase(str: string): string {
  return str.replace(/_([a-z])/g, (_, letter) => letter.toUpperCase());
}

function toCamelCaseObject(obj: unknown): unknown {
  if (Array.isArray(obj)) {
    return obj.map((item) => toCamelCaseObject(item));
  }
  if (typeof obj === 'object' && obj !== null) {
    const result: Record<string, unknown> = {};
    for (const key in obj as Record<string, unknown>) {
      if (Object.prototype.hasOwnProperty.call(obj, key)) {
        const value = (obj as Record<string, unknown>)[key];
        const camelKey = toCamelCase(key);
        result[camelKey] = toCamelCaseObject(value);
      }
    }
    return result;
  }
  return obj;
}

const api: AxiosInstance = axios.create({
  baseURL: '/api',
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

interface ApiResponse<T = unknown> {
  code: number;
  message: string;
  data: T;
}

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
  return api.request<unknown, AxiosResponse<ApiResponse<T>>>(config).then((res) => {
    const data = res.data.data;
    return toCamelCaseObject(data) as T;
  });
};

export const get = <T = unknown>(url: string, config?: AxiosRequestConfig): Promise<T> => {
  let finalConfig = config;
  if (config?.params) {
    finalConfig = {
      ...config,
      params: toSnakeCaseObject(config.params as Record<string, unknown>),
    };
  }
  return request<T>({ ...finalConfig, method: 'GET', url });
};

export const post = <T = unknown>(url: string, data?: unknown, config?: AxiosRequestConfig): Promise<T> => {
  let finalData = data;
  if (data && typeof data === 'object') {
    finalData = toSnakeCaseObject(data as Record<string, unknown>);
  }
  return request<T>({ ...config, method: 'POST', url, data: finalData });
};

export const put = <T = unknown>(url: string, data?: unknown, config?: AxiosRequestConfig): Promise<T> => {
  let finalData = data;
  if (data && typeof data === 'object') {
    finalData = toSnakeCaseObject(data as Record<string, unknown>);
  }
  return request<T>({ ...config, method: 'PUT', url, data: finalData });
};

export const del = <T = unknown>(url: string, config?: AxiosRequestConfig): Promise<T> => {
  return request<T>({ ...config, method: 'DELETE', url });
};

interface BackendPageResult<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

function transformPageResult<T>(backend: BackendPageResult<T>): PageResult<T> {
  return {
    list: backend.items,
    total: backend.total,
    page: backend.page,
    pageSize: backend.pageSize,
    totalPages: backend.totalPages,
  };
}

interface BackendBatchResult {
  results: Array<{
    id: number;
    inspectionNo: string;
    success: boolean;
    message?: string;
    error?: string;
  }>;
  successCount: number;
  failedCount: number;
}

function transformBatchResult(backend: BackendBatchResult): BatchResult {
  return {
    results: backend.results,
    successCount: backend.successCount,
    failedCount: backend.failedCount,
    total: backend.successCount + backend.failedCount,
  };
}

export const authApi = {
  login(params: LoginParams): Promise<LoginResponse> {
    return post<LoginResponse>('/auth/login', params);
  },

  getCurrentUser(): Promise<UserInfo> {
    return get<UserInfo>('/auth/me');
  },
};

export const inspectionApi = {
  getInspections(params?: FilterParams): Promise<PageResult<Inspection>> {
    return get<BackendPageResult<Inspection>>('/inspections', { params }).then(transformPageResult);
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
    data: { result: InspectionResult; remark?: string; abnormalReason?: string; abnormalDetail?: string; version: number }
  ): Promise<Inspection> {
    return post<Inspection>(`/inspections/${id}/verify`, data);
  },

  reviewInspection(
    id: string | number,
    data: { result: InspectionResult; remark?: string; version: number }
  ): Promise<Inspection> {
    return post<Inspection>(`/inspections/${id}/review`, data);
  },

  returnInspection(
    id: string | number,
    data: { remark: string; abnormalReason?: string; version: number }
  ): Promise<Inspection> {
    return post<Inspection>(`/inspections/${id}/return`, data);
  },

  batchVerify(data: { ids: number[]; result: InspectionResult; remark?: string }): Promise<BatchResult> {
    return post<BackendBatchResult>('/inspections/batch/verify', data).then(transformBatchResult);
  },

  batchReview(data: { ids: number[]; result: InspectionResult; remark?: string }): Promise<BatchResult> {
    return post<BackendBatchResult>('/inspections/batch/review', data).then(transformBatchResult);
  },

  batchPushOverdue(data: { ids: number[]; remark?: string }): Promise<BatchResult> {
    return post<BackendBatchResult>('/inspections/batch/push-overdue', data).then(transformBatchResult);
  },
};

export const attachmentApi = {
  uploadEvidence(
    inspectionId: number,
    file: File,
    evidenceType: EvidenceType = '登记证据'
  ): Promise<Attachment> {
    const formData = new FormData();
    formData.append('data', file);
    const snakeEvidenceType = toSnakeCase(evidenceType);
    return api
      .post<unknown, AxiosResponse<ApiResponse<Attachment>>>(
        `/attachments?inspection_id=${inspectionId}&evidence_type=${snakeEvidenceType}`,
        formData,
        { headers: { 'Content-Type': 'multipart/form-data' } }
      )
      .then((res) => toCamelCaseObject(res.data.data) as Attachment);
  },

  getAttachments(inspectionId: number): Promise<Attachment[]> {
    return get<Attachment[]>(`/attachments/inspection/${inspectionId}`);
  },

  deleteAttachment(attachmentId: number): Promise<void> {
    return del<void>(`/attachments/${attachmentId}`);
  },
};

export default api;
