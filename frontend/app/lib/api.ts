import { API_BASE, RoleType, ApprovalStatus, ReviewStatus, UrgencyLevel, AllowedAction, ModuleKey } from './constants';

export interface ApiResponse<T = any> {
  code: number;
  message: string;
  data?: T;
}

export interface UserInfo {
  id: number;
  username: string;
  name: string;
  role: RoleType;
  roleName: string;
  department?: string;
  phone?: string;
}

export interface LoginResponse {
  token: string;
  user: UserInfo;
}

export interface ApprovalFormBase {
  id: number;
  form_no: string;
  exhibition_name: string;
  booth_no: string;
  exhibitor_name: string;
  contact_person?: string | null;
  contact_phone?: string | null;
  build_area?: number | null;
  build_start_date?: string | null;
  build_end_date?: string | null;
  deadline: string;
  remark?: string | null;
  status: ApprovalStatus;
  status_name: string;
  supplement_reason?: string | null;
  urgency: UrgencyLevel;
  urgency_name: string;
  deadline_warning: string | null;
  created_at: string;
  updated_at: string;
  reviewed_at?: string | null;
  archived_at?: string | null;
  created_by: number;
  creator_name: string;
  current_handler: string | null;
  responsible_person: string | null;
  allowed_actions: AllowedAction[];
}

export interface BuildApplication {
  id: number;
  approval_id: number;
  company_license?: string | null;
  build_qualification?: string | null;
  worker_list?: string | null;
  insurance_certificate?: string | null;
  safety_commitment?: string | null;
  submit_status: ReviewStatus;
  submit_remark?: string | null;
  submitted_by?: number | null;
  submitted_at?: string | null;
  review_status: ReviewStatus;
  review_remark?: string | null;
  reviewed_by?: number | null;
  reviewed_at?: string | null;
  created_at: string;
  updated_at: string;
}

export interface DrawingReview {
  id: number;
  approval_id: number;
  layout_drawing?: string | null;
  structure_drawing?: string | null;
  electrical_drawing?: string | null;
  fire_safety_drawing?: string | null;
  submit_status: ReviewStatus;
  submit_remark?: string | null;
  submitted_by?: number | null;
  submitted_at?: string | null;
  review_status: ReviewStatus;
  review_remark?: string | null;
  reviewer_suggestion?: string | null;
  reviewed_by?: number | null;
  reviewed_at?: string | null;
  created_at: string;
  updated_at: string;
}

export interface EntryRelease {
  id: number;
  approval_id: number;
  worker_count?: number | null;
  vehicle_info?: string | null;
  equipment_list?: string | null;
  expected_entry_time?: string | null;
  safety_training?: string | null;
  emergency_contact?: string | null;
  submit_status: ReviewStatus;
  submit_remark?: string | null;
  submitted_by?: number | null;
  submitted_at?: string | null;
  review_status: ReviewStatus;
  review_remark?: string | null;
  reviewed_by?: number | null;
  reviewed_at?: string | null;
  pass_no?: string | null;
  created_at: string;
  updated_at: string;
}

export interface AuditLogItem {
  id: number;
  approval_id: number | null;
  user_id: number;
  user_name: string;
  user_role: RoleType;
  action: string;
  module: string;
  old_status?: ApprovalStatus | null;
  new_status?: ApprovalStatus | null;
  remark?: string;
  ip_address: string;
  created_at: string;
}

export interface ApprovalFormDetail extends ApprovalFormBase {
  modules_ready: Record<ModuleKey, boolean>;
  build_application: BuildApplication | null;
  drawing_review: DrawingReview | null;
  entry_release: EntryRelease | null;
  audit_logs: AuditLogItem[];
}

export interface ApprovalsListResponse {
  list: ApprovalFormBase[];
  total: number;
  page: number;
  page_size: number;
  stats: {
    draft: number;
    supplement: number;
    pending_review: number;
    archived: number;
    total: number;
  };
}

export interface BatchActionResult {
  id: number;
  success: boolean;
  message: string;
}

export interface BatchActionResponse {
  results: BatchActionResult[];
  success_count: number;
  fail_count: number;
}

const getToken = (): string | null => {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem('auth_token');
};

export const setAuth = (token: string, user: UserInfo) => {
  localStorage.setItem('auth_token', token);
  localStorage.setItem('auth_user', JSON.stringify(user));
};

export const clearAuth = () => {
  localStorage.removeItem('auth_token');
  localStorage.removeItem('auth_user');
};

export const getStoredUser = (): UserInfo | null => {
  if (typeof window === 'undefined') return null;
  const raw = localStorage.getItem('auth_user');
  return raw ? JSON.parse(raw) : null;
};

export const api = {
  async request<T = any>(
    path: string,
    options: RequestInit = {}
  ): Promise<ApiResponse<T>> {
    const token = getToken();
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...(options.headers as Record<string, string> || {}),
    };
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    try {
      const res = await fetch(`${API_BASE}${path}`, {
        ...options,
        headers,
        credentials: 'include',
      });
      const data = await res.json().catch(() => ({
        code: res.status,
        message: `HTTP ${res.status}: ${res.statusText}`,
      }));
      return data as ApiResponse<T>;
    } catch (e: any) {
      return {
        code: -1,
        message: `网络异常: ${e.message || '请检查后端是否启动'}`,
      };
    }
  },

  get<T = any>(path: string): Promise<ApiResponse<T>> {
    return this.request<T>(path, { method: 'GET' });
  },

  post<T = any>(path: string, body?: any): Promise<ApiResponse<T>> {
    return this.request<T>(path, {
      method: 'POST',
      body: body ? JSON.stringify(body) : undefined,
    });
  },

  put<T = any>(path: string, body?: any): Promise<ApiResponse<T>> {
    return this.request<T>(path, {
      method: 'PUT',
      body: body ? JSON.stringify(body) : undefined,
    });
  },

  delete<T = any>(path: string): Promise<ApiResponse<T>> {
    return this.request<T>(path, { method: 'DELETE' });
  },

  async login(username: string, password: string) {
    return this.post<LoginResponse>('/auth/login', { username, password });
  },

  async me() {
    return this.get<UserInfo>('/auth/me');
  },

  async logout() {
    return this.post('/auth/logout');
  },

  async listApprovals(params: Record<string, any>) {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') qs.set(k, String(v));
    });
    return this.get<ApprovalsListResponse>(`/approvals?${qs.toString()}`);
  },

  async getApproval(id: number | string) {
    return this.get<ApprovalFormDetail>(`/approvals/${id}`);
  },

  async createApproval(body: Record<string, any>) {
    return this.post<{ id: number; form_no: string }>('/approvals', body);
  },

  async updateApproval(id: number | string, body: Record<string, any>) {
    return this.put(`/approvals/${id}`, body);
  },

  async deleteApproval(id: number | string) {
    return this.delete(`/approvals/${id}`);
  },

  async submitApproval(id: number | string) {
    return this.post(`/approvals/${id}/submit`);
  },

  async resubmitApproval(id: number | string, remark?: string) {
    return this.post(`/approvals/${id}/resubmit`, { remark });
  },

  async supplementApproval(id: number | string, reason: string) {
    return this.post(`/approvals/${id}/supplement`, { reason });
  },

  async processApproval(id: number | string, remark?: string) {
    return this.post(`/approvals/${id}/process`, { remark });
  },

  async archiveApproval(id: number | string, remark?: string) {
    return this.post(`/approvals/${id}/archive`, { remark });
  },

  async returnApproval(id: number | string, reason: string) {
    return this.post(`/approvals/${id}/return`, { reason });
  },

  async batchApprovals(ids: (number | string)[], action: string, reason?: string) {
    return this.post<BatchActionResponse>('/approvals/batch/action', { ids, action, reason });
  },

  async getBuildApplication(approvalId: number | string) {
    return this.get<BuildApplication>(`/build-application/${approvalId}`);
  },

  async updateBuildApplication(approvalId: number | string, body: Record<string, any>) {
    return this.put(`/build-application/${approvalId}`, body);
  },

  async submitBuildApplication(approvalId: number | string) {
    return this.post(`/build-application/${approvalId}/submit`);
  },

  async reviewBuildApplication(approvalId: number | string, review_status: ReviewStatus, review_remark?: string) {
    return this.post(`/build-application/${approvalId}/review`, { review_status, review_remark });
  },

  async getDrawingReview(approvalId: number | string) {
    return this.get<DrawingReview>(`/drawing-review/${approvalId}`);
  },

  async updateDrawingReview(approvalId: number | string, body: Record<string, any>) {
    return this.put(`/drawing-review/${approvalId}`, body);
  },

  async submitDrawingReview(approvalId: number | string) {
    return this.post(`/drawing-review/${approvalId}/submit`);
  },

  async reviewDrawingReview(approvalId: number | string, review_status: ReviewStatus, review_remark?: string) {
    return this.post(`/drawing-review/${approvalId}/review`, { review_status, review_remark });
  },

  async getEntryRelease(approvalId: number | string) {
    return this.get<EntryRelease>(`/entry-release/${approvalId}`);
  },

  async updateEntryRelease(approvalId: number | string, body: Record<string, any>) {
    return this.put(`/entry-release/${approvalId}`, body);
  },

  async submitEntryRelease(approvalId: number | string) {
    return this.post(`/entry-release/${approvalId}/submit`);
  },

  async reviewEntryRelease(approvalId: number | string, review_status: ReviewStatus, review_remark?: string) {
    return this.post(`/entry-release/${approvalId}/review`, { review_status, review_remark });
  },

  async listAuditLogs(params?: Record<string, any>) {
    const qs = new URLSearchParams();
    if (params) {
      Object.entries(params).forEach(([k, v]) => {
        if (v !== undefined && v !== null && v !== '') qs.set(k, String(v));
      });
    }
    const query = qs.toString();
    return this.get<{ list: AuditLogItem[]; total: number }>(`/audit${query ? `?${query}` : ''}`);
  },
};
