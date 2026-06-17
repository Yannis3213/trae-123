export interface User {
  id: number;
  username: string;
  name: string;
  role: string;
}

export interface Complaint {
  id: number;
  complaint_no: string;
  batch_no: string;
  source: string;
  guest_name: string;
  room_no: string;
  hotel_name: string;
  complaint_content: string;
  complaint_time: string;
  current_phase: string;
  status: string;
  has_exception: boolean;
  exception_type: string;
  exception_reason: string;
  is_overdue: boolean;
  remedy_deadline: string;
  remedy_content: string;
  remedy_completed_at: string | null;
  manager_review: string;
  review_completed_at: string | null;
  archive_completed_at: string | null;
  registrar_id: number | null;
  auditor_id: number | null;
  reviewer_id: number | null;
  current_role: string;
  required_actions: string[];
  created_at: string;
  updated_at: string;
}

export interface Attachment {
  id: number;
  complaint_id: number;
  file_name: string;
  file_type: string;
  phase: string;
  uploaded_by: number;
  file_size: number;
  created_at: string;
}

export interface Ledger {
  id: number;
  complaint_id: number;
  complaint_no: string;
  batch_no: string;
  source: string;
  action_type: string;
  from_status: string;
  to_status: string;
  from_phase: string;
  to_phase: string;
  operator_id: number;
  operator_name: string;
  operator_role: string;
  remark: string;
  exception_type: string;
  exception_reason: string;
  original_data: string;
  diff_data: string;
  duplicate_of: string;
  created_at: string;
}

export interface ImportBatch {
  id: number;
  batch_no: string;
  source: string;
  file_name: string;
  total_count: number;
  success_count: number;
  exception_count: number;
  duplicate_count: number;
  diff_count: number;
  imported_by: number;
  imported_by_name: string;
  status: string;
  created_at: string;
  updated_at: string;
}

export interface ImportRecord {
  id: number;
  batch_id: number;
  batch_no: string;
  complaint_id: number;
  complaint_no: string;
  row_index: number;
  is_success: boolean;
  is_exception: boolean;
  is_duplicate: boolean;
  is_diff: boolean;
  duplicate_of: string;
  exception_type: string;
  exception_reason: string;
  original_data: string;
  diff_data: string;
  created_at: string;
}

const BASE_URL = '/api';

function getToken(): string {
  return localStorage.getItem('token') || '';
}

function setToken(token: string) {
  localStorage.setItem('token', token);
}

function clearAuth() {
  localStorage.removeItem('token');
  localStorage.removeItem('user');
}

export function getCurrentUser(): User | null {
  const raw = localStorage.getItem('user');
  return raw ? (JSON.parse(raw) as User) : null;
}

export function setCurrentUser(user: User) {
  localStorage.setItem('user', JSON.stringify(user));
}

async function request<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string>),
  };
  const token = getToken();
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const res = await fetch(BASE_URL + path, {
    ...options,
    headers,
  });

  if (res.status === 401) {
    clearAuth();
    window.location.href = '/login';
    throw new Error('未授权');
  }

  const data = await res.json();

  if (!res.ok) {
    const err = new Error(data.error || '请求失败');
    (err as any).details = data;
    throw err;
  }

  return data as T;
}

export async function login(username: string, password: string) {
  const res = await request<{ token: string; user: User }>('/login', {
    method: 'POST',
    body: JSON.stringify({ username, password }),
  });
  setToken(res.token);
  setCurrentUser(res.user);
  return res;
}

export function logout() {
  clearAuth();
}

export async function getMe() {
  return request<User>('/me');
}

export async function listComplaints(params?: {
  status?: string;
  has_exception?: string;
  batch_no?: string;
}) {
  const qs = new URLSearchParams();
  if (params?.status) qs.set('status', params.status);
  if (params?.has_exception) qs.set('has_exception', params.has_exception);
  if (params?.batch_no) qs.set('batch_no', params.batch_no);
  const q = qs.toString();
  return request<{ data: Complaint[]; current_role: string }>(
    '/complaints' + (q ? `?${q}` : '')
  );
}

export async function getComplaint(id: number) {
  return request<{
    complaint: Complaint;
    attachments: Attachment[];
    ledgers: Ledger[];
  }>(`/complaints/${id}`);
}

export async function signComplaint(id: number) {
  return request<{ message: string; complaint: Complaint }>(
    `/complaints/${id}/sign`,
    { method: 'POST' }
  );
}

export async function returnComplaint(id: number, reason: string) {
  return request<{ message: string; complaint: Complaint }>(
    `/complaints/${id}/return`,
    { method: 'POST', body: JSON.stringify({ reason }) }
  );
}

export async function handleComplaint(id: number, remedy_content: string) {
  return request<{ message: string; complaint: Complaint }>(
    `/complaints/${id}/handle`,
    { method: 'POST', body: JSON.stringify({ remedy_content }) }
  );
}

export async function reviewComplaint(id: number, manager_review: string) {
  return request<{ message: string; complaint: Complaint }>(
    `/complaints/${id}/review`,
    { method: 'POST', body: JSON.stringify({ manager_review }) }
  );
}

export async function archiveComplaint(id: number) {
  return request<{ message: string; complaint: Complaint }>(
    `/complaints/${id}/archive`,
    { method: 'POST' }
  );
}

export async function correctComplaint(id: number, payload: {
  complaint_content?: string;
  remedy_content?: string;
  remark?: string;
}) {
  return request<{ message: string; complaint: Complaint }>(
    `/complaints/${id}/correct`,
    { method: 'POST', body: JSON.stringify(payload) }
  );
}

export async function addAttachment(id: number, payload: {
  file_name: string;
  file_type?: string;
  phase: 'complaint' | 'remedy' | 'review';
  file_size?: number;
}) {
  return request<{ message: string; attachment: Attachment; attachments: Attachment[] }>(
    `/complaints/${id}/attachments`,
    { method: 'POST', body: JSON.stringify(payload) }
  );
}

export async function listLedgers(params?: {
  complaint_id?: string;
  complaint_no?: string;
  batch_no?: string;
  action_type?: string;
  has_exception?: string;
}) {
  const qs = new URLSearchParams();
  if (params?.complaint_id) qs.set('complaint_id', params.complaint_id);
  if (params?.complaint_no) qs.set('complaint_no', params.complaint_no);
  if (params?.batch_no) qs.set('batch_no', params.batch_no);
  if (params?.action_type) qs.set('action_type', params.action_type);
  if (params?.has_exception) qs.set('has_exception', params.has_exception);
  const q = qs.toString();
  return request<{ data: Ledger[]; total: number }>(
    '/ledgers' + (q ? `?${q}` : '')
  );
}

export async function listBatches(params?: { status?: string; source?: string }) {
  const qs = new URLSearchParams();
  if (params?.status) qs.set('status', params.status);
  if (params?.source) qs.set('source', params.source);
  const q = qs.toString();
  return request<{ data: ImportBatch[] }>('/import/batches' + (q ? `?${q}` : ''));
}

export async function getBatch(id: number) {
  return request<{ batch: ImportBatch; records: ImportRecord[] }>(
    `/import/batches/${id}`
  );
}

export interface ImportItem {
  complaint_no: string;
  source: string;
  guest_name: string;
  room_no: string;
  hotel_name: string;
  complaint_content: string;
  complaint_time: string;
  remedy_deadline: string;
}

export async function batchImport(payload: {
  file_name: string;
  source: string;
  items: ImportItem[];
}) {
  return request<{
    batch: ImportBatch;
    records: ImportRecord[];
    complaints: Complaint[];
  }>('/import/batch', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}
