import type {
  ImmuneRecord,
  ListResponse,
  RecordFilter,
  ProcessLog,
  AuditNote,
  Evidence,
  ImmunePlan,
  BatchImportResult,
  StatsData,
  User,
  ApiResponse,
  ImportBatch,
  BatchUpdateResult,
} from "./types";
import { getToken, removeToken } from "./auth";

export const API_BASE_URL = "http://localhost:8007/api";

function getHeaders(): Record<string, string> {
  const token = getToken();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }
  return headers;
}

function snakeToCamel(obj: any): any {
  if (obj === null || obj === undefined) return obj;
  if (Array.isArray(obj)) return obj.map(snakeToCamel);
  if (typeof obj !== "object") return obj;
  const result: Record<string, any> = {};
  for (const key of Object.keys(obj)) {
    const camelKey = key.replace(/_([a-z])/g, (_, c) => c.toUpperCase());
    result[camelKey] = snakeToCamel(obj[key]);
  }
  return result;
}

async function handleResponse<T>(response: Response): Promise<T> {
  const text = await response.text();
  let data: any;
  try {
    data = text ? JSON.parse(text) : { success: false, code: String(response.status), error: response.statusText };
  } catch {
    throw new Error("响应格式错误");
  }

  if (response.status === 401) {
    removeToken();
    if (typeof window !== "undefined") {
      window.location.href = "/_login";
    }
    throw new Error(data.error || data.message || "登录已过期，请重新登录");
  }

  if (!response.ok || !data.success) {
    throw new Error(data.error || data.message || `请求失败 (${response.status})`);
  }

  return snakeToCamel(data.data) as T;
}

async function request<T>(url: string, options: RequestInit = {}): Promise<T> {
  const fullUrl = url.startsWith("http") ? url : `${API_BASE_URL}${url}`;
  const response = await fetch(fullUrl, {
    ...options,
    headers: {
      ...getHeaders(),
      ...(options.headers || {}),
    },
  });
  return handleResponse<T>(response);
}

export const api = {
  login: (username: string, password: string) =>
    request<{ token: string; user: User }>("/auth/login", {
      method: "POST",
      body: JSON.stringify({ username, password }),
    }),

  getMe: () => request<User>("/auth/me"),

  getRecords: (params: { page?: number; page_size?: number; status?: string; role_view?: string } = {}) => {
    const searchParams = new URLSearchParams();
    if (params.page) searchParams.set("page", String(params.page));
    if (params.page_size) searchParams.set("page_size", String(params.page_size));
    if (params.status) searchParams.set("status", params.status);
    if (params.role_view) searchParams.set("role_view", params.role_view);
    return request<ListResponse<ImmuneRecord>>(`/records?${searchParams.toString()}`);
  },

  createRecord: (record: Partial<ImmuneRecord>) =>
    request<ImmuneRecord>("/records", {
      method: "POST",
      body: JSON.stringify(record),
    }),

  getRecord: (id: string | number, params: { role_view?: string } = {}) => {
    const searchParams = new URLSearchParams();
    if (params.role_view) searchParams.set("role_view", params.role_view);
    const qs = searchParams.toString();
    return request<ImmuneRecord & { attachments: Evidence[]; process_logs: ProcessLog[]; audit_notes: AuditNote[]; plan: ImmunePlan | null }>(
      `/records/${id}${qs ? `?${qs}` : ""}`
    );
  },

  updateRecord: (id: string | number, record: Partial<ImmuneRecord>) =>
    request<ImmuneRecord>(`/records/${id}`, {
      method: "PUT",
      body: JSON.stringify(record),
    }),

  updateRecordStatus: (
    id: string | number,
    params: {
      version: number;
      target_status: string;
      comment?: string;
      audit_status?: string;
      abnormal_reason?: string;
      reject_reason?: string;
    }
  ) =>
    request<ImmuneRecord>(`/records/${id}/status`, {
      method: "PUT",
      body: JSON.stringify(params),
    }),

  deleteRecord: (id: string | number) =>
    request<void>(`/records/${id}`, { method: "DELETE" }),

  getPlans: () => request<ImmunePlan[]>("/plans"),

  createPlan: (plan: Partial<ImmunePlan>) =>
    request<ImmunePlan>("/plans", {
      method: "POST",
      body: JSON.stringify(plan),
    }),

  getRecordAttachments: (recordId: string | number) =>
    request<Evidence[]>(`/attachments/record/${recordId}`),

  getPlanAttachments: (planId: string | number) =>
    request<Evidence[]>(`/attachments/plan/${planId}`),

  uploadAttachment: (formData: FormData) => {
    const token = getToken();
    return fetch(`${API_BASE_URL}/attachments/upload`, {
      method: "POST",
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: formData,
    }).then((res) => handleResponse<Evidence>(res));
  },

  downloadAttachment: (attachmentId: string | number) => {
    const token = getToken();
    return fetch(`${API_BASE_URL}/attachments/${attachmentId}/download`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
  },

  deleteAttachment: (attachmentId: string | number) =>
    request<void>(`/attachments/${attachmentId}`, { method: "DELETE" }),

  addAuditNote: (recordId: string | number, note: { audit_status?: string; comment?: string; evidence_checked?: number }) =>
    request<void>(`/records/${recordId}/audit`, {
      method: "POST",
      body: JSON.stringify(note),
    }),

  getAuditNotes: (recordId: string | number) =>
    request<AuditNote[]>(`/records/${recordId}/audits`),

  getPendingAudits: (params: { page?: number; page_size?: number } = {}) => {
    const searchParams = new URLSearchParams();
    if (params.page) searchParams.set("page", String(params.page));
    if (params.page_size) searchParams.set("page_size", String(params.page_size));
    return request<ListResponse<ImmuneRecord>>(`/audits/pending?${searchParams.toString()}`);
  },

  batchImport: (formData: FormData) => {
    const token = getToken();
    return fetch(`${API_BASE_URL}/batch/import`, {
      method: "POST",
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: formData,
    }).then((res) => handleResponse<BatchImportResult>(res));
  },

  getImportBatches: (params: { page?: number; page_size?: number } = {}) => {
    const searchParams = new URLSearchParams();
    if (params.page) searchParams.set("page", String(params.page));
    if (params.page_size) searchParams.set("page_size", String(params.page_size));
    return request<{ items: ImportBatch[]; total: number; page: number; page_size: number }>(
      `/batch/imports?${searchParams.toString()}`
    );
  },

  getImportBatch: (batchId: string | number) =>
    request<ImportBatch & { records: any[] }>(`/batch/imports/${batchId}`),

  batchUpdate: (payload: {
    ids?: (string | number)[];
    target_status: string;
    common_comment?: string;
    items?: Array<{
      id: string | number;
      version?: number;
      comment?: string;
      audit_status?: string;
      abnormal_reason?: string;
      reject_reason?: string;
    }>;
  }) =>
    request<BatchUpdateResult>("/batch/update", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  getBatchAudits: (params: { page?: number; page_size?: number } = {}) => {
    const searchParams = new URLSearchParams();
    if (params.page) searchParams.set("page", String(params.page));
    if (params.page_size) searchParams.set("page_size", String(params.page_size));
    return request<{ items: any[]; raw_logs: ProcessLog[]; total: number; page: number; page_size: number }>(
      `/batch/audits?${searchParams.toString()}`
    );
  },

  getStats: () => request<StatsData>("/stats/summary"),

  getTrend: (days: number = 7) =>
    request<{ days: number; trend: Array<{ date: string; created: number; completed: number }> }>(`/stats/trend?days=${days}`),

  getByAnimalType: () => request<Array<{ animal_type: string; count: number }>>("/stats/by-animal-type"),

  getByVaccine: () => request<Array<{ vaccine_name: string; count: number }>>("/stats/by-vaccine"),
};

export function copyToClipboard(text: string): Promise<void> {
  if (navigator.clipboard) {
    return navigator.clipboard.writeText(text);
  }
  return new Promise((resolve, reject) => {
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.style.position = "fixed";
    textarea.style.left = "-9999px";
    document.body.appendChild(textarea);
    textarea.select();
    try {
      document.execCommand("copy");
      resolve();
    } catch (e) {
      reject(e);
    } finally {
      document.body.removeChild(textarea);
    }
  });
}

export function formatDate(date: string | Date | null | undefined): string {
  if (!date) return "-";
  const d = typeof date === "string" ? new Date(date) : date;
  if (isNaN(d.getTime())) return String(date);
  return d.toLocaleString("zh-CN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatDateOnly(date: string | Date | null | undefined): string {
  if (!date) return "-";
  const d = typeof date === "string" ? new Date(date) : date;
  if (isNaN(d.getTime())) return String(date);
  return d.toLocaleDateString("zh-CN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
}

export function formatFileSize(bytes: number): string {
  if (!bytes && bytes !== 0) return "-";
  if (bytes < 1024) return bytes + " B";
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " KB";
  return (bytes / (1024 * 1024)).toFixed(2) + " MB";
}

export function showToast(message: string, type: "success" | "error" | "info" = "info") {
  if (typeof window === "undefined") return;
  const existing = document.getElementById("app-toast-container");
  let container: HTMLDivElement;
  if (existing) {
    container = existing as HTMLDivElement;
  } else {
    container = document.createElement("div");
    container.id = "app-toast-container";
    container.style.cssText = "position:fixed;top:20px;right:20px;z-index:99999;display:flex;flex-direction:column;gap:8px;";
    document.body.appendChild(container);
  }
  const toast = document.createElement("div");
  const colors: Record<string, string> = {
    success: "bg-green-600",
    error: "bg-red-600",
    info: "bg-blue-600",
  };
  toast.style.cssText = `${colors[type] || colors.info};color:white;padding:12px 20px;border-radius:8px;box-shadow:0 4px 12px rgba(0,0,0,0.15);font-size:14px;min-width:200px;max-width:400px;`;
  toast.textContent = message;
  container.appendChild(toast);
  setTimeout(() => {
    toast.style.transition = "opacity 0.3s,transform 0.3s";
    toast.style.opacity = "0";
    toast.style.transform = "translateX(20px)";
    setTimeout(() => toast.remove(), 300);
  }, 3000);
}
