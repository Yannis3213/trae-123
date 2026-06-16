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
  registrar_name?: string;
  audit_supervisor_name?: string;
  review_leader_name?: string;
  dispatch_customer_service_name?: string;
  service_supervisor_name?: string;
  city_manager_name?: string;
  queueName?: string;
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
  uploaded_by_name?: string;
  created_at: string;
}

export interface OrderSummary {
  categories: Record<string, { total: number; pending: number; processing: number; closed: number }>;
  overdue: number;
  exceptions: number;
  myPendingCount: number;
  queueName: string;
  total: number;
  processing: number;
  reviewing: number;
  pending: number;
  closed: number;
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
  const res = await apiRequest<{ token: string; user: UserInfo }>("/auth/login", {
    method: "POST",
    body: JSON.stringify({ username, password }),
  });
  if (res.success) {
    const token = (res.data?.token) || (res as any).token;
    const user = (res.data?.user) || (res as any).user;
    if (token) setToken(token);
    if (user && typeof window !== "undefined") {
      localStorage.setItem("user", JSON.stringify(user));
    }
    return { ...res, _token: token, _user: user };
  }
  return res;
}

export async function getCurrentUser() {
  const res = await apiRequest<UserInfo>("/auth/me");
  if (res.success) {
    const user = res.data || (res as any).user;
    if (user && typeof window !== "undefined") {
      localStorage.setItem("user", JSON.stringify(user));
    }
    return { ...res, _user: user };
  }
  return res;
}

export async function getOrders(params: {
  status?: string;
  category?: string;
  exceptionType?: string;
  isOverdue?: boolean;
  keyword?: string;
  page?: number;
  pageSize?: number;
  month_end?: number;
} = {}) {
  const searchParams = new URLSearchParams();
  if (params.status) searchParams.set("status", params.status);
  if (params.category) searchParams.set("category", params.category);
  if (params.exceptionType) searchParams.set("exceptionType", params.exceptionType);
  if (params.isOverdue !== undefined) searchParams.set("isOverdue", String(params.isOverdue));
  if (params.keyword) searchParams.set("keyword", params.keyword);
  if (params.page) searchParams.set("page", String(params.page));
  if (params.pageSize) searchParams.set("pageSize", String(params.pageSize));
  if (params.month_end !== undefined) searchParams.set("month_end", String(params.month_end));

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

export async function monthEndBatchClose(orderIds: number[]) {
  return monthEndBatch(orderIds, "batch_close", "月底集中处理批量关闭");
}

export async function markOverdue(id: number) {
  return monthEndBatch([id], "batch_mark_overdue", "手动标记逾期");
}

export function getQueueName(role: Role): string {
  return roleQueueNames[role] || "订单队列";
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

export const roleQueueNames: Record<Role, string> = {
  registrar: "我的登记队列",
  audit_supervisor: "审核办理队列",
  review_leader: "复核归档队列",
  dispatch_customer_service: "派单客服队列",
  service_supervisor: "服务督导队列",
  city_manager: "城市经理队列",
};

export const roleDescriptions: Record<Role, string> = {
  registrar: "负责发起订单、补正被退回的订单资料",
  audit_supervisor: "负责审核登记员提交的订单，办理通过或退回",
  review_leader: "负责复核已办理的订单，归档或退回补正",
  dispatch_customer_service: "负责派发订单、跟进待派发和处理中的订单",
  service_supervisor: "负责监督服务执行中的订单，上报异常",
  city_manager: "负责统筹城市内所有订单，月底集中处理",
};
