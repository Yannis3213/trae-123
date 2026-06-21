const API_BASE = '/api';

export interface User {
  id: number;
  username: string;
  name: string;
  role: 'reception' | 'doctor' | 'director';
  store: string;
}

export interface LoginPayload {
  username: string;
  password: string;
}

export interface LoginResponse {
  token: string;
  user: User;
}

export interface TreatmentPlan {
  id: number;
  plan_no: string;
  patient_name: string;
  patient_gender: string;
  patient_age: number;
  patient_phone: string;
  diagnosis: string;
  treatment_content: string;
  estimated_fee: number;
  next_visit_date: string | null;
  remarks: string | null;
  status: string;
  current_handler_role: string | null;
  created_by: number;
  created_by_name: string;
  created_at: string;
  updated_at: string;
}

export interface RecordItem {
  id: number;
  plan_id: number;
  field_name: string;
  old_value: string | null;
  new_value: string | null;
  source: string;
  correction_reason?: string;
  submitted_by: number;
  submitted_by_name: string;
  submitted_at: string;
}

export interface AuditTrailItem {
  id: number;
  plan_id: number;
  from_status: string | null;
  to_status: string;
  audit_remark: string | null;
  action_role: string;
  action_by: number;
  action_by_name: string;
  action_at: string;
}

export interface ExceptionItem {
  id: number;
  plan_id: number;
  reason: string;
  status: string;
  raised_by: number;
  raised_by_name: string;
  raised_at: string;
}

export interface TreatmentPlanDetail extends TreatmentPlan {
  original_records: RecordItem[];
  supplementary_records: RecordItem[];
  audit_trail: AuditTrailItem[];
  exception_reasons: ExceptionItem[];
}

export interface CreatePlanPayload {
  patient_name: string;
  patient_gender: string;
  patient_age: number;
  patient_phone: string;
  diagnosis: string;
  treatment_content: string;
  estimated_fee: number;
  next_visit_date?: string;
  remarks?: string;
}

export interface CorrectPayload {
  diagnosis?: string;
  treatment_content?: string;
  estimated_fee?: number;
  next_visit_date?: string;
  remarks?: string;
  correction_reason: string;
}

export interface ProcessPayload {
  target_status: string;
  remark?: string;
  exception_reason?: string;
}

export interface ReviewPayload {
  passed: boolean;
  review_remark?: string;
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = localStorage.getItem('auth_token');
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${API_BASE}${path}`, { ...options, headers });
  const data = await res.json().catch(() => ({ detail: res.statusText }));
  if (!res.ok) {
    throw new Error(data.detail || `请求失败 (${res.status})`);
  }
  return data as T;
}

export const api = {
  login: (p: LoginPayload) => request<LoginResponse>('/auth/login', { method: 'POST', body: JSON.stringify(p) }),
  me: () => request<User>('/auth/me'),
  listPlans: (status?: string) => request<TreatmentPlan[]>(`/plans/${status ? `?status=${encodeURIComponent(status)}` : ''}`),
  getPlan: (id: number) => request<TreatmentPlanDetail>(`/plans/${id}`),
  createPlan: (p: CreatePlanPayload) => request<TreatmentPlan>('/plans/', { method: 'POST', body: JSON.stringify(p) }),
  correctPlan: (id: number, p: CorrectPayload) =>
    request<TreatmentPlanDetail>(`/plans/${id}/correct`, { method: 'POST', body: JSON.stringify(p) }),
  processPlan: (id: number, p: ProcessPayload) =>
    request<TreatmentPlanDetail>(`/plans/${id}/process`, { method: 'POST', body: JSON.stringify(p) }),
  reviewPlan: (id: number, p: ReviewPayload) =>
    request<TreatmentPlanDetail>(`/plans/${id}/review`, { method: 'POST', body: JSON.stringify(p) }),
};

export const ROLE_LABEL: Record<User['role'], string> = {
  reception: '前台顾问',
  doctor: '口腔医生',
  director: '门店院长',
};
