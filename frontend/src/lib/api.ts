export const API_BASE_URL = "http://127.0.0.1:8005";
export const CORS_ORIGIN = "http://localhost:3005";

export interface ApiResponse<T> {
  code: number;
  message: string;
  data?: T;
}

export interface LoginRequest {
  username: string;
  password: string;
}

export interface UserInfo {
  id: string;
  username: string;
  role: string;
  real_name: string;
}

export interface LoginResponse {
  token: string;
  user: UserInfo;
}

export interface FosterApplication {
  id: string;
  clue_no: string;
  owner_name: string;
  owner_phone: string;
  pet_name: string;
  pet_type: string;
  pet_breed: string;
  pet_age: number;
  pet_gender: string;
  appointment_date: string;
  start_date: string;
  end_date: string;
  status: "pending_sign" | "abnormal_return" | "signed";
  health_check_status: string;
  pickup_confirm_status: string;
  current_handler?: string;
  current_handler_name?: string;
  deadline?: string;
  is_overdue: number;
  last_conflict_reason?: string;
  last_correction_target?: string;
  last_preserved_status?: string;
  created_at: string;
  updated_at: string;
}

export interface UpdateStatusRequest {
  operator_id: string;
  to_status: string;
  correction_reason?: string;
  return_opinion?: string;
  previous_handler_result?: string;
  evidence?: any;
  health_check_status?: string;
  pickup_confirm_status?: string;
}

export interface UpdateStatusResponse {
  success: boolean;
  conflict: boolean;
  message: string;
  need_correction_from?: string;
  preserved_status?: string;
  conflict_reason?: string;
}

export interface AuditLog {
  id: string;
  application_id?: string;
  clue_no?: string;
  operator_id: string;
  operator_name: string;
  action: string;
  action_type?: string;
  from_status?: string;
  to_status?: string;
  reason?: string;
  evidence?: string;
  correction_target?: string;
  previous_handler_id?: string;
  previous_result?: string;
  status_conflict: number;
  preserved_status?: string;
  created_at: string;
}

export interface CorrectionRequest {
  id: string;
  application_id: string;
  clue_no: string;
  requester_id: string;
  requester_name: string;
  target_handler: string;
  target_handler_id?: string;
  reason: string;
  field_list: string;
  conflict_type?: string;
  status: string;
  created_at: string;
  resolved_at?: string;
}

export interface BatchImportItem {
  row_index: number;
  clue_no?: string;
  owner_name: string;
  owner_phone: string;
  pet_name: string;
  pet_type: string;
  pet_breed: string;
  pet_age: number;
  pet_gender: string;
  appointment_date: string;
  start_date: string;
  end_date: string;
}

export interface BatchImportRequest {
  operator_id: string;
  operator_name: string;
  filename: string;
  items: BatchImportItem[];
}

export interface BatchImportResultItem {
  row_index: number;
  clue_no?: string;
  success: boolean;
  error_message?: string;
}

export interface BatchImportResponse {
  batch_id: string;
  total_count: number;
  success_count: number;
  failed_count: number;
  items: BatchImportResultItem[];
}

export interface BatchImportRecord {
  id: string;
  filename: string;
  operator_id: string;
  operator_name: string;
  total_count: number;
  success_count: number;
  failed_count: number;
  created_at: string;
}

export interface SystemConfig {
  frontend_port: string;
  backend_port: string;
  api_base_url: string;
  allowed_origins: string[];
  data_version: string;
  db_path: string;
  initialized_at: string;
}

export interface CorsMatchInfo {
  request_origin?: string;
  is_allowed: boolean;
  matched_origin?: string;
}

export interface SystemConfigDetail {
  config: SystemConfig;
  init_audit?: AuditLog;
  cors_match: CorsMatchInfo;
}

async function request<T>(
  path: string,
  options: RequestInit = {}
): Promise<ApiResponse<T>> {
  if (typeof window !== "undefined") {
    const token = localStorage.getItem("token");
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...((options.headers as Record<string, string>) || {}),
    };
    try {
      const resp = await fetch(`${API_BASE_URL}${path}`, {
        ...options,
        headers,
        credentials: "include",
      });
      const data = await resp.json();
      return data;
    } catch (e) {
      return {
        code: -999,
        message: `网络请求失败: ${(e as Error).message}`,
      };
    }
  }
  return {
    code: -998,
    message: "SSR 模式下不执行网络请求",
  };
}

export const api = {
  login: (data: LoginRequest) =>
    request<LoginResponse>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify(data),
    }),

  listApplications: (params: Record<string, any> = {}) => {
    const pairs: string[] = [];
    for (const [k, v] of Object.entries(params)) {
      if (v != null && v !== "") pairs.push(`${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`);
    }
    const q = pairs.join("&");
    return request<FosterApplication[]>(
      `/api/applications${q ? `?${q}` : ""}`
    );
  },

  getApplication: (id: string) =>
    request<FosterApplication>(`/api/applications/${id}`),

  createApplication: (data: any) =>
    request<FosterApplication>("/api/applications", {
      method: "POST",
      body: JSON.stringify(data),
    }),

  updateStatus: (id: string, data: UpdateStatusRequest) =>
    request<UpdateStatusResponse>(`/api/applications/${id}/status`, {
      method: "PUT",
      body: JSON.stringify(data),
    }),

  getAuditLogs: (id: string) =>
    request<AuditLog[]>(`/api/applications/${id}/audit`),

  getCorrections: (id: string) =>
    request<CorrectionRequest[]>(`/api/applications/${id}/corrections`),

  resolveCorrection: (cid: string, data: any) =>
    request<string>(`/api/corrections/${cid}/resolve`, {
      method: "PUT",
      body: JSON.stringify(data),
    }),

  batchImport: (data: BatchImportRequest) =>
    request<BatchImportResponse>("/api/batch/import", {
      method: "POST",
      body: JSON.stringify(data),
    }),

  listBatchRecords: () =>
    request<BatchImportRecord[]>("/api/batch/records"),

  getBatchDetail: (id: string) =>
    request<any>(`/api/batch/records/${id}`),

  getSystemConfig: () =>
    request<SystemConfigDetail>("/api/config"),
};

export const statusDisplay = (s: string) => {
  switch (s) {
    case "pending_sign":
      return "待签收";
    case "abnormal_return":
      return "异常回传";
    case "signed":
      return "签收完成";
    default:
      return s;
  }
};

export const statusColor = (s: string) => {
  switch (s) {
    case "pending_sign":
      return "#f59e0b";
    case "abnormal_return":
      return "#ef4444";
    case "signed":
      return "#10b981";
    default:
      return "#6b7280";
  }
};

export const healthStatusDisplay = (s: string) => {
  switch (s) {
    case "pending":
      return "待检查";
    case "passed":
      return "已通过";
    case "rejected":
      return "未通过";
    case "missing":
      return "缺证据";
    default:
      return s;
  }
};

export const pickupStatusDisplay = (s: string) => {
  switch (s) {
    case "pending":
      return "待确认";
    case "confirmed":
      return "已确认";
    default:
      return s;
  }
};

export const formatDate = (d?: string) => {
  if (!d) return "-";
  try {
    const dt = new Date(d);
    if (isNaN(dt.getTime())) return d;
    return dt.toLocaleString("zh-CN", { hour12: false });
  } catch {
    return d;
  }
};

export const getUser = (): UserInfo | null => {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem("user");
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

export const setUser = (u: UserInfo | null) => {
  if (typeof window === "undefined") return;
  if (u) localStorage.setItem("user", JSON.stringify(u));
  else localStorage.removeItem("user");
};
