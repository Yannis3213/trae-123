import axios, { type AxiosInstance, type AxiosRequestConfig, type AxiosResponse, type InternalAxiosRequestConfig } from "axios";
import { API_BASE_URL, TOKEN_KEY } from "./constants";
import type { ApiResponse, VisitorAppointment, StateTransitionRequest, AuditRemarkRequest, Attachment, BatchProcessResponse, BatchProcessRequest, BatchImportResponse, LoginRequest, LoginResponse, PaginationResponse, StatisticsResponse, VisitorLedger, PaginatedResponse } from "./types";

const api: AxiosInstance = axios.create({
  baseURL: API_BASE_URL,
  timeout: 30000,
  headers: {
    "Content-Type": "application/json",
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
  (response: AxiosResponse) => {
    return response;
  },
  (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem("user");
      if (typeof window !== "undefined") {
        window.location.href = "/";
      }
    }
    return Promise.reject(error);
  }
);

export function handleApiError(error: any): string {
  if (error.response?.data?.detail) {
    return error.response.data.detail;
  }
  if (error.response?.data?.message) {
    return error.response.data.message;
  }
  if (error.message) {
    return error.message;
  }
  return "网络错误，请稍后重试";
}

export async function request<T = unknown>(config: AxiosRequestConfig): Promise<T> {
  const response = await api.request<T>(config);
  return response.data;
}

export async function get<T = unknown>(url: string, config?: AxiosRequestConfig): Promise<T> {
  return request<T>({ ...config, method: "GET", url });
}

export async function post<T = unknown>(url: string, data?: unknown, config?: AxiosRequestConfig): Promise<T> {
  return request<T>({ ...config, method: "POST", url, data });
}

export async function put<T = unknown>(url: string, data?: unknown, config?: AxiosRequestConfig): Promise<T> {
  return request<T>({ ...config, method: "PUT", url, data });
}

export async function patch<T = unknown>(url: string, data?: unknown, config?: AxiosRequestConfig): Promise<T> {
  return request<T>({ ...config, method: "PATCH", url, data });
}

export async function del<T = unknown>(url: string, config?: AxiosRequestConfig): Promise<T> {
  return request<T>({ ...config, method: "DELETE", url });
}

export async function login(data: LoginRequest): Promise<LoginResponse> {
  return post<LoginResponse>("/auth/login", data);
}

export async function getCurrentUser(): Promise<ApiResponse<any>> {
  return get<ApiResponse<any>>("/auth/me");
}

export async function getStatistics(): Promise<StatisticsResponse> {
  return get<StatisticsResponse>("/appointments/statistics");
}

export async function getAppointments(params: Record<string, any> = {}): Promise<PaginatedResponse> {
  const searchParams = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== "") {
      searchParams.append(key, String(value));
    }
  });
  return get<PaginatedResponse>(`/appointments?${searchParams.toString()}`);
}

export async function getAppointmentDetail(id: number): Promise<VisitorAppointment> {
  return get<VisitorAppointment>(`/appointments/${id}`);
}

export async function createAppointment(data: any): Promise<any> {
  return post<any>("/appointments", data);
}

export async function updateAppointment(id: number, data: any): Promise<any> {
  return put<any>(`/appointments/${id}`, data);
}

export async function processAppointment(id: number, data: StateTransitionRequest): Promise<any> {
  return post<any>(`/appointments/${id}/transition`, data);
}

export async function addAuditRemark(appointmentId: number, data: AuditRemarkRequest): Promise<any> {
  return post<any>(`/appointments/${appointmentId}/audit-remark`, data);
}

export async function uploadEvidence(appointmentId: number, formData: FormData): Promise<Attachment> {
  return request<Attachment>({
    method: "POST",
    url: `/appointments/${appointmentId}/attachments`,
    data: formData,
    headers: {
      "Content-Type": "multipart/form-data",
    },
  });
}

export async function batchImport(formData: FormData): Promise<BatchImportResponse> {
  return request<BatchImportResponse>({
    method: "POST",
    url: "/batch/import",
    data: formData,
    headers: {
      "Content-Type": "multipart/form-data",
    },
  });
}

export async function batchProcess(data: BatchProcessRequest): Promise<BatchProcessResponse> {
  return post<BatchProcessResponse>("/batch/process", data);
}

export async function getLedger(params: Record<string, any> = {}): Promise<PaginatedResponse> {
  const searchParams = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== "") {
      searchParams.append(key, String(value));
    }
  });
  return get<PaginatedResponse>(`/ledger?${searchParams.toString()}`);
}

export async function getConfig(): Promise<any> {
  return get<any>("/config");
}

export async function healthCheck(): Promise<any> {
  return get<any>("/health");
}

export default api;
