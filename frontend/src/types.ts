export interface User {
  id: number;
  username: string;
  full_name: string;
  role: string;
  queue_role: string;
}

export interface DispatchOrder {
  id: number;
  order_no: string;
  student_name: string;
  student_id: string;
  school_name: string;
  major: string;
  enterprise_name: string;
  position_name: string;
  internship_start: string | null;
  internship_end: string | null;
  return_visit_evidence: string | null;
  return_visit_evaluation: string | null;
  abnormal_reason: string | null;
  status: string;
  main_status: string;
  current_step: string;
  version: number;
  handler_id: number | null;
  batch_id: number | null;
  source: string;
  is_duplicate: boolean;
  diff_note: string | null;
  created_at: string;
  updated_at: string;
  handler_user?: User | null;
}

export interface AuditLog {
  id: number;
  dispatch_id: number;
  user_id: number | null;
  action: string;
  action_label: string | null;
  previous_status: string | null;
  new_status: string | null;
  previous_main_status: string | null;
  new_main_status: string | null;
  remark: string | null;
  version: number;
  created_at: string;
  user?: User | null;
}

export interface Batch {
  id: number;
  batch_no: string;
  batch_name: string;
  source: string;
  total_count: number;
  success_count: number;
  failed_count: number;
  duplicate_count: number;
  created_by: number | null;
  created_at: string;
  remark: string | null;
}

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  page_size: number;
}

export const STATUS_LABELS: Record<string, string> = {
  pending_sign: "待签收",
  abnormal_return: "异常回传",
  sign_completed: "签收完成",
};

export const MAIN_STATUS_LABELS: Record<string, string> = {
  enterprise_internship: "企业实习",
  position_match: "岗位匹配",
  return_visit: "回访评价",
  completed: "已完成",
};

export const STEP_LABELS: Record<string, string> = {
  correct: "补正",
  process: "办理",
  archive: "归档",
};

export const QUEUE_LABELS: Record<string, string> = {
  admission_consultant: "招生顾问队列",
  academic_director: "教务主管队列",
  school_admin: "校务负责人队列",
};

export const ROLE_LABELS: Record<string, string> = {
  registrar: "实习派遣登记员",
  audit_supervisor: "实习派遣审核主管",
  school_reviewer: "职业技能学校复核负责人",
};
