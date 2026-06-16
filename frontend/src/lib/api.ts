export interface User {
  id: string;
  username: string;
  role: string;
  name: string;
  store?: string;
  region?: string;
}

export interface ColdchainForm {
  id: string;
  batch_no?: string;
  form_no: string;
  store: string;
  inspection_date: string;
  drug_name: string;
  drug_batch: string;
  temperature: number;
  humidity?: number;
  status: string;
  stage: string;
  current_handler: string;
  next_handler?: string;
  current_handler_name?: string;
  next_handler_name?: string;
  is_overdue: number;
  is_abnormal: number;
  abnormal_reason?: string;
  exception_note?: string;
  import_batch_id?: string;
  created_at: string;
  updated_at: string;
  deadline_at?: string;
}

export interface Attachment {
  id: string;
  form_id: string;
  file_name: string;
  file_type: string;
  file_path: string;
  category: string;
  uploaded_by: string;
  uploaded_at: string;
}

export interface ProcessRecord {
  id: string;
  form_id: string;
  action: string;
  from_status: string;
  to_status: string;
  operator: string;
  operator_role: string;
  operator_name?: string;
  remark?: string;
  created_at: string;
}

export interface AuditNote {
  id: string;
  form_id: string;
  note: string;
  author: string;
  author_role: string;
  author_name?: string;
  created_at: string;
}

export interface ExceptionReason {
  id: string;
  form_id: string;
  reason_type: string;
  description: string;
  reported_by: string;
  resolved: number;
  created_at: string;
}

export interface FormDetail extends ColdchainForm {
  attachments: Attachment[];
  process_records: ProcessRecord[];
  audit_notes: AuditNote[];
  exceptions: ExceptionReason[];
}

export interface ImportBatch {
  id: string;
  file_name: string;
  total_count: number;
  success_count: number;
  fail_count: number;
  imported_by: string;
  created_at: string;
}

export interface ImportError {
  id: string;
  batch_id: string;
  row_no: number;
  form_no?: string;
  error_reason: string;
}

export interface ApiError {
  type: string;
  message: string;
}

const BASE_URL = "http://localhost:8006/api";

function getAuthHeaders(): Record<string, string> {
  if (typeof window === "undefined") return {};
  const uid = localStorage.getItem("cc_user_id") || "";
  const role = localStorage.getItem("cc_user_role") || "";
  return {
    "X-User-ID": uid,
    "X-User-Role": role,
    "Content-Type": "application/json",
  };
}

export async function apiGet<T>(path: string): Promise<T> {
  const res = await fetch(BASE_URL + path, {
    headers: getAuthHeaders(),
  });
  const data = await res.json();
  if (!res.ok) {
    throw data as ApiError;
  }
  return data as T;
}

export async function apiPost<T>(path: string, body?: any): Promise<T> {
  const headers = getAuthHeaders();
  const isFormData = body instanceof FormData;
  if (isFormData) delete headers["Content-Type"];

  const res = await fetch(BASE_URL + path, {
    method: "POST",
    headers,
    body: isFormData ? body : JSON.stringify(body || {}),
  });
  const data = await res.json();
  if (!res.ok) {
    throw data as ApiError;
  }
  return data as T;
}

export function roleLabel(role: string): string {
  return {
    store_clerk: "门店店员",
    pharmacist: "执业药师",
    regional_manager: "区域经理",
    inspector: "冷链巡检登记员",
  }[role] || role;
}

export function statusBadge(status: string): string {
  return {
    待提交: "badge-pending",
    已退回: "badge-returned",
    重新提交: "badge-resubmit",
  }[status] || "badge-pending";
}

export function stageBadge(stage: string): string {
  return {
    待办理: "badge-pending",
    已办理: "badge-processed",
    已复核: "badge-reviewed",
    已归档: "badge-archived",
  }[stage] || "badge-pending";
}

export function getCurrentUser(): User | null {
  if (typeof window === "undefined") return null;
  const raw = localStorage.getItem("cc_user");
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function availableActions(status: string, stage: string, role: string): string[] {
  const map: Record<string, Record<string, string[]>> = {
    待办理: {
      store_clerk: status === "已退回" ? ["补正"] : [],
      pharmacist: ["退回补正", "办理"],
      inspector: (status === "待提交" || status === "重新提交")
        ? ["退回补正", "办理"]
        : status === "已退回"
        ? ["补正"]
        : [],
    },
    已办理: {
      regional_manager: ["复核"],
      inspector: ["复核"],
    },
    已复核: {
      regional_manager: ["归档"],
      inspector: ["归档"],
    },
    已归档: {
      store_clerk: [],
      pharmacist: [],
      regional_manager: [],
      inspector: [],
    },
  };
  return map[stage]?.[role] || [];
}
