import type {
  ApiResponse, UserInfo, TaskListItem, TaskDetail, QueueStats, BatchResultItem,
} from "./types";

export const API_BASE = "http://localhost:8006";

let CURRENT_USER: string = "csm01";
let CURRENT_ROLE: string = "customer_success_manager";

export function setCurrentUser(username: string, role: string) {
  CURRENT_USER = username;
  CURRENT_ROLE = role;
  try {
    localStorage.setItem("current_user", username);
    localStorage.setItem("current_role", role);
  } catch (e) {}
}

export function getCurrentUser(): { username: string; role: string } {
  try {
    const u = localStorage.getItem("current_user");
    const r = localStorage.getItem("current_role");
    if (u && r) {
      CURRENT_USER = u;
      CURRENT_ROLE = r;
    }
  } catch (e) {}
  return { username: CURRENT_USER, role: CURRENT_ROLE };
}

async function request<T>(
  method: string,
  path: string,
  body?: unknown,
): Promise<ApiResponse<T>> {
  const { username, role } = getCurrentUser();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "X-Current-User": username,
    "X-Current-Role": role,
  };

  const resp = await fetch(`${API_BASE}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });

  if (resp.status === 204) {
    return { success: true, data: null, error: null };
  }

  const data = await resp.json().catch(() => ({
    success: false,
    data: null,
    error: "响应解析失败",
  }));
  return data as ApiResponse<T>;
}

export async function listUsers(): Promise<ApiResponse<UserInfo[]>> {
  return request<UserInfo[]>("GET", "/api/auth/users");
}

export async function switchRole(username: string): Promise<ApiResponse<UserInfo>> {
  return request<UserInfo>("POST", "/api/auth/switch", { username });
}

export interface ListQuery {
  status?: string;
  expiry_group?: string;
  keyword?: string;
}

export async function listTasks(q: ListQuery = {}): Promise<ApiResponse<TaskListItem[]>> {
  const params = new URLSearchParams();
  if (q.status) params.set("status", q.status);
  if (q.expiry_group) params.set("expiry_group", q.expiry_group);
  if (q.keyword) params.set("keyword", q.keyword);
  const qs = params.toString();
  return request<TaskListItem[]>("GET", `/api/tasks${qs ? "?" + qs : ""}`);
}

export async function getStats(): Promise<ApiResponse<QueueStats>> {
  return request<QueueStats>("GET", "/api/stats");
}

export async function getTaskDetail(id: string): Promise<ApiResponse<TaskDetail>> {
  return request<TaskDetail>("GET", `/api/tasks/${id}`);
}

export interface TransitionReq {
  action: string;
  opinion: string;
  version: number;
}

export async function transitionTask(
  id: string,
  body: TransitionReq,
): Promise<ApiResponse<TaskDetail>> {
  return request<TaskDetail>("POST", `/api/tasks/${id}/transition`, body);
}

export async function addRisk(id: string, body: {
  risk_level: string;
  risk_description: string;
  mitigation_plan: string;
  version: number;
}): Promise<ApiResponse<string>> {
  return request<string>("POST", `/api/tasks/${id}/risk`, body);
}

export async function addFollowUp(id: string, body: {
  content: string;
  customer_feedback: string;
  next_step: string;
  version: number;
}): Promise<ApiResponse<string>> {
  return request<string>("POST", `/api/tasks/${id}/followup`, body);
}

export async function saveConfirmation(id: string, body: {
  confirmed: boolean;
  renewal_terms: string;
  discount_rate: number;
  remarks: string;
  version: number;
}): Promise<ApiResponse<string>> {
  return request<string>("POST", `/api/tasks/${id}/confirmation`, body);
}

export async function addAuditNote(id: string, body: {
  content: string;
  version?: number;
}): Promise<ApiResponse<string>> {
  return request<string>("POST", `/api/tasks/${id}/audit-note`, body);
}

export interface BatchReq {
  task_ids: string[];
  action: string;
  opinion: string;
  version_map: Record<string, number>;
}

export async function batchProcess(body: BatchReq): Promise<ApiResponse<BatchResultItem[]>> {
  return request<BatchResultItem[]>("POST", "/api/batch/process", body);
}
