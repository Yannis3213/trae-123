export const API_BASE = "/api";

export interface User {
  id: number;
  username: string;
  display_name: string;
  role: string;
}

export interface VisaApplication {
  id: number;
  applicant_name: string;
  nationality: string | null;
  passport_no: string | null;
  visa_type: string | null;
  destination_country: string | null;
  travel_date: string | null;
  return_date: string | null;
  priority: string;
  status: string;
  current_handler_role: string | null;
  current_handler_id: number | null;
  deadline: string;
  version: number;
  created_by: number;
  created_at: string;
  updated_at: string;
}

export interface VisaMaterial {
  id: number;
  application_id: number;
  material_type: string;
  material_name: string;
  file_path: string | null;
  status: string;
  uploaded_at: string | null;
  verified_at: string | null;
  verified_by: number | null;
  remark: string | null;
}

export interface ProcessingRecord {
  id: number;
  application_id: number;
  action: string;
  from_status: string | null;
  to_status: string | null;
  operator_id: number;
  operator_role: string;
  comment: string | null;
  created_at: string;
}

export interface AuditNote {
  id: number;
  application_id: number;
  author_id: number;
  author_role: string;
  content: string;
  note_type: string;
  created_at: string;
}

export interface ExceptionReason {
  id: number;
  application_id: number;
  category: string;
  reason: string;
  detail: string | null;
  created_by: number;
  created_at: string;
  resolved: number;
  resolved_at: string | null;
  resolved_by: number | null;
}

export interface SubmissionTracking {
  id: number;
  application_id: number;
  submission_channel: string | null;
  submission_date: string | null;
  tracking_no: string | null;
  expected_result_date: string | null;
  actual_result_date: string | null;
  result_status: string | null;
  remark: string | null;
}

export interface CorrectionRequest {
  id: number;
  application_id: number;
  requested_by: number;
  requested_by_role: string;
  reason: string;
  required_materials: string | null;
  status: string;
  deadline: string | null;
  completed_at: string | null;
  created_at: string;
}

export interface ApplicationDetail extends VisaApplication {
  materials: VisaMaterial[];
  processing_records: ProcessingRecord[];
  audit_notes: AuditNote[];
  exception_reasons: ExceptionReason[];
  submission_tracking: SubmissionTracking | null;
  correction_requests: CorrectionRequest[];
}

export interface BatchResultItem {
  application_id: number;
  success: boolean;
  reason: string | null;
}

export interface DashboardStats {
  total: number;
  by_status: Record<string, number>;
  by_priority: Record<string, number>;
  expiry: {
    normal: number;
    approaching: number;
    overdue: number;
  };
}

export const STATUS_LABELS: Record<string, string> = {
  draft: "草稿",
  submitted: "已提交",
  pending_verification: "待核验",
  verification_failed: "核验失败",
  verification_passed: "核验完成",
  pending_review: "待复核",
  review_rejected: "复核驳回",
  review_passed: "复核通过",
  archived: "已归档",
  returned_for_correction: "退回补正",
};

export const ROLE_LABELS: Record<string, string> = {
  scheduler: "计调专员",
  guide_supervisor: "导游主管",
  ops_manager: "运营负责人",
};

export const PRIORITY_LABELS: Record<string, string> = {
  urgent: "紧急",
  high: "高",
  normal: "普通",
  low: "低",
};

export const EXCEPTION_LABELS: Record<string, string> = {
  material: "材料问题",
  permission: "权限问题",
  deadline: "时限问题",
  status: "状态问题",
};

export const MATERIAL_STATUS_LABELS: Record<string, string> = {
  pending: "待上传",
  uploaded: "已上传",
  verified: "已核验",
  rejected: "已驳回",
};

export async function apiFetch<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...options?.headers,
    },
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({ detail: res.statusText }));
    throw new Error(data.detail || `请求失败: ${res.status}`);
  }
  return res.json();
}
