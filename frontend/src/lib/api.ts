const API_BASE = 'http://localhost:8001/api';

export interface UserInfo {
  id: string;
  username: string;
  role: string;
  display_name: string;
}

export interface WorkOrder {
  id: string;
  order_no: string;
  merchant_name: string;
  merchant_id: string;
  order_amount: number;
  dispute_type: string;
  status: string;
  current_handler_id: string;
  current_handler_role: string;
  stage: string;
  after_sale_arbitration: string | null;
  evidence_collection: string | null;
  compensation_confirm: string | null;
  import_source: string | null;
  online_record: string | null;
  has_diff: boolean;
  diff_fields: string | null;
  deadline: string | null;
  is_overdue: boolean;
  missing_evidence: boolean;
  created_at: string;
  updated_at: string;
}

export interface DiffField {
  field: string;
  import_value: unknown;
  online_value: unknown;
}

export interface StatusFlowLog {
  id: string;
  work_order_id: string;
  from_status: string;
  to_status: string;
  operator_id: string;
  operator_name: string;
  operator_role: string;
  remark: string | null;
  created_at: string;
}

export interface AuditNote {
  id: string;
  work_order_id: string;
  note_type: string;
  content: string;
  operator_id: string;
  operator_name: string;
  created_at: string;
}

export interface VersionControl {
  id: string;
  work_order_id: string;
  version: number;
  snapshot: string;
  operator_id: string;
  created_at: string;
}

export interface StatusConflict {
  type: 'overdue' | 'missing_evidence' | 'import_diff' | 'status_loop';
  label: string;
  description: string;
  severity: 'danger' | 'warning';
  timestamp?: string;
}

export interface WorkOrderDetailResponse {
  order: WorkOrder;
  diff_fields: DiffField[];
  flow_logs: StatusFlowLog[];
  audit_notes: AuditNote[];
  versions: VersionControl[];
  status_conflicts: StatusConflict[];
}

export interface BatchImportItem {
  order_no: string;
  merchant_name: string;
  merchant_id: string;
  order_amount: number;
  dispute_type: string;
  after_sale_arbitration?: string;
  evidence_collection?: string;
  compensation_confirm?: string;
  import_source?: string;
  deadline?: string;
}

export interface BatchImportResult {
  success_count: number;
  fail_count: number;
  errors: { order_no: string; reason: string }[];
  diff_orders: WorkOrder[];
}

export interface ListQueryParams {
  role?: string;
  handler_id?: string;
  status?: string;
  stage?: string;
  keyword?: string;
}

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${url}`, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  const data = await res.json();
  if (!data.success) {
    throw new Error(data.error || '请求失败');
  }
  return data.data as T;
}

export async function login(username: string, password: string) {
  const res = await request<{ user: UserInfo; token: string }>('/login', {
    method: 'POST',
    body: JSON.stringify({ username, password }),
  });
  return res;
}

export async function listWorkOrders(params?: ListQueryParams) {
  const searchParams = new URLSearchParams();
  if (params) {
    Object.entries(params).forEach(([key, value]) => {
      if (value) searchParams.append(key, value);
    });
  }
  const query = searchParams.toString();
  return request<WorkOrder[]>(`/work-orders${query ? `?${query}` : ''}`);
}

export async function getWorkOrder(id: string) {
  return request<WorkOrderDetailResponse>(`/work-orders/${id}`);
}

export async function transitionStatus(
  id: string,
  toStatus: string,
  operatorId: string,
  remark?: string
) {
  return request<{
    new_status: string;
    new_stage: string;
    next_handler_id: string;
    next_handler_name: string;
    next_handler_role: string;
  }>(
    `/work-orders/${id}/transition`,
    {
      method: 'POST',
      body: JSON.stringify({
        work_order_id: id,
        to_status: toStatus,
        operator_id: operatorId,
        remark,
      }),
    }
  );
}

export async function batchImport(items: BatchImportItem[], operatorId: string) {
  return request<BatchImportResult>('/work-orders/batch-import', {
    method: 'POST',
    body: JSON.stringify({ items, operator_id: operatorId }),
  });
}

export async function addAuditNote(
  id: string,
  noteType: string,
  content: string,
  operatorId: string
) {
  return request<{ id: string }>(`/work-orders/${id}/audit-notes`, {
    method: 'POST',
    body: JSON.stringify({
      note_type: noteType,
      content,
      operator_id: operatorId,
    }),
  });
}

export async function getFlowLogs(id: string) {
  return request<StatusFlowLog[]>(`/work-orders/${id}/flow-logs`);
}

export async function getAuditNotes(id: string) {
  return request<AuditNote[]>(`/work-orders/${id}/audit-notes`);
}

export async function getVersions(id: string) {
  return request<VersionControl[]>(`/work-orders/${id}/versions`);
}

export async function updateEvidence(
  id: string,
  data: {
    after_sale_arbitration?: string;
    evidence_collection?: string;
    compensation_confirm?: string;
    operator_id: string;
    remark?: string;
  }
) {
  return request<{
    missing_evidence: boolean;
    version: number;
    note_id: string;
  }>(`/work-orders/${id}/update-evidence`, {
    method: 'POST',
    body: JSON.stringify({
      work_order_id: id,
      ...data,
    }),
  });
}

export async function approveWorkOrder(
  id: string,
  operatorId: string,
  remark?: string
) {
  return request<{
    new_status: string;
    new_stage: string;
    next_handler_id: string;
    next_handler_name: string;
    next_handler_role: string;
  }>(`/work-orders/${id}/approve`, {
    method: 'POST',
    body: JSON.stringify({
      work_order_id: id,
      operator_id: operatorId,
      remark,
    }),
  });
}

export async function archiveWorkOrder(
  id: string,
  operatorId: string,
  remark?: string
) {
  return request<{
    new_status: string;
    new_stage: string;
    archived: boolean;
    version: number;
  }>(`/work-orders/${id}/archive`, {
    method: 'POST',
    body: JSON.stringify({
      work_order_id: id,
      operator_id: operatorId,
      remark,
    }),
  });
}

export function getStoredUser(): UserInfo | null {
  if (typeof window === 'undefined') return null;
  const raw = localStorage.getItem('b2b_user');
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function setStoredUser(user: UserInfo) {
  localStorage.setItem('b2b_user', JSON.stringify(user));
}

export function clearStoredUser() {
  localStorage.removeItem('b2b_user');
}

export const statusLabelMap: Record<string, string> = {
  pending_submit: '待提交',
  returned: '已退回',
  resubmitted: '重新提交',
  approved: '审核通过',
  archived: '已归档',
};

export const stageLabelMap: Record<string, string> = {
  correction: '补正',
  processing: '办理',
  archiving: '归档',
};

export const roleLabelMap: Record<string, string> = {
  registrar: '仲裁登记员',
  supervisor: '仲裁审核主管',
  reviewer: 'B2B复核负责人',
};
