export interface User {
  id: string;
  username: string;
  role: string;
  name: string;
  created_at?: string;
}

export type UserRole = 'data_officer' | 'construction_manager' | 'project_manager';

export const roleLabels: Record<UserRole, string> = {
  data_officer: '资料员',
  construction_manager: '施工负责人',
  project_manager: '项目经理',
};

export type VisaStatus = 'pending_verification' | 'verification_failed' | 'verification_completed';

export const statusLabels: Record<VisaStatus, string> = {
  pending_verification: '待核验',
  verification_failed: '核验失败',
  verification_completed: '核验完成',
};

export type VisaStage = 'engineering_visa' | 'site_verification' | 'cost_review';

export const stageLabels: Record<VisaStage, string> = {
  engineering_visa: '工程签证',
  site_verification: '现场确认',
  cost_review: '造价复核',
};

export interface VisaApplication {
  id: string;
  visa_no: string;
  project_name: string;
  visa_type: string;
  description?: string;
  amount?: number;
  status: VisaStatus;
  batch_id?: string;
  created_by: string;
  created_at?: string;
  updated_at?: string;
  site_verify_by?: string;
  site_verify_at?: string;
  site_verify_result?: string;
  site_verify_remark?: string;
  cost_review_by?: string;
  cost_review_at?: string;
  cost_review_result?: string;
  cost_review_remark?: string;
  current_handler?: string;
  current_stage: VisaStage;
  fail_reason?: string;
  evidence_count?: number;
}

export interface VisaListResponse {
  total: number;
  page: number;
  page_size: number;
  items: VisaApplication[];
}

export interface ProcessLog {
  id: string;
  visa_id: string;
  action: string;
  actor: string;
  actor_role: string;
  from_status?: string;
  to_status?: string;
  remark?: string;
  created_at?: string;
}

export interface Evidence {
  id: string;
  visa_id: string;
  file_name: string;
  file_type?: string;
  file_size?: number;
  uploaded_by: string;
  uploaded_at?: string;
  description?: string;
}

export interface ImportBatch {
  id: string;
  batch_no: string;
  total_count: number;
  success_count: number;
  fail_count: number;
  imported_by: string;
  imported_at?: string;
  status: string;
}

export interface ImportFailureDetail {
  row_index: number;
  visa_no: string;
  fail_reason: string;
}

export interface ImportFailureRecord {
  id: string;
  batch_id: string;
  row_index: number;
  raw_data?: string;
  fail_reason: string;
  created_at?: string;
}

export interface ApiResponse<T> {
  code: number;
  message: string;
  data?: T;
}

export interface VisaStats {
  total: number;
  pending_verification: number;
  verification_failed: number;
  verification_completed: number;
  engineering_visa: number;
  site_verification: number;
  cost_review: number;
}

export interface ImportVisaItem {
  visa_no: string;
  project_name: string;
  visa_type: string;
  description?: string;
  amount?: number;
}
