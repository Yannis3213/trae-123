export interface User {
  id: string;
  username: string;
  name: string;
  role: string;
  created_at: string;
  updated_at: string;
}

export interface FollowUpRecord {
  id: string;
  patient_name: string;
  patient_id_card: string;
  patient_phone: string;
  visit_date: string;
  department: string;
  doctor_name: string;
  diagnosis: string;
  prescription: string;
  status: string;
  current_handler: string;
  current_handler_name: string;
  version: number;
  created_by: string;
  created_by_name: string;
  created_at: string;
  updated_at: string;
  expected_follow_up_date: string;
  actual_follow_up_date?: string;
  follow_up_content: string;
  follow_up_result?: string;
  evidence_missing: boolean;
  evidence_reason?: string;
  is_overdue: boolean;
  overdue_reason?: string;
  reject_reason?: string;
  appointment_id?: string;
  triage_id?: string;
  appeal_id?: string;
}

export interface Appointment {
  id: string;
  follow_up_id: string;
  patient_name: string;
  patient_phone: string;
  appointment_date: string;
  department: string;
  status: string;
  remark: string;
  created_at: string;
}

export interface Triage {
  id: string;
  follow_up_id: string;
  patient_name: string;
  triage_time: string;
  doctor_name: string;
  department: string;
  vital_signs: string;
  symptoms: string;
  remark: string;
  created_at: string;
}

export interface FollowUpEvidence {
  id: string;
  follow_up_id: string;
  evidence_type: string;
  evidence_url: string;
  description: string;
  uploaded_by: string;
  uploaded_by_name: string;
  created_at: string;
}

export interface Appeal {
  id: string;
  follow_up_id: string;
  patient_name: string;
  appeal_reason: string;
  status: string;
  submitter: string;
  submitter_name: string;
  handler?: string;
  handler_name?: string;
  reject_reason?: string;
  supplement_content?: string;
  resubmit_count: number;
  created_at: string;
  updated_at: string;
}

export interface AuditLog {
  id: string;
  follow_up_id: string;
  action: string;
  old_status?: string;
  new_status?: string;
  operator: string;
  operator_name: string;
  remark?: string;
  created_at: string;
}

export interface Statistics {
  total: number;
  pending: number;
  accepted: number;
  reviewing: number;
  completed: number;
  overdue: number;
  evidence_missing: number;
  returned: number;
}

export const STATUS_MAP: Record<string, { label: string; color: string }> = {
  pending: { label: '待接单', color: 'bg-yellow-100 text-yellow-800' },
  accepted: { label: '已接单', color: 'bg-blue-100 text-blue-800' },
  reviewing: { label: '待主任验收', color: 'bg-indigo-100 text-indigo-800' },
  processing: { label: '处理中', color: 'bg-purple-100 text-purple-800' },
  completed: { label: '验收通过', color: 'bg-green-100 text-green-800' },
  rejected: { label: '已拒绝', color: 'bg-red-100 text-red-800' },
  returned: { label: '已退回', color: 'bg-orange-100 text-orange-800' },
  overdue: { label: '已逾期', color: 'bg-red-100 text-red-800' },
  evidence_missing: { label: '缺证据', color: 'bg-amber-100 text-amber-800' },
};

export const APPEAL_STATUS_MAP: Record<string, { label: string; color: string }> = {
  submitted: { label: '已提交', color: 'bg-blue-100 text-blue-800' },
  accepted: { label: '已受理', color: 'bg-yellow-100 text-yellow-800' },
  rejected: { label: '驳回补正', color: 'bg-red-100 text-red-800' },
  resubmitted: { label: '再次提交', color: 'bg-purple-100 text-purple-800' },
  approved: { label: '申诉通过', color: 'bg-green-100 text-green-800' },
};

export const ROLE_MAP: Record<string, string> = {
  guide_nurse: '导诊护士',
  general_doctor: '全科医生',
  medical_director: '医务科主任',
};
