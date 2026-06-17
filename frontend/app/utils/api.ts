const BASE_URL = "http://localhost:8008";

function getToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem("token");
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string>),
  };
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  const res = await fetch(`${BASE_URL}${path}`, {
    ...options,
    headers,
  });

  if (res.status === 401) {
    if (typeof window !== "undefined") {
      localStorage.removeItem("token");
      localStorage.removeItem("user");
      window.location.href = "/login";
    }
    throw new Error("Unauthorized");
  }

  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || body.message || `Request failed: ${res.status}`);
  }

  return res.json();
}

export interface LoginRequest {
  username: string;
  password: string;
}

export interface User {
  id: number;
  username: string;
  display_name: string;
  role: string;
}

export interface LoginResponse {
  token: string;
  user: User;
}

export function login(data: LoginRequest): Promise<LoginResponse> {
  return request<LoginResponse>("/api/login", {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export function getMe(): Promise<User> {
  return request<User>("/api/me");
}

export interface Order {
  id: number;
  order_no: string;
  delivery_date: string;
  route_name: string;
  driver_name: string;
  vehicle_no: string;
  departure_temp: number;
  arrival_temp: number;
  temperature_ok: boolean;
  station_name: string;
  station_leader: string;
  sign_status: string;
  exception_type: string;
  exception_remark: string;
  status: string;
  current_handler: string;
  current_role: string;
  version: number;
  audit_remark: string;
  created_at: string;
  updated_at: string;
}

export interface OrderListResponse {
  list: Order[];
  total: number;
  page: number;
  pageSize: number;
}

export interface OrderFilters {
  status?: string;
  exceptionType?: string;
  startDate?: string;
  endDate?: string;
  handler?: string;
  keyword?: string;
  page?: number;
  pageSize?: number;
}

export function getOrders(filters: OrderFilters = {}): Promise<OrderListResponse> {
  const params = new URLSearchParams();
  if (filters.status) params.set("status", filters.status);
  if (filters.exceptionType) params.set("exceptionType", filters.exceptionType);
  if (filters.startDate) params.set("startDate", filters.startDate);
  if (filters.endDate) params.set("endDate", filters.endDate);
  if (filters.handler) params.set("handler", filters.handler);
  if (filters.keyword) params.set("keyword", filters.keyword);
  if (filters.page) params.set("page", String(filters.page));
  if (filters.pageSize) params.set("pageSize", String(filters.pageSize));
  const qs = params.toString();
  return request<OrderListResponse>(`/api/orders${qs ? `?${qs}` : ""}`);
}

export interface OrderDetailResponse {
  order: Order;
  audit_logs: AuditLog[];
}

export function getOrder(id: number): Promise<OrderDetailResponse> {
  return request<OrderDetailResponse>(`/api/orders/${id}`);
}

export function createOrder(data: Partial<Order>): Promise<Order> {
  return request<Order>("/api/orders", {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export function updateOrder(id: number, data: Partial<Order>): Promise<{ message: string }> {
  return request<{ message: string }>(`/api/orders/${id}`, {
    method: "PUT",
    body: JSON.stringify(data),
  });
}

export function changeOrderStatus(
  id: number,
  data: { to_status: string; reason?: string }
): Promise<{ message: string; from_status: string; to_status: string; version: number }> {
  return request(`/api/orders/${id}/status`, {
    method: "PUT",
    body: JSON.stringify(data),
  });
}

export function exportOrders(filters: OrderFilters = {}): Promise<{ data: Order[]; total: number }> {
  const params = new URLSearchParams();
  if (filters.status) params.set("status", filters.status);
  if (filters.exceptionType) params.set("exceptionType", filters.exceptionType);
  if (filters.startDate) params.set("startDate", filters.startDate);
  if (filters.endDate) params.set("endDate", filters.endDate);
  if (filters.handler) params.set("handler", filters.handler);
  if (filters.keyword) params.set("keyword", filters.keyword);
  const qs = params.toString();
  return request(`/api/orders/export${qs ? `?${qs}` : ""}`);
}

export interface BatchImportRequest {
  orders: Partial<Order>[];
  operator: string;
  operator_role: string;
}

export interface BatchDetail {
  id: number;
  batch_id: number;
  order_no: string;
  import_type: string;
  status: string;
  error_message: string;
  retry_count: number;
  original_data?: string;
  created_at: string;
}

export interface RetryRecord {
  id: number;
  import_detail_id: number;
  batch_id: number;
  order_no: string;
  result: string;
  error_message: string;
  import_type: string;
  from_status: string;
  to_status: string;
  operator: string;
  operator_role: string;
  original_data: string;
  audit_log_id: number;
  created_at: string;
}

export interface RetryResponse {
  result: string;
  detail: BatchDetail;
  batch: Batch;
  retry_record: RetryRecord;
}

export interface TraceEvent {
  event_source: "import_retry" | "audit";
  id: number;
  order_no: string;
  action: string;
  import_type?: string;
  result?: string;
  from_status: string;
  to_status: string;
  operator: string;
  operator_role: string;
  reason?: string;
  error_message?: string;
  fail_reason?: string;
  detail?: string;
  original_data?: string;
  batch_id?: number;
  import_detail_id?: number;
  audit_log_id?: number;
  retry_record_id?: number;
  created_at: string;
}

export interface OrderTraceTimeline {
  order_no: string;
  batch_id?: number;
  batch_no?: string;
  total: number;
  events: TraceEvent[];
}

export interface BatchOrderTrace {
  order_no: string;
  total: number;
  events: TraceEvent[];
}

export interface BatchTraceTimeline {
  batch_id: number;
  batch_no: string;
  timeline: BatchOrderTrace[];
  total_events: number;
}

export interface Batch {
  id: number;
  batch_no: string;
  total_count: number;
  success_count: number;
  fail_count: number;
  new_count: number;
  override_count: number;
  conflict_count: number;
  status: string;
  operator: string;
  created_at: string;
  details?: BatchDetail[];
}

export interface BatchListResponse {
  list: Batch[];
  total: number;
  page: number;
  pageSize: number;
}

export interface BatchImportResponse {
  batch: Batch;
  details: BatchDetail[];
}

export function batchImport(data: BatchImportRequest): Promise<BatchImportResponse> {
  return request<BatchImportResponse>("/api/batch/import", {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export function getBatches(page = 1, pageSize = 10): Promise<BatchListResponse> {
  return request<BatchListResponse>(`/api/batch?page=${page}&pageSize=${pageSize}`);
}

export interface BatchDetailResponse {
  batch: Batch;
  details: BatchDetail[];
}

export function getBatch(batchId: number): Promise<BatchDetailResponse> {
  return request<BatchDetailResponse>(`/api/batch/${batchId}`);
}

export function retryDetail(
  detailId: number,
  data: { operator: string; operator_role: string }
): Promise<RetryResponse> {
  return request<RetryResponse>(`/api/batch/retry/${detailId}`, {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export function getRetryRecordsByOrder(orderNo: string): Promise<{ list: RetryRecord[] }> {
  return request<{ list: RetryRecord[] }>(`/api/orders/${orderNo}/retries`);
}

export function getRetryRecordsByBatch(batchId: number): Promise<{ list: RetryRecord[] }> {
  return request<{ list: RetryRecord[] }>(`/api/batch/${batchId}/retries`);
}

export function getOrderTraceTimeline(orderNo: string): Promise<OrderTraceTimeline> {
  return request<OrderTraceTimeline>(`/api/orders/${orderNo}/trace`);
}

export function getBatchTraceTimeline(batchId: number): Promise<BatchTraceTimeline> {
  return request<BatchTraceTimeline>(`/api/batch/${batchId}/trace`);
}

export interface AuditLog {
  id: number;
  order_no: string;
  action: string;
  from_status: string;
  to_status: string;
  operator: string;
  operator_role: string;
  reason: string;
  fail_reason: string;
  created_at: string;
}

export interface AuditListResponse {
  list: AuditLog[];
  total: number;
  page: number;
  pageSize: number;
}

export interface AuditFilters {
  orderNo?: string;
  action?: string;
  operator?: string;
  startDate?: string;
  endDate?: string;
  page?: number;
  pageSize?: number;
}

export function getAuditLogs(filters: AuditFilters = {}): Promise<AuditListResponse> {
  const params = new URLSearchParams();
  if (filters.orderNo) params.set("orderNo", filters.orderNo);
  if (filters.action) params.set("action", filters.action);
  if (filters.operator) params.set("operator", filters.operator);
  if (filters.startDate) params.set("startDate", filters.startDate);
  if (filters.endDate) params.set("endDate", filters.endDate);
  if (filters.page) params.set("page", String(filters.page));
  if (filters.pageSize) params.set("pageSize", String(filters.pageSize));
  const qs = params.toString();
  return request<AuditListResponse>(`/api/audit${qs ? `?${qs}` : ""}`);
}

export function seedData(): Promise<{ message: string; user_count: number; order_count: number; audit_count: number }> {
  return request("/api/seed", { method: "POST" });
}
