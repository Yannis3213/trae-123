const API_BASE = "http://localhost:8007/api";

export interface ApiResponse<T = any> {
  code: number;
  message: string;
  data?: T;
}

export interface User {
  id: number;
  username: string;
  name: string;
  role: string;
  roleName: string;
}

export interface KnowledgeRevision {
  id: number;
  revision_no: string;
  title: string;
  category: string;
  description: string;
  status: string;
  source: string;
  batch_no?: string;
  current_handler: string;
  version: number;
  priority: string;
  deadline?: string;
  is_overdue: boolean;
  feedback_content?: string;
  feedback_by?: string;
  feedback_at?: string;
  feedback_evidence?: string;
  revision_content?: string;
  revision_by?: string;
  revision_at?: string;
  revision_evidence?: string;
  confirm_remark?: string;
  confirm_by?: string;
  confirm_at?: string;
  last_opinion?: string;
  last_operator?: string;
  last_operate_at?: string;
  exception_reason?: string;
  created_at: string;
  updated_at: string;
}

export interface ProcessingRecord {
  id: number;
  revision_id: number;
  action: string;
  from_status: string;
  to_status: string;
  operator: string;
  operator_name: string;
  opinion: string;
  evidence: string;
  version: number;
  ip_address: string;
  created_at: string;
}

export interface Attachment {
  id: number;
  revision_id: number;
  file_name: string;
  file_size: number;
  file_type: string;
  file_url: string;
  attach_type: string;
  uploaded_by: string;
  uploaded_at: string;
}

export interface AuditLog {
  id: number;
  revision_id?: number;
  batch_no?: string;
  audit_type: string;
  operator: string;
  operator_name: string;
  action: string;
  detail: string;
  ip_address: string;
  success: boolean;
  fail_reason?: string;
  created_at: string;
}

export interface BatchImport {
  id: number;
  batch_no: string;
  source: string;
  total_count: number;
  success_count: number;
  fail_count: number;
  status: string;
  imported_by: string;
  imported_at?: string;
  file_name: string;
  remark?: string;
  diff_summary?: string;
  created_at: string;
}

export interface BatchImportItem {
  id: number;
  batch_id: number;
  batch_no: string;
  line_no: number;
  revision_no: string;
  title: string;
  category: string;
  description: string;
  status: string;
  success: boolean;
  fail_reason?: string;
  is_duplicate: boolean;
  is_conflict: boolean;
  conflict_detail?: string;
  revision_id?: number;
  processed: boolean;
  retried: boolean;
  retry_count: number;
  created_at: string;
}

export interface BatchOperation {
  id: number;
  batch_no: string;
  operation_type: string;
  target_status?: string;
  total_count: number;
  success_count: number;
  fail_count: number;
  operator: string;
  operator_name: string;
  remark?: string;
  status: string;
  created_at: string;
}

export interface RevisionListResponse {
  list: KnowledgeRevision[];
  total: number;
  page: number;
  pageSize: number;
  stats: {
    pending: number;
    processing: number;
    closed: number;
    total: number;
  };
}

export interface RevisionDetailResponse {
  revision: KnowledgeRevision;
  records: ProcessingRecord[];
  attachments: Attachment[];
  auditLogs: AuditLog[];
  nextStatuses: string[];
  canOperate: boolean;
  isHandler: boolean;
}

function getToken(): string | null {
  if (typeof document !== "undefined") {
    return localStorage.getItem("token");
  }
  return null;
}

export function setToken(token: string) {
  if (typeof document !== "undefined") {
    localStorage.setItem("token", token);
  }
}

export function clearToken() {
  if (typeof document !== "undefined") {
    localStorage.removeItem("token");
  }
}

export async function apiRequest<T = any>(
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

  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  const data = await response.json();
  return data as ApiResponse<T>;
}

export async function login(username: string, password: string) {
  return apiRequest<{ token: string; user: User }>("/login", {
    method: "POST",
    body: JSON.stringify({ username, password }),
  });
}

export async function getUserInfo() {
  return apiRequest<User>("/user/info");
}

export async function getRevisionList(params: {
  status?: string;
  group?: string;
  category?: string;
  keyword?: string;
  page?: number;
  page_size?: number;
} = {}) {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== "") {
      query.append(k, String(v));
    }
  });
  return apiRequest<RevisionListResponse>(`/revisions?${query.toString()}`);
}

export async function getRevisionDetail(id: number) {
  return apiRequest<RevisionDetailResponse>(`/revisions/${id}`);
}

export async function createRevision(data: {
  title: string;
  category?: string;
  description?: string;
  priority?: string;
}) {
  return apiRequest<KnowledgeRevision>("/revisions", {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export async function dispatchRevision(id: number, data: {
  version: number;
  opinion?: string;
  handler: string;
}) {
  return apiRequest<KnowledgeRevision>(`/revisions/${id}/dispatch`, {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export async function submitFeedback(id: number, data: {
  version: number;
  opinion?: string;
  evidence?: string;
  content?: string;
}) {
  return apiRequest<KnowledgeRevision>(`/revisions/${id}/submit-feedback`, {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export async function submitRevision(id: number, data: {
  version: number;
  opinion?: string;
  evidence?: string;
  content?: string;
}) {
  return apiRequest<KnowledgeRevision>(`/revisions/${id}/submit-revision`, {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export async function confirmRevision(id: number, data: {
  version: number;
  opinion?: string;
}) {
  return apiRequest<KnowledgeRevision>(`/revisions/${id}/confirm`, {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export async function returnRevision(id: number, data: {
  version: number;
  opinion: string;
  evidence?: string;
}) {
  return apiRequest<KnowledgeRevision>(`/revisions/${id}/return`, {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export async function supplementField(id: number, data: {
  version: number;
  opinion: string;
  evidence?: string;
  content?: string;
  field: string;
}) {
  return apiRequest<KnowledgeRevision>(`/revisions/${id}/supplement`, {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export async function getBatchList() {
  return apiRequest<{ imports: BatchImport[]; operations: BatchOperation[] }>("/batch");
}

export async function getBatchDetail(batchNo: string) {
  return apiRequest<any>(`/batch/${batchNo}`);
}

export async function batchImport(data: {
  source: string;
  items: Array<{
    revision_no?: string;
    title: string;
    category?: string;
    description?: string;
    status?: string;
  }>;
  remark?: string;
}) {
  return apiRequest<any>("/batch/import", {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export async function batchUpdate(data: {
  ids: number[];
  action: string;
  opinion?: string;
  handler?: string;
}) {
  return apiRequest<any>("/batch/update", {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export async function retryBatchItem(itemId: number) {
  return apiRequest<any>(`/batch/items/${itemId}/retry`, {
    method: "POST",
  });
}

export async function getExceptionLogs() {
  return apiRequest<any[]>("/exceptions");
}

export const statusNames: Record<string, string> = {
  pending_dispatch: "待派发",
  feedback_pending: "知识库反馈待处理",
  feedback_done: "知识库反馈完成",
  revision_pending: "内容修订待处理",
  revision_done: "内容修订完成",
  confirm_pending: "发布确认待处理",
  closed: "已关闭",
  returned: "已退回",
  overdue: "已逾期",
};

export const statusColors: Record<string, string> = {
  pending_dispatch: "#faad14",
  feedback_pending: "#1890ff",
  feedback_done: "#52c41a",
  revision_pending: "#1890ff",
  revision_done: "#52c41a",
  confirm_pending: "#722ed1",
  closed: "#8c8c8c",
  returned: "#f5222d",
  overdue: "#fa8c16",
};

export const roleNames: Record<string, string> = {
  customer_service: "客服坐席",
  quality_supervisor: "质检主管",
  service_manager: "客服经理",
};

export const actionNames: Record<string, string> = {
  create: "创建",
  dispatch: "派发",
  feedback_submit: "提交反馈",
  feedback_supplement: "补正反馈",
  revision_submit: "提交修订",
  revision_supplement: "补正修订",
  confirm: "确认发布",
  return: "退回",
  close: "关闭",
  reopen: "重新打开",
  batch_import: "批量导入",
  batch_update: "批量变更",
  update_supplement: "缺项补正",
};

export const groupNames: Record<string, string> = {
  pending: "待派发",
  processing: "处理中",
  closed: "已关闭",
};
