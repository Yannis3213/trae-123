import type { Role, OrderStatus, OrderCategory, ExceptionType } from "./types";

export const API_BASE = "http://localhost:8010/api";

export interface ApiResponse<T = any> {
  success: boolean;
  message?: string;
  data?: T;
  total?: number;
  page?: number;
  pageSize?: number;
}

export interface UserInfo {
  id: number;
  username: string;
  name: string;
  role: Role;
  city?: string;
}

export interface Order {
  id: number;
  order_no: string;
  title: string;
  category: OrderCategory;
  status: OrderStatus;
  customer_name: string;
  customer_phone: string;
  customer_address: string;
  service_type: string;
  appointment_time: string;
  amount: number;
  is_overdue: number;
  exception_type: ExceptionType;
  exception_reason?: string;
  review_opinion?: string;
  correction_note?: string;
  registrar_id: number;
  audit_supervisor_id?: number;
  review_leader_id?: number;
  dispatch_customer_service_id?: number;
  service_supervisor_id?: number;
  city_manager_id?: number;
  city: string;
  created_at: string;
  updated_at: string;
  closed_at?: string;
}

export interface OperationLog {
  id: number;
  order_id: number;
  user_id: number;
  user_name: string;
  user_role: Role;
  action: string;
  description: string;
  from_status?: OrderStatus;
  to_status?: OrderStatus;
  created_at: string;
}

export interface Attachment {
  id: number;
  order_id: number;
  file_name: string;
  file_type: string;
  file_size: number;
  uploaded_by: number;
  created_at: string;
}

export interface OrderSummary {
  categories: Record<string, { total: number; pending: number; processing: number; closed: number }>;
  overdue: number;
  exceptions: number;
}

function getToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem("token");
}

export function setToken(token: string) {
  if (typeof window !== "undefined") {
    localStorage.setItem("token", token);
  }
}

export function clearToken() {
  if (typeof window !== "undefined") {
    localStorage.removeItem("token");
  }
}

export async function apiRequest<T = any>(
  endpoint: string,
  options: RequestInit = {}
): Promise<ApiResponse<T>> {
  const token = getToken();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string>),
  };

  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  const response = await fetch(`${API_BASE}${endpoint}`, {
    ...options,
    headers,
  });

  const data = await response.json();
  return data as ApiResponse<T>;
}

export async function login(username: string, password: string) {
  return apiRequest<{ token: string; user: UserInfo }>("/auth/login", {
    method: "POST",
    body: JSON.stringify({ username, password }),
  });
}

export async function getCurrentUser() {
  return apiRequest<UserInfo>("/auth/me");
}

export async function getOrders(params: {
  status?: string;
  category?: string;
  exceptionType?: string;
  isOverdue?: boolean;
  keyword?: string;
  page?: number;
  pageSize?: number;
} = {}) {
  const searchParams = new URLSearchParams();
  if (params.status) searchParams.set("status", params.status);
  if (params.category) searchParams.set("category", params.category);
  if (params.exceptionType) searchParams.set("exceptionType", params.exceptionType);
  if (params.isOverdue !== undefined) searchParams.set("isOverdue", String(params.isOverdue));
  if (params.keyword) searchParams.set("keyword", params.keyword);
  if (params.page) searchParams.set("page", String(params.page));
  if (params.pageSize) searchParams.set("pageSize", String(params.pageSize));

  return apiRequest<Order[]>(`/orders?${searchParams.toString()}`);
}

export async function getOrderDetail(id: number) {
  return apiRequest<{ order: Order; logs: OperationLog[]; attachments: Attachment[] }>(
    `/orders/${id}`
  );
}

export async function getOrderSummary() {
  return apiRequest<OrderSummary>("/orders/summary");
}

export async function createOrder(data: Partial<Order>) {
  return apiRequest("/orders", {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export async function auditOrder(id: number, pass: boolean, opinion?: string) {
  return apiRequest(`/orders/${id}/audit`, {
    method: "POST",
    body: JSON.stringify({ pass, opinion }),
  });
}

export async function reviewOrder(id: number, pass: boolean, opinion?: string) {
  return apiRequest(`/orders/${id}/review`, {
    method: "POST",
    body: JSON.stringify({ pass, opinion }),
  });
}

export async function correctOrder(id: number, data: any) {
  return apiRequest(`/orders/${id}/correct`, {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export async function dispatchOrder(id: number) {
  return apiRequest(`/orders/${id}/dispatch`, {
    method: "POST",
  });
}

export async function reportException(id: number, exceptionType: ExceptionType, exceptionReason: string) {
  return apiRequest(`/orders/${id}/report-exception`, {
    method: "POST",
    body: JSON.stringify({ exception_type: exceptionType, exception_reason: exceptionReason }),
  });
}

export async function monthEndBatch(orderIds: number[], action: string, reason?: string) {
  return apiRequest("/orders/month-end-batch", {
    method: "POST",
    body: JSON.stringify({ orderIds, action, reason }),
  });
}

export const roleLabels: Record<Role, string> = {
  registrar: "家政登记员",
  audit_supervisor: "家政审核主管",
  review_leader: "家政服务平台复核负责人",
  dispatch_customer_service: "派单客服",
  service_supervisor: "服务督导",
  city_manager: "城市经理",
};

export const statusLabels: Record<OrderStatus, string> = {
  pending_dispatch: "待派发",
  processing: "处理中",
  closed: "已关闭",
  returned_for_correction: "退回补正",
  reviewing: "复核中",
  completed: "已完成",
};

export const statusColors: Record<OrderStatus, string> = {
  pending_dispatch: "#faad14",
  processing: "#1890ff",
  closed: "#52c41a",
  returned_for_correction: "#ff4d4f",
  reviewing: "#722ed1",
  completed: "#13c2c2",
};

export const categoryLabels: Record<OrderCategory, string> = {
  customer_appointment: "客户预约",
  service_dispatch: "服务派单",
  completion_followup: "完工回访",
};

export const exceptionLabels: Record<ExceptionType, string> = {
  none: "正常",
  material_shortage: "缺料",
  timeout: "超时",
  returned_correction: "退回补正",
  status_conflict: "状态冲突",
};

export const exceptionColors: Record<ExceptionType, string> = {
  none: "#52c41a",
  material_shortage: "#faad14",
  timeout: "#ff4d4f",
  returned_correction: "#eb2f96",
  status_conflict: "#722ed1",
};
