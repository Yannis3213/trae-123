const API_BASE_URL = "http://localhost:8003/api";

export interface User {
  id: number;
  username: string;
  name: string;
  role: string;
}

export interface SettlementRecord {
  id: number;
  record_no: string;
  settlement_date: string;
  amount: number;
  currency: string;
  payer: string;
  bank: string;
  bank_reference_no: string | null;
  status: string;
  status_text: string;
  batch_id: number | null;
  batch_no: string | null;
  has_difference: number;
  ever_had_difference: number;
  difference_fields: string[] | null;
  evidence_description: string | null;
  exception_reason: string | null;
  import_source_data: Record<string, any> | null;
  online_verified_data: Record<string, any> | null;
  created_by: number;
  created_by_name: string;
  created_at: string;
  updated_at: string;
  verified_by: number | null;
  verified_at: string | null;
  archived_by: number | null;
  archived_at: string | null;
}

export interface AuditTrail {
  id: number;
  record_id: number;
  action: string;
  from_status: string | null;
  to_status: string | null;
  operator_id: number;
  operator_name: string;
  operator_role: string;
  remark: string | null;
  evidence: string | null;
  exception_reason: string | null;
  created_at: string;
}

export interface Correction {
  id: number;
  record_id: number;
  correction_type: string;
  field_name: string | null;
  old_value: string | null;
  new_value: string | null;
  reason: string;
  operator_id: number;
  operator_name: string;
  created_at: string;
}

export interface BatchImport {
  id: number;
  batch_no: string;
  file_name: string;
  total_count: number;
  success_count: number;
  fail_count: number;
  imported_by: number;
  imported_by_name: string;
  imported_at: string;
}

function getUserId(): string | null {
  if (typeof window !== "undefined") {
    return localStorage.getItem("userId");
  }
  return null;
}

async function request<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const userId = getUserId();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string>),
  };

  if (userId) {
    headers["x-user-id"] = userId;
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers,
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({ error: "请求失败" }));
    throw new Error(error.error || `HTTP ${response.status}`);
  }

  return response.json();
}

export const api = {
  login: (username: string): Promise<User> =>
    request<User>("/login", {
      method: "POST",
      body: JSON.stringify({ username }),
    }),

  getCurrentUser: (): Promise<User> => request<User>("/current-user"),

  getRecords: (params?: {
    status?: string;
    has_difference?: number;
    ever_had_difference?: number;
    diff_pending?: number;
    page?: number;
    page_size?: number;
  }): Promise<{ total: number; page: number; page_size: number; records: SettlementRecord[] }> => {
    const query = new URLSearchParams();
    if (params?.status) query.set("status", params.status);
    if (params?.has_difference !== undefined)
      query.set("has_difference", String(params.has_difference));
    if (params?.ever_had_difference !== undefined)
      query.set("ever_had_difference", String(params.ever_had_difference));
    if (params?.diff_pending !== undefined)
      query.set("diff_pending", String(params.diff_pending));
    if (params?.page) query.set("page", String(params.page));
    if (params?.page_size) query.set("page_size", String(params.page_size));
    const queryStr = query.toString();
    return request<{ total: number; page: number; page_size: number; records: SettlementRecord[] }>(
      `/records${queryStr ? `?${queryStr}` : ""}`
    );
  },

  getRecordStats: (): Promise<{
    total: number;
    draft: number;
    pending_review: number;
    archived: number;
    ever_diff_count: number;
    difference_count: number;
    diff_pending_count: number;
    has_difference: number;
    total_amount: number;
    draft_amount: number;
    pending_review_amount: number;
    archived_amount: number;
  }> => request("/records/stats"),

  getRecordDetail: (
    id: number
  ): Promise<{ record: SettlementRecord; audit_trails: AuditTrail[]; corrections: Correction[] }> =>
    request(`/records/${id}`),

  createRecord: (data: Record<string, any>): Promise<SettlementRecord> =>
    request<SettlementRecord>("/records", {
      method: "POST",
      body: JSON.stringify(data),
    }),

  updateRecord: (id: number, data: Record<string, any>): Promise<SettlementRecord> =>
    request<SettlementRecord>(`/records/${id}`, {
      method: "PUT",
      body: JSON.stringify(data),
    }),

  submitRecord: (
    id: number,
    data?: { remark?: string; evidence?: string }
  ): Promise<SettlementRecord> =>
    request<SettlementRecord>(`/records/${id}/submit`, {
      method: "POST",
      body: JSON.stringify(data || {}),
    }),

  verifyRecord: (
    id: number,
    data: {
      passed: boolean;
      remark?: string;
      evidence?: string;
      exception_reason?: string;
      online_verified_data?: Record<string, any>;
      difference_fields?: string[];
    }
  ): Promise<SettlementRecord> =>
    request<SettlementRecord>(`/records/${id}/verify`, {
      method: "POST",
      body: JSON.stringify(data),
    }),

  archiveRecord: (
    id: number,
    data?: { remark?: string; evidence?: string }
  ): Promise<SettlementRecord> =>
    request<SettlementRecord>(`/records/${id}/archive`, {
      method: "POST",
      body: JSON.stringify(data || {}),
    }),

  correctRecord: (
    id: number,
    data: { corrections: Array<{ field: string; old_value: any; new_value: any }>; reason: string }
  ): Promise<SettlementRecord> =>
    request<SettlementRecord>(`/records/${id}/correct`, {
      method: "POST",
      body: JSON.stringify(data),
    }),

  getAuditTrails: (recordId: number): Promise<AuditTrail[]> =>
    request<AuditTrail[]>(`/records/${recordId}/audit-trails`),

  getBatches: (): Promise<BatchImport[]> => request<BatchImport[]>("/batches"),

  getBatchDetail: (
    id: number
  ): Promise<{ batch: BatchImport; records: SettlementRecord[] }> =>
    request(`/batches/${id}`),

  getBatchRecords: (id: number): Promise<SettlementRecord[]> =>
    request<SettlementRecord[]>(`/batches/${id}/records`),

  batchImport: async (file: File): Promise<any> => {
    const formData = new FormData();
    formData.append("file", file);

    const userId = getUserId();
    const headers: Record<string, string> = {};
    if (userId) {
      headers["x-user-id"] = userId;
    }

    const response = await fetch(`${API_BASE_URL}/batch-import`, {
      method: "POST",
      body: formData,
      headers,
    });

    if (!response.ok) {
      const error = await response.json().catch(() => ({ error: "请求失败" }));
      throw new Error(error.error || `HTTP ${response.status}`);
    }

    return response.json();
  },

  getAllAuditTrails: (params?: {
    record_id?: number;
    page?: number;
    page_size?: number;
  }): Promise<{ total: number; page: number; page_size: number; trails: (AuditTrail & { record_no: string })[] }> => {
    const query = new URLSearchParams();
    if (params?.record_id) query.set("record_id", String(params.record_id));
    if (params?.page) query.set("page", String(params.page));
    if (params?.page_size) query.set("page_size", String(params.page_size));
    const queryStr = query.toString();
    return request(`/audit-trails${queryStr ? `?${queryStr}` : ""}`);
  },
};

export const roleMap: Record<string, string> = {
  salesman: "外贸业务员",
  docs_supervisor: "单证主管",
  business_manager: "业务经理",
};

export const statusMap: Record<string, string> = {
  draft: "草稿",
  pending_review: "待复核",
  archived: "已归档",
};

export const statusColorMap: Record<string, string> = {
  draft: "#f59e0b",
  pending_review: "#3b82f6",
  archived: "#10b981",
};
