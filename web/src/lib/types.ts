export type Role = 'registrar' | 'supervisor' | 'reviewer';

export const roleDisplayNames: Record<Role, string> = {
  registrar: '材料报验登记员',
  supervisor: '材料报验审核主管',
  reviewer: '建筑施工项目部复核负责人'
};

export type InspectionStatus =
  | 'draft'
  | 'pending_supervisor'
  | 'returned_for_correction'
  | 'pending_review'
  | 'archived'
  | 'overdue';

export const statusDisplayNames: Record<InspectionStatus, string> = {
  draft: '草稿',
  pending_supervisor: '待审核',
  returned_for_correction: '退回补正',
  pending_review: '待复核',
  archived: '已归档',
  overdue: '逾期'
};

export const statusColors: Record<InspectionStatus, string> = {
  draft: '#9ca3af',
  pending_supervisor: '#3b82f6',
  returned_for_correction: '#f59e0b',
  pending_review: '#8b5cf6',
  archived: '#10b981',
  overdue: '#ef4444'
};

export interface User {
  id: string;
  username: string;
  name: string;
  role: Role;
  created_at: string;
}

export interface MaterialInspection {
  id: string;
  inspection_no: string;
  material_name: string;
  material_spec: string;
  quantity: number;
  supplier: string;
  project_name: string;
  status: InspectionStatus;
  version: number;
  current_handler_id: string | null;
  current_handler_name: string | null;
  deadline: string | null;
  created_by: string;
  created_by_name: string;
  created_at: string;
  updated_at: string;
  remarks: string | null;
}

export interface Attachment {
  id: string;
  inspection_id: string;
  file_name: string;
  file_type: string;
  file_size: number;
  uploaded_by: string;
  uploaded_by_name: string;
  uploaded_at: string;
  evidence_type: string | null;
}

export interface ProcessingRecord {
  id: string;
  inspection_id: string;
  action: string;
  from_status: InspectionStatus;
  to_status: InspectionStatus;
  handler_id: string;
  handler_name: string;
  handler_role: Role;
  opinion: string | null;
  created_at: string;
  step_order: number;
}

export interface AuditNote {
  id: string;
  inspection_id: string;
  note_type: string;
  content: string;
  operator_id: string;
  operator_name: string;
  operator_role: Role;
  created_at: string;
  related_record_id: string | null;
}

export interface ExceptionReason {
  id: string;
  inspection_id: string;
  exception_type: string;
  description: string;
  related_field: string | null;
  reported_by: string;
  reported_by_name: string;
  created_at: string;
  resolved: boolean;
  resolved_at: string | null;
}

export interface InspectionDetail {
  inspection: MaterialInspection;
  attachments: Attachment[];
  processing_records: ProcessingRecord[];
  audit_notes: AuditNote[];
  exceptions: ExceptionReason[];
  last_opinion: string | null;
  last_attachments: Attachment[];
  last_audit_note: string | null;
}

export interface ApiResponse<T> {
  success: boolean;
  data: T | null;
  message: string;
}

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  page_size: number;
}

export interface BatchResultItem {
  id: string;
  inspection_no: string | null;
  status: string | null;
  version: number | null;
  exception_reason: string | null;
  success: boolean;
  message: string;
}

export interface BatchActionResponse {
  results: BatchResultItem[];
  total: number;
  success_count: number;
  failure_count: number;
}

export interface WarningStats {
  normal: number;
  approaching: number;
  overdue: number;
}

export type WarningType = 'normal' | 'approaching' | 'overdue' | null;

export const warningTypeNames: Record<string, string> = {
  normal: '正常',
  approaching: '临期',
  overdue: '逾期'
};
