export const API_BASE_URL = "http://localhost:8008";

export interface ApiResponse<T = any> {
  code: number;
  message: string;
  data?: T;
  current_role?: string | null;
  error_code?: string;
}

export interface User {
  id: number;
  username: string;
  role: "registrar" | "supervisor" | "reviewer";
  real_name: string;
  department: string;
  role_name?: string;
}

export interface Manuscript {
  id: number;
  manuscript_no: string;
  title: string;
  author: string;
  category: string;
  word_count: number;
  submission_date: string;
  deadline: string;
  status: "pending_review" | "review_passed" | "synced" | "returned_for_correction";
  status_name: string;
  current_handler_role: string | null;
  handler_role_name: string;
  version: number;
  is_overdue: number;
  is_overdue_flag?: boolean;
  evidence_count: number;
  created_by: number;
  created_at: string;
  updated_at: string;
  creator_name?: string;
  creator_dept?: string;
  operations?: Operation[];
  available_actions?: AvailableAction[];
}

export interface Operation {
  id: number;
  manuscript_id: number;
  operator_id: number;
  operator_role: string;
  operator_role_name: string;
  action_type: string;
  action_type_name: string;
  action_name: string;
  prev_status: string | null;
  new_status: string | null;
  prev_status_name: string;
  new_status_name: string;
  evidence: string | null;
  exception_reason: string | null;
  remark: string | null;
  operation_order: number;
  created_at: string;
  operator_name?: string;
  operator_dept?: string;
}

export interface AvailableAction {
  key: string;
  label: string;
  warning?: string;
}

export interface LoginParams {
  username: string;
  password: string;
}

export interface LoginResult {
  access_token: string;
  token_type: string;
  user: User;
}

const TOKEN_KEY = "news_editorial_token";
const USER_KEY = "news_editorial_user";

export function getToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(TOKEN_KEY);
}

export function saveToken(token: string) {
  localStorage.setItem(TOKEN_KEY, token);
}

export function clearToken() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
}

export function saveUser(user: User) {
  localStorage.setItem(USER_KEY, JSON.stringify(user));
}

export function getUser(): User | null {
  if (typeof window === "undefined") return null;
  const raw = localStorage.getItem(USER_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

async function request<T = any>(
  path: string,
  options: RequestInit = {}
): Promise<ApiResponse<T>> {
  const token = getToken();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string> || {}),
  };
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  try {
    const res = await fetch(`${API_BASE_URL}${path}`, {
      ...options,
      headers,
    });
    const data = (await res.json()) as ApiResponse<T>;
    if (!res.ok && data.code === 401) {
      clearToken();
      if (typeof window !== "undefined" && !location.pathname.startsWith("/login")) {
        location.href = "/login";
      }
    }
    return data;
  } catch (e: any) {
    return {
      code: -1,
      message: `网络请求失败: ${e.message || String(e)}`,
      current_role: getUser()?.role || null,
    };
  }
}

export const api = {
  login: (params: LoginParams) =>
    request<LoginResult>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify(params),
    }),
  me: () => request<User>("/api/auth/me"),
  dashboardStats: () => request("/api/dashboard/stats"),
  listManuscripts: (params?: {
    status?: string;
    keyword?: string;
    only_my?: boolean;
    page?: number;
    page_size?: number;
  }) => {
    const qs = new URLSearchParams();
    if (params?.status) qs.set("status", params.status);
    if (params?.keyword) qs.set("keyword", params.keyword);
    if (params?.only_my) qs.set("only_my", String(params.only_my));
    if (params?.page) qs.set("page", String(params.page));
    if (params?.page_size) qs.set("page_size", String(params.page_size));
    return request(`/api/manuscripts?${qs.toString()}`);
  },
  getManuscript: (id: number) => request<Manuscript>(`/api/manuscripts/${id}`),
  createManuscript: (data: {
    title: string;
    author: string;
    category: string;
    word_count: number;
    deadline?: string;
    submission_date?: string;
    exception_reason?: string;
  }) =>
    request("/api/manuscripts", {
      method: "POST",
      body: JSON.stringify(data),
    }),
  correctManuscript: (
    id: number,
    data: {
      evidence: string;
      remark?: string;
      expected_version: number;
    }
  ) =>
    request(`/api/manuscripts/${id}/correct`, {
      method: "POST",
      body: JSON.stringify(data),
    }),
  processManuscript: (
    id: number,
    data: {
      evidence: string;
      remark?: string;
      pass_decision: boolean;
      exception_reason?: string;
      expected_version: number;
    }
  ) =>
    request(`/api/manuscripts/${id}/process`, {
      method: "POST",
      body: JSON.stringify(data),
    }),
  reviewManuscript: (
    id: number,
    data: {
      evidence: string;
      remark?: string;
      pass_decision: boolean;
      exception_reason?: string;
      expected_version: number;
    }
  ) =>
    request(`/api/manuscripts/${id}/review`, {
      method: "POST",
      body: JSON.stringify(data),
    }),
  batchOperation: (data: {
    action: "correct" | "process" | "review";
    items: Array<{
      id: number;
      expected_version: number;
      evidence?: string;
      remark?: string;
      exception_reason?: string;
    }>;
  }) =>
    request("/api/manuscripts/batch", {
      method: "POST",
      body: JSON.stringify(data),
    }),
};

export const ROLE_LABELS: Record<string, string> = {
  registrar: "稿件审核登记员",
  supervisor: "稿件审核审核主管",
  reviewer: "新闻采编中心复核负责人",
};

export const STATUS_COLORS: Record<string, string> = {
  pending_review: "bg-amber-100 text-amber-800 border-amber-300",
  review_passed: "bg-sky-100 text-sky-800 border-sky-300",
  synced: "bg-emerald-100 text-emerald-800 border-emerald-300",
  returned_for_correction: "bg-rose-100 text-rose-800 border-rose-300",
};
