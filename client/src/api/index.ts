import axios from 'axios';
import type {
  User,
  FollowUpRecord,
  Appointment,
  Triage,
  FollowUpEvidence,
  Appeal,
  AuditLog,
  Statistics,
} from '../types';

const api = axios.create({
  baseURL: '/api',
  timeout: 10000,
});

export interface LoginResponse {
  message: string;
  token: string;
  user: User;
  sessionId: string;
}

export const authApi = {
  login: (username: string, password: string): Promise<LoginResponse> =>
    api.post('/auth/login', { username, password }).then((res) => res.data),
  getUsers: (): Promise<User[]> => api.get('/auth/users').then((res) => res.data),
};

export interface FollowUpListResponse {
  data: FollowUpRecord[];
  total: number;
  page: number;
  size: number;
}

export interface FollowUpDetailResponse {
  record: FollowUpRecord;
  appointment: Appointment;
  triage: Triage;
  evidences: FollowUpEvidence[];
  audit_logs: AuditLog[];
  appeal: Appeal;
}

export const followUpApi = {
  getList: (params?: {
    status?: string;
    handler?: string;
    patient_name?: string;
    page?: number;
    page_size?: number;
  }): Promise<FollowUpListResponse> =>
    api.get('/followup', { params }).then((res) => res.data),
  getPendingList: (handler?: string): Promise<FollowUpRecord[]> =>
    api.get('/followup/pending', { params: { handler } }).then((res) => res.data),
  getStatistics: (): Promise<Statistics> =>
    api.get('/followup/statistics').then((res) => res.data),
  getDetail: (id: string): Promise<FollowUpDetailResponse> =>
    api.get(`/followup/${id}`).then((res) => res.data),
  create: (data: {
    patient_name: string;
    patient_id_card: string;
    patient_phone: string;
    visit_date: string;
    department: string;
    doctor_name: string;
    diagnosis: string;
    prescription: string;
    follow_up_content: string;
    created_by: string;
    created_by_name: string;
  }): Promise<FollowUpRecord> =>
    api.post('/followup', data).then((res) => res.data),
  updateStatus: (
    id: string,
    data: {
      status: string;
      handler?: string;
      handler_name?: string;
      remark?: string;
      follow_up_result?: string;
      reject_reason?: string;
      evidence_reason?: string;
      overdue_reason?: string;
      operator: string;
      operator_name: string;
      operator_role: string;
      version: number;
    }
  ): Promise<FollowUpRecord> =>
    api.put(`/followup/${id}/status`, data).then((res) => res.data),
  batchUpdate: (data: {
    ids: string[];
    status: string;
    handler?: string;
    handler_name?: string;
    remark?: string;
    overdue_reason?: string;
    operator: string;
    operator_name: string;
    operator_role: string;
    versions?: Record<string, number>;
  }): Promise<{ message: string; success: number; total: number; fail_results: Array<{ id: string; error: string }> }> =>
    api.post('/followup/batch', data).then((res) => res.data),
  getDashboardSummary: (): Promise<{
    appointments: Array<{ id: string; follow_up_id: string; patient_name: string; type: string; title: string; status: string; created_at: string; description: string }>;
    triages: Array<{ id: string; follow_up_id: string; patient_name: string; type: string; title: string; status: string; created_at: string; description: string }>;
    evidences: Array<{ id: string; follow_up_id: string; patient_name: string; type: string; title: string; status: string; created_at: string; description: string }>;
  }> => api.get('/followup/summary').then((res) => res.data),
};

export const appealApi = {
  getList: (params?: { status?: string; submitter?: string }): Promise<Appeal[]> =>
    api.get('/appeal', { params }).then((res) => res.data),
  getDetail: (id: string): Promise<{ appeal: Appeal; followUp: FollowUpRecord }> =>
    api.get(`/appeal/${id}`).then((res) => res.data),
  create: (data: {
    follow_up_id: string;
    patient_name: string;
    appeal_reason: string;
    submitter: string;
    submitter_name: string;
  }): Promise<Appeal> =>
    api.post('/appeal', data).then((res) => res.data),
  process: (
    id: string,
    data: {
      status: string;
      handler: string;
      handler_name: string;
      reject_reason?: string;
      supplement_content?: string;
      operator: string;
      operator_name: string;
    }
  ): Promise<Appeal> =>
    api.put(`/appeal/${id}`, data).then((res) => res.data),
};

export const evidenceApi = {
  getList: (followUpId?: string): Promise<FollowUpEvidence[]> =>
    api.get('/evidence', { params: { follow_up_id: followUpId } }).then((res) => res.data),
  upload: (data: {
    follow_up_id: string;
    evidence_type: string;
    evidence_url: string;
    description: string;
    uploaded_by: string;
    uploaded_by_name: string;
  }): Promise<FollowUpEvidence> =>
    api.post('/evidence', data).then((res) => res.data),
};

export default api;
