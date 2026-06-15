const API_BASE = "/api";

export interface User {
  id: number;
  username: string;
  name: string;
  role: string;
}

export interface TokenResponse {
  access_token: string;
  token_type: string;
  user: User;
}

export interface InspectionOrder {
  id: number;
  order_no: string;
  equipment_name: string;
  equipment_code: string;
  location: string;
  inspection_date: string;
  inspector: string;
  status: string;
  current_handler: string;
  anomaly_type?: string;
  anomaly_description?: string;
  material_status: string;
  deadline?: string;
  version: number;
  created_by: string;
  created_at: string;
  updated_at: string;
  import_batch_no?: string;
  import_source?: string;
  is_overdue?: boolean;
}

export interface InspectionOrderDetail extends InspectionOrder {
  attachments: Attachment[];
  processing_records: ProcessingRecord[];
}

export interface Attachment {
  id: number;
  order_id: number;
  file_name: string;
  file_type: string;
  file_size: number;
  evidence_type: string;
  uploaded_by: string;
  created_at: string;
}

export interface ProcessingRecord {
  id: number;
  order_id: number;
  from_status: string;
  to_status: string;
  action: string;
  handler: string;
  remark?: string;
  anomaly_reason?: string;
  created_at: string;
}

export interface Statistics {
  pending_correction: number;
  under_review: number;
  completed: number;
  overdue: number;
  total: number;
}

export interface BatchOperationResult {
  order_id: number;
  order_no: string;
  success: boolean;
  result_message: string;
}

export interface BatchOperationResponse {
  batch_no: string;
  action: string;
  total_count: number;
  success_count: number;
  fail_count: number;
  results: BatchOperationResult[];
}

export interface ApiResponse<T> {
  items?: T[];
  total?: number;
  data?: T;
  success?: boolean;
  message?: string;
}

function getAuthToken(): string | null {
  if (typeof window !== "undefined") {
    return localStorage.getItem("token");
  }
  return null;
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const token = getAuthToken();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string>),
  };

  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  const url = `${API_BASE}${path}`;
  const response = await fetch(url, {
    ...options,
    headers,
    credentials: "include",
  });

  if (response.status === 401) {
    if (typeof window !== "undefined") {
      localStorage.removeItem("token");
      localStorage.removeItem("user");
      window.location.href = "/";
    }
    throw new Error("认证已过期，请重新登录");
  }

  if (!response.ok) {
    let errorMessage = `请求失败: ${response.status}`;
    try {
      const errorData = await response.json();
      if (errorData.detail) {
        errorMessage = errorData.detail;
      } else if (errorData.message) {
        errorMessage = errorData.message;
      }
    } catch (e) {
      // ignore parse error
    }
    throw new Error(errorMessage);
  }

  if (response.status === 204) {
    return {} as T;
  }

  return await response.json();
}

export async function login(username: string, password: string): Promise<TokenResponse> {
  return apiRequest<TokenResponse>("/auth/login", {
    method: "POST",
    body: JSON.stringify({ username, password }),
  });
}

export async function getCurrentUser(): Promise<User> {
  return apiRequest<User>("/auth/me", {
    method: "GET",
  });
}

export async function getOrders(params?: {
  status?: string;
  equipment_name?: string;
  current_handler?: string;
  skip?: number;
  limit?: number;
}): Promise<{ items: InspectionOrder[]; total: number }> {
  const queryParams = new URLSearchParams();
  if (params) {
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== "") {
        queryParams.append(key, String(value));
      }
    });
  }
  const queryString = queryParams.toString();
  return apiRequest<{ items: InspectionOrder[]; total: number }>(
    `/inspection-orders${queryString ? `?${queryString}` : ""}`
  );
}

export async function getOrderDetail(id: number): Promise<InspectionOrderDetail> {
  return apiRequest<InspectionOrderDetail>(`/inspection-orders/${id}`);
}

export async function createOrder(data: Partial<InspectionOrder>): Promise<InspectionOrder> {
  return apiRequest<InspectionOrder>("/inspection-orders", {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export async function updateOrder(
  id: number,
  data: Partial<InspectionOrder>,
  version?: number
): Promise<InspectionOrder> {
  const query = version ? `?version=${version}` : "";
  return apiRequest<InspectionOrder>(`/inspection-orders/${id}${query}`, {
    method: "PUT",
    body: JSON.stringify(data),
  });
}

export async function transitionOrder(
  id: number,
  targetStatus: string,
  options?: {
    remark?: string;
    version?: number;
    anomaly_reason?: string;
  }
): Promise<{ success: boolean; message: string; order?: InspectionOrder }> {
  const params = new URLSearchParams();
  params.append("target_status", targetStatus);
  if (options?.remark) params.append("remark", options.remark);
  if (options?.version) params.append("version", String(options.version));
  if (options?.anomaly_reason) params.append("anomaly_reason", options.anomaly_reason);

  return apiRequest<{ success: boolean; message: string; order?: InspectionOrder }>(
    `/inspection-orders/${id}/transition?${params.toString()}`,
    {
      method: "POST",
    }
  );
}

export async function batchTransition(params: {
  order_ids: number[];
  target_status: string;
  remark?: string;
  version_map?: Record<string, number>;
  anomaly_reason?: string;
}): Promise<BatchOperationResponse> {
  return apiRequest<BatchOperationResponse>("/inspection-orders/batch-transition", {
    method: "POST",
    body: JSON.stringify(params),
  });
}

export async function batchImport(
  data: any[],
  source: string = "离线台账导入"
): Promise<{
  batch: any;
  results: any[];
  orders: InspectionOrder[];
}> {
  return apiRequest<{
    batch: any;
    results: any[];
    orders: InspectionOrder[];
  }>(`/inspection-orders/batch-import?source=${encodeURIComponent(source)}`, {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export async function getStatistics(): Promise<Statistics> {
  return apiRequest<Statistics>("/statistics");
}

export async function getAuditLogs(params?: {
  order_id?: number;
  skip?: number;
  limit?: number;
}): Promise<{ items: any[]; total: number }> {
  const queryParams = new URLSearchParams();
  if (params) {
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null) {
        queryParams.append(key, String(value));
      }
    });
  }
  const queryString = queryParams.toString();
  return apiRequest<{ items: any[]; total: number }>(
    `/audit-logs${queryString ? `?${queryString}` : ""}`
  );
}

export async function getProcessingRecords(orderId?: number): Promise<any[]> {
  const query = orderId ? `?order_id=${orderId}` : "";
  return apiRequest<any[]>(`/processing-records${query}`);
}

export async function getImportBatches(params?: {
  skip?: number;
  limit?: number;
}): Promise<{ items: any[]; total: number }> {
  const queryParams = new URLSearchParams();
  if (params) {
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null) {
        queryParams.append(key, String(value));
      }
    });
  }
  const queryString = queryParams.toString();
  return apiRequest<{ items: any[]; total: number }>(
    `/import-batches${queryString ? `?${queryString}` : ""}`
  );
}

export async function getBatchOperations(params?: {
  batch_no?: string;
  skip?: number;
  limit?: number;
}): Promise<{ items: any[]; total: number }> {
  const queryParams = new URLSearchParams();
  if (params) {
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null) {
        queryParams.append(key, String(value));
      }
    });
  }
  const queryString = queryParams.toString();
  return apiRequest<{ items: any[]; total: number }>(
    `/batch-operations${queryString ? `?${queryString}` : ""}`
  );
}

export async function uploadAttachment(params: {
  order_id: number;
  file_name: string;
  file_type: string;
  file_size: number;
  file_data: string;
  evidence_type: string;
  expected_version?: number;
}): Promise<Attachment> {
  return apiRequest<Attachment>(`/inspection-orders/${params.order_id}/attachments`, {
    method: "POST",
    body: JSON.stringify({
      file_name: params.file_name,
      file_type: params.file_type,
      file_size: params.file_size,
      file_data: params.file_data,
      evidence_type: params.evidence_type,
      expected_version: params.expected_version,
    }),
  });
}

export async function getAttachments(orderId: number): Promise<Attachment[]> {
  return apiRequest<Attachment[]>(`/inspection-orders/${orderId}/attachments`);
}

export async function deleteAttachment(attachmentId: number): Promise<{ success: boolean; message: string }> {
  return apiRequest<{ success: boolean; message: string }>(`/attachments/${attachmentId}/delete`, {
    method: "POST",
  });
}
