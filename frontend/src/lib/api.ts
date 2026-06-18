const API_BASE = "/api/clue";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: { "Content-Type": "application/json" },
    ...init,
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(text);
  }
  return res.json();
}

export interface User {
  id: string;
  username: string;
  display_name: string;
  role: string;
  created_at: string;
}

export interface ClueForm {
  id: string;
  form_number: string;
  clue_source: string;
  clue_content: string;
  clue_type: string;
  involved_person: string;
  involved_location: string;
  status: string;
  status_display: string;
  current_handler_id: string | null;
  current_handler_name: string | null;
  version: number;
  correction_note: string;
  batch_id: string;
  created_at: string;
  updated_at: string;
}

export interface AuditRecord {
  id: string;
  form_id: string;
  form_number: string;
  operator_id: string | null;
  operator_name: string | null;
  action: string;
  from_status: string;
  to_status: string;
  remark: string;
  batch_id: string;
  created_at: string;
}

export interface BatchItem {
  id: string;
  form_number: string;
  form_id: string | null;
  operator_id: string | null;
  operator_name: string | null;
  success: boolean;
  error_reason: string;
  version: number;
  audit_remark: string;
  from_status: string;
  to_status: string;
  created_at: string;
}

export interface BatchResult {
  id: string;
  batch_id: string;
  operation: string;
  operation_display: string;
  operator_id: string | null;
  operator_name: string | null;
  total_count: number;
  success_count: number;
  fail_count: number;
  remark: string;
  items: BatchItem[];
  created_at: string;
}

export const api = {
  getUsers: () => request<User[]>("/users"),
  getUser: (id: string) => request<User>(`/users/${id}`),

  getForms: (params?: { role?: string; status?: string; batch_id?: string }) => {
    const qs = new URLSearchParams();
    if (params?.role) qs.set("role", params.role);
    if (params?.status) qs.set("status", params.status);
    if (params?.batch_id) qs.set("batch_id", params.batch_id);
    const query = qs.toString();
    return request<ClueForm[]>(`/forms${query ? `?${query}` : ""}`);
  },
  getForm: (id: string) => request<ClueForm>(`/forms/${id}`),
  createForm: (data: Partial<ClueForm>) =>
    request<ClueForm>("/forms", { method: "POST", body: JSON.stringify(data) }),

  batchImport: (items: Partial<ClueForm>[], operatorId: string) =>
    request<BatchResult>("/forms/batch-import", {
      method: "POST",
      body: JSON.stringify({ items, operator_id: operatorId }),
    }),

  transition: (formId: string, action: string, operatorId: string, remark = "") =>
    request<ClueForm>("/forms/transition", {
      method: "POST",
      body: JSON.stringify({ form_id: formId, action, operator_id: operatorId, remark }),
    }),

  batchTransition: (formIds: string[], action: string, operatorId: string, remark = "") =>
    request<BatchResult>("/forms/batch-transition", {
      method: "POST",
      body: JSON.stringify({ form_ids: formIds, action, operator_id: operatorId, remark }),
    }),

  getFormAuditTrail: (formId: string) =>
    request<AuditRecord[]>(`/forms/${formId}/audit-trail`),

  getAuditTrail: (params?: { batch_id?: string; form_number?: string }) => {
    const qs = new URLSearchParams();
    if (params?.batch_id) qs.set("batch_id", params.batch_id);
    if (params?.form_number) qs.set("form_number", params.form_number);
    const query = qs.toString();
    return request<AuditRecord[]>(`/audit-trail${query ? `?${query}` : ""}`);
  },

  getBatchResults: (batchId?: string) => {
    const qs = new URLSearchParams();
    if (batchId) qs.set("batch_id", batchId);
    const query = qs.toString();
    return request<BatchResult[]>(`/batch-results${query ? `?${query}` : ""}`);
  },
  getBatchResult: (batchId: string) =>
    request<BatchResult>(`/batch-results/${batchId}`),
};
