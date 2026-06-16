export type UserRole = 'optometrist' | 'doctor' | 'supervisor';

export interface DiffFieldValue {
  import?: string | number;
  online?: string | number;
  online_previous?: string | number;
  online_new?: string | number;
  remark?: string;
}

export type DiffFieldName =
  | 'requested_qty'
  | 'specification'
  | 'approved_qty'
  | 'item_name'
  | 'unit';

export type RequisitionDiffFields = {
  [K in DiffFieldName]?: DiffFieldValue;
} & {
  remark?: string;
};

export const diffFieldLabelMap: Record<DiffFieldName, string> = {
  requested_qty: '申领数量',
  specification: '规格',
  approved_qty: '核定数量',
  item_name: '耗材名称',
  unit: '单位',
};

export interface User {
  id: number;
  username: string;
  role: UserRole;
  name: string;
  created_at: string;
}

export type RequisitionStatus =
  | 'draft'
  | 'pending_verification'
  | 'doctor_verified'
  | 'verification_failed'
  | 'returned_for_correction'
  | 'supervisor_reviewed'
  | 'verification_completed';

export interface Requisition {
  id: number;
  requisition_no: string;
  status: RequisitionStatus;
  current_handler: string | null;
  version: number;
  created_by: number;
  created_at: string;
  updated_at: string;
  due_date: string | null;
  import_source: string | null;
  import_batch_no: string | null;
  import_data: string | null;
  remark: string | null;
  is_overdue: number;
}

export interface RequisitionItem {
  id: number;
  requisition_id: number;
  item_code: string;
  item_name: string;
  specification: string;
  unit: string;
  requested_qty: number;
  approved_qty: number | null;
  inventory_before: number | null;
  inventory_after: number | null;
  diff_fields: string | null;
  remark: string | null;
}

export interface InventoryItem {
  id: number;
  item_code: string;
  item_name: string;
  specification: string;
  unit: string;
  quantity: number;
  updated_at: string;
}

export interface AuditLog {
  id: number;
  requisition_id: number;
  action: string;
  operator_id: number;
  operator_name: string;
  operator_role: string;
  from_status: string | null;
  to_status: string | null;
  version: number | null;
  remark: string | null;
  created_at: string;
}

export type StatusGroup = 'pending' | 'failed' | 'completed';

export const statusGroupMap: Record<RequisitionStatus, StatusGroup> = {
  draft: 'pending',
  pending_verification: 'pending',
  returned_for_correction: 'pending',
  doctor_verified: 'pending',
  supervisor_reviewed: 'pending',
  verification_failed: 'failed',
  verification_completed: 'completed',
};

export const statusLabelMap: Record<string, string> = {
  draft: '草稿',
  pending_verification: '待核验',
  doctor_verified: '医生已核验',
  verification_failed: '核验失败',
  returned_for_correction: '退回补正',
  supervisor_reviewed: '主管已复核',
  verification_completed: '核验完成',
};

export const roleLabelMap: Record<string, string> = {
  optometrist: '验光师',
  doctor: '眼科医生',
  supervisor: '运营主管',
};
