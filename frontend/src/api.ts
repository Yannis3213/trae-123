import type {
  User,
  Complaint,
  ComplaintListResponse,
  ComplaintDetailResponse,
  ImportRecord,
  ImportResult,
  ImportBatch,
  TransitionsResponse,
} from "./types";

const API_BASE = import.meta.env.DEV
  ? "/api"
  : (import.meta.env.VITE_API_BASE as string) || "http://localhost:8005/api";

let TOKEN = "";

export function setToken(token: string) {
  TOKEN = token;
  if (typeof window !== "undefined") {
    localStorage.setItem("gov_token", token);
  }
}

export function getToken(): string {
  if (!TOKEN && typeof window !== "undefined") {
    TOKEN = localStorage.getItem("gov_token") || "";
  }
  return TOKEN;
}

export function clearToken() {
  TOKEN = "";
  if (typeof window !== "undefined") {
    localStorage.removeItem("gov_token");
    localStorage.removeItem("gov_user");
  }
}

export function saveUser(user: User) {
  if (typeof window !== "undefined") {
    localStorage.setItem("gov_user", JSON.stringify(user));
  }
}

export function loadUser(): User | null {
  if (typeof window === "undefined") return null;
  const raw = localStorage.getItem("gov_user");
  if (!raw) return null;
  try {
    return JSON.parse(raw) as User;
  } catch {
    return null;
  }
}

async function request<T>(
  method: string,
  path: string,
  body?: unknown,
  query?: Record<string, string | number | boolean | undefined>
): Promise<T> {
  const qs = query
    ? "?" +
      Object.entries(query)
        .filter(([, v]) => v !== undefined && v !== null)
        .map(([k, v]) => `${k}=${encodeURIComponent(String(v!))}`)
        .join("&")
    : "";

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  const token = getToken();
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  const resp = await fetch(`${API_BASE}${path}${qs}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  const text = await resp.text();
  let data: any;
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { error: text };
  }

  if (!resp.ok) {
    const msg = data?.error || `HTTP ${resp.status} ${resp.statusText}`;
    if (resp.status === 401) {
      clearToken();
      if (typeof window !== "undefined" && window.location.pathname !== "/") {
        window.location.href = "/";
      }
    }
    throw new Error(msg);
  }

  return data as T;
}

export const api = {
  login: (username: string, password: string) =>
    request<{ token: string; user: User }>("POST", "/login", { username, password }),

  getStats: () => request<any>("GET", "/stats"),

  getComplaintList: (params: {
    page?: number;
    page_size?: number;
    business_line?: string;
    status?: string;
    keyword?: string;
    department?: string;
    is_exception?: boolean;
  }) => request<ComplaintListResponse>("GET", "/complaints", undefined, params as any),

  getComplaintDetail: (id: number | string) =>
    request<ComplaintDetailResponse>("GET", `/complaints/${id}`),

  getAvailableTransitions: (id: number | string) =>
    request<TransitionsResponse>("GET", `/complaints/${id}/transitions`),

  updateComplaintStatus: (
    id: number | string,
    payload: {
      from_status: string;
      target_status: string;
      action?: string;
      remark?: string;
      operator?: string;
      operator_role?: string;
      exception_type?: string;
      exception_desc?: string;
    }
  ) => request<any>("PATCH", `/complaints/${id}/status`, payload),

  batchImport: (records: ImportRecord[]) =>
    request<ImportResult>("POST", "/complaints/import", records),

  getBatchList: () => request<ImportBatch[]>("GET", "/batches"),

  getDepartments: () => request<string[]>("GET", "/departments"),
};
