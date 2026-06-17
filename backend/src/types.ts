import type { RoleType, ApprovalStatus, ReviewStatus, UrgencyLevel } from './constants.js';

export interface UserRow {
  id: number;
  username: string;
  password: string;
  name: string;
  role: RoleType;
  department?: string | null;
  phone?: string | null;
  created_at: string;
}

export interface ApprovalFormRow {
  id: number;
  form_no: string;
  exhibition_name: string;
  booth_no: string;
  exhibitor_name: string;
  contact_person?: string | null;
  contact_phone?: string | null;
  build_area: number;
  build_start_date?: string | null;
  build_end_date?: string | null;
  deadline: string;
  status: ApprovalStatus;
  urgency_level?: UrgencyLevel | null;
  remark?: string | null;
  supplement_reason?: string | null;
  responsible_person?: string | null;
  current_handler?: string | null;
  created_by: number;
  created_at: string;
  updated_at: string;
  reviewed_at?: string | null;
  archived_at?: string | null;
}

export interface ApprovalFormView extends ApprovalFormRow {
  creator_name: string;
  status_name: string;
  urgency: UrgencyLevel;
  urgency_name: string;
  deadline_warning: string | null;
  allowed_actions: string[];
}

export interface BuildApplicationRow {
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
  reviewed_by?: number | null;
  reviewed_at?: string | null;
  review_status: ReviewStatus;
  review_remark?: string | null;
  created_at: string;
  updated_at: string;
}

export interface DrawingReviewRow {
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
  reviewed_by?: number | null;
  reviewed_at?: string | null;
  review_status: ReviewStatus;
  review_remark?: string | null;
  reviewer_suggestion?: string | null;
  created_at: string;
  updated_at: string;
}

export interface EntryReleaseRow {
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
  reviewed_by?: number | null;
  reviewed_at?: string | null;
  review_status: ReviewStatus;
  review_remark?: string | null;
  pass_no?: string | null;
  created_at: string;
  updated_at: string;
}

export interface AuditLogRow {
  id: number;
  approval_id: number | null;
  user_id: number;
  user_name: string;
  user_role: RoleType;
  action: string;
  module: string;
  old_status?: ApprovalStatus | null;
  new_status?: ApprovalStatus | null;
  remark?: string | null;
  ip_address: string;
  created_at: string;
}

export interface AuthenticatedUser {
  userId: number;
  username: string;
  role: RoleType;
  name: string;
}

export type ModuleTableName = 'build_applications' | 'drawing_reviews' | 'entry_releases';

export interface StateTransitionContext {
  approvalId: number;
  user: AuthenticatedUser;
  ip: string;
  expectedStatus?: ApprovalStatus | ApprovalStatus[];
  newStatus: ApprovalStatus;
  action: string;
  moduleName?: string;
  remark?: string;
  updates?: Partial<ApprovalFormRow>;
}

export interface BatchResult {
  id: number;
  success: boolean;
  message: string;
}
