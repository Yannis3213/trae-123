export type UserRole = 'registrar' | 'auditor_supervisor' | 'kindergarten_principal';

export const ROLE_LABEL: Record<UserRole, string> = {
  registrar: '接送登记员',
  auditor_supervisor: '接送审核主管',
  kindergarten_principal: '幼儿园复核负责人',
};

export interface UserInfo {
  id: string;
  username: string;
  realName: string;
  real_name?: string;
  role: UserRole;
  roleName: string;
  role_name?: string;
  kindergartenId?: string;
  kindergarten_id?: string;
  kindergartenName?: string;
  kindergarten_name?: string;
  name?: string;
}

export type RecordStatus =
  | 'pending_review'
  | 'review_passed'
  | 'returned_for_correction'
  | 'abnormal_leave_trace'
  | 'synced'
  | 'archived'
  | 'overdue';

export const STATUS_LABEL: Record<RecordStatus, string> = {
  pending_review: '待审核',
  review_passed: '审核通过',
  returned_for_correction: '退回补正',
  abnormal_leave_trace: '异常留痕',
  synced: '已同步',
  archived: '已归档',
  overdue: '逾期',
};

export const STATUS_CATEGORY: Record<RecordStatus, 'pending' | 'reviewed' | 'synced'> = {
  pending_review: 'pending',
  returned_for_correction: 'pending',
  abnormal_leave_trace: 'pending',
  overdue: 'pending',
  review_passed: 'reviewed',
  synced: 'synced',
  archived: 'synced',
};

export const CATEGORY_LABEL = {
  pending: '待审核',
  reviewed: '审核通过',
  synced: '已同步',
} as const;

export type PickupType = '入园' | '离园';

export type DueStatus = 'normal' | 'approaching' | 'overdue';

export const DUE_STATUS_LABEL: Record<DueStatus, string> = {
  normal: '正常',
  approaching: '临期',
  overdue: '逾期',
};

export const DUE_STATUS_COLOR: Record<DueStatus, string> = {
  normal: '#10b981',
  approaching: '#f59e0b',
  overdue: '#ef4444',
};

export interface PickupRecord {
  id: string;
  recordNo: string;
  record_no?: string;
  childId: string;
  child_id?: string;
  childName?: string;
  child_name?: string;
  childClass?: string;
  child_class?: string;
  child_head_teacher?: string;
  child_health_teacher?: string;
  kindergartenId: string;
  kindergarten_id?: string;
  kindergartenName?: string;
  kindergarten_name?: string;
  pickupDate: string;
  pickup_date?: string;
  pickupType: PickupType;
  pickup_type?: string;
  authorizedPersonId?: string;
  authorized_person_id?: string;
  authorizedPersonName?: string;
  authorized_person_name?: string;
  actualPickupPerson?: string;
  actual_pickup_person?: string;
  actualPickupPhone?: string;
  actual_pickup_phone?: string;
  actualPickupRelationship?: string;
  actual_pickup_relationship?: string;
  authorizationEvidence?: string;
  authorization_evidence?: string;
  pickupTime?: string;
  pickup_time?: string;
  confirmTime?: string;
  confirm_time?: string;
  status: RecordStatus;
  statusName?: string;
  status_name?: string;
  currentHandlerRole?: string;
  current_handler_role?: string;
  currentHandlerId?: string;
  current_handler_id?: string;
  currentHandlerName?: string;
  current_handler_name?: string;
  deadline?: string;
  deadlineStatus?: DueStatus;
  deadline_status?: string;
  headTeacherRecord?: string;
  head_teacher_record?: string;
  healthTeacherRecord?: string;
  health_teacher_record?: string;
  version: number;
  createdBy: string;
  created_by?: string;
  createdByName?: string;
  created_by_name?: string;
  createdAt: string;
  created_at?: string;
  updatedAt: string;
  updated_at?: string;
}

export interface Attachment {
  id: string;
  pickup_record_id?: string;
  fileName: string;
  file_name?: string;
  fileType?: string;
  file_type?: string;
  fileSize?: number;
  file_size?: number;
  fileUrl: string;
  file_url?: string;
  uploadedBy?: string;
  uploaded_by?: string;
  uploadTime?: string;
  upload_time?: string;
  category?: string;
}

export interface ProcessLog {
  id: string;
  pickupRecordId?: string;
  pickup_record_id?: string;
  action: string;
  actionName?: string;
  action_name?: string;
  fromStatus?: string;
  from_status?: string;
  fromStatusName?: string;
  from_status_name?: string;
  toStatus: string;
  to_status?: string;
  toStatusName?: string;
  to_status_name?: string;
  handlerId?: string;
  handler_id?: string;
  handlerRole?: string;
  handler_role?: string;
  handlerRoleName?: string;
  handler_role_name?: string;
  handlerName?: string;
  handler_name?: string;
  processingTime?: string;
  processing_time?: string;
  opinion: string;
  evidenceRequired?: string;
  evidence_required?: string;
  evidenceProvided?: string;
  evidence_provided?: string;
  versionBefore?: number;
  version_before?: number;
  versionAfter?: number;
  version_after?: number;
}

export interface AuditRemark {
  id: string;
  pickupRecordId?: string;
  pickup_record_id?: string;
  remark: string;
  remarkType?: string;
  remark_type?: string;
  createdBy?: string;
  created_by?: string;
  createdByName?: string;
  created_by_name?: string;
  createdAt?: string;
  created_at?: string;
}

export interface AbnormalReason {
  id: string;
  pickupRecordId?: string;
  pickup_record_id?: string;
  reasonType: string;
  reason_type?: string;
  reasonTypeName?: string;
  reason_type_name?: string;
  description: string;
  reportedBy?: string;
  reported_by?: string;
  reportedByName?: string;
  reported_by_name?: string;
  reportedTime?: string;
  reported_time?: string;
  resolved: boolean;
  resolvedBy?: string;
  resolved_by?: string;
  resolvedByName?: string;
  resolved_by_name?: string;
  resolvedTime?: string;
  resolved_time?: string;
  resolutionNote?: string;
  resolution_note?: string;
}

export interface StatsSummary {
  total_count: number;
  pending_count: number;
  passed_count: number;
  returned_count: number;
  abnormal_count: number;
  synced_count: number;
  archived_count: number;
  overdue_count: number;
  normal_count: number;
  approaching_count: number;
  overdue_warning_count: number;
}

export interface ListResponse<T> {
  list: T[];
  total: number;
  page: number;
  pageSize: number;
}

export interface ApiResponse<T> {
  success: boolean;
  code: string;
  message: string;
  data: T;
  details?: any;
}

export interface BatchResultItem {
  record_no: string;
  recordNo?: string;
  success: boolean;
  reason?: string;
}

export interface BatchProcessResponse {
  batch_no: string;
  total: number;
  success: number;
  fail: number;
  results: BatchResultItem[];
}

export interface FilterParams {
  statusCategory?: 'pending' | 'reviewed' | 'synced' | 'all';
  status?: string;
  pickupType?: PickupType | 'all';
  className?: string;
  pickupDateStart?: string;
  pickupDateEnd?: string;
  keyword?: string;
  deadlineStatus?: DueStatus | 'all';
}
