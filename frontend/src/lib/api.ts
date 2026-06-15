import axios, { AxiosInstance, AxiosRequestConfig } from "axios";
import type { ProcessingRequest, BatchProcessRequest, FilterParams, PaginationParams } from "./types";

const API_BASE_URL = "http://localhost:8008/api";

const api: AxiosInstance = axios.create({
  baseURL: API_BASE_URL,
  timeout: 30000,
  headers: {
    "Content-Type": "application/json",
  },
});

api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem("token");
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
  (response) => {
    return response.data;
  },
  (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem("token");
      localStorage.removeItem("user");
      window.location.href = "/login";
    }
    return Promise.reject(error);
  }
);

export interface ApiResponse<T = any> {
  code: number;
  message: string;
  data: T;
  timestamp: string;
}

export const request = {
  get: <T = any>(url: string, config?: AxiosRequestConfig) =>
    api.get<any, ApiResponse<T>>(url, config),
  post: <T = any>(url: string, data?: any, config?: AxiosRequestConfig) =>
    api.post<any, ApiResponse<T>>(url, data, config),
  put: <T = any>(url: string, data?: any, config?: AxiosRequestConfig) =>
    api.put<any, ApiResponse<T>>(url, data, config),
  delete: <T = any>(url: string, config?: AxiosRequestConfig) =>
    api.delete<any, ApiResponse<T>>(url, config),
  upload: <T = any>(url: string, file: File, config?: AxiosRequestConfig) => {
    const formData = new FormData();
    formData.append("file", file);
    return api.post<any, ApiResponse<T>>(url, formData, {
      ...config,
      headers: {
        "Content-Type": "multipart/form-data",
      },
    });
  },
};

export const authApi = {
  login: (data: { username: string; password: string }) =>
    request.post("/auth/login", data),
  getMe: () => request.get("/auth/me"),
};

export const billApi = {
  getList: (params: FilterParams & PaginationParams) => request.get("/bills", { params }),
  getDetail: (id: number) => request.get(`/bills/${id}`),
  create: (data: Record<string, any>) => request.post("/bills", data),
  update: (id: number, data: Record<string, any>) => request.put(`/bills/${id}`, data),
  process: (data: ProcessingRequest) => request.post("/bills/process", data),
  batchProcess: (data: BatchProcessRequest) => request.post("/bills/batch-process", data),
  retry: (data: { bill_ids: number[] }) => request.post("/bills/retry", data),
};

export const auditApi = {
  getLogs: (params?: Record<string, any>) => request.get("/audit/logs", { params }),
  getBillTrail: (id: number) => request.get(`/audit/bill/${id}`),
  getRecords: (id: number) => request.get(`/audit/records/${id}`),
};

export const importApi = {
  upload: (file: File, importSource: string = "excel") =>
    request.upload(`/import/upload?import_source=${importSource}`, file),
  getBatches: (params?: Record<string, any>) => request.get("/import/batches", { params }),
  getLedgers: (params?: Record<string, any>) => request.get("/import/ledgers", { params }),
};

export const exportApi = {
  exportBills: (filters: Record<string, any>) => request.post("/export/bills", filters),
  download: (filename: string) => `${API_BASE_URL}/export/download/${filename}`,
  exportAuditLogs: (params?: Record<string, any>) => request.get("/export/audit-logs", { params }),
};

export const queueApi = {
  getMyQueue: (params?: { tab?: string }) => request.get("/queue", { params }),
  getStatistics: () => request.get("/queue/statistics"),
};

export default api;
