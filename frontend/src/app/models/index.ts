export interface User {
  id: number;
  username: string;
  realName: string;
  role: string;
  roleName: string;
  department: string;
  phone?: string;
}

export interface ApiResponse<T = any> {
  code: number;
  message: string;
  data: T;
}

export interface EquipmentOrder {
  id: number;
  order_no: string;
  title: string;
  applicant: string;
  applicant_dept: string;
  applicant_phone: string;
  venue: string;
  borrow_date: string;
  return_date: string;
  deadline: string;
  priority: string;
  status: string;
  statusName: string;
  version: number;
  current_handler: string;
  responsible_person: string;
  registrar: string;
  supervisor: string;
  manager: string;
  batch_no: string;
  source: string;
  offline_ledger_no: string;
  borrow_purpose: string;
  equipment_count: number;
  total_value: number;
  has_loss: number;
  loss_amount: number;
  return_status: string;
  acceptance_result: string;
  loss_confirmation: string;
  handling_opinion: string;
  audit_remark: string;
  exception_reason: string;
  created_at: string;
  updated_at: string;
  items?: EquipmentItem[];
  processingRecords?: ProcessingRecord[];
  auditLogs?: AuditLog[];
  exceptionLogs?: ExceptionLog[];
  attachments?: any[];
  allowedActions?: AllowedAction[];
}

export interface EquipmentItem {
  id: number;
  order_id: number;
  order_no: string;
  equipment_name: string;
  equipment_code: string;
  specification: string;
  quantity: number;
  unit: string;
  unit_price: number;
  total_price: number;
  borrow_condition: string;
  return_condition: string;
  is_damaged: number;
  damage_description: string;
  loss_amount: number;
  remark: string;
  created_at: string;
}

export interface ProcessingRecord {
  id: number;
  order_id: number;
  order_no: string;
  action: string;
  from_status: string;
  to_status: string;
  processor: string;
  processor_role: string;
  processing_opinion: string;
  processing_time: string;
  evidence_ids: string;
  version: number;
  remark: string;
}

export interface AuditLog {
  id: number;
  order_id: number;
  order_no: string;
  action: string;
  operator: string;
  operator_role: string;
  old_value: string;
  new_value: string;
  audit_remark: string;
  operation_time: string;
  ip_address: string;
  user_agent: string;
}

export interface ExceptionLog {
  id: number;
  order_id: number;
  order_no: string;
  exception_type: string;
  exception_code: string;
  exception_message: string;
  exception_detail: string;
  operator: string;
  operator_role: string;
  evidence_type: string;
  created_at: string;
  resolved: number;
  resolved_at: string;
  resolved_by: string;
}

export interface AllowedAction {
  action: string;
  label: string;
  roles: string[];
}

export interface PageResult<T> {
  list: T[];
  total: number;
  page: number;
  pageSize: number;
}

export interface OrderQueryParams {
  page?: number;
  pageSize?: number;
  status?: string;
  responsiblePerson?: string;
  priority?: string;
  deadlineFrom?: string;
  deadlineTo?: string;
  keyword?: string;
  venue?: string;
  myTasks?: boolean;
}

export interface ImportBatch {
  id: number;
  batch_no: string;
  source: string;
  import_type: string;
  total_count: number;
  success_count: number;
  fail_count: number;
  import_user: string;
  import_time: string;
  remark: string;
}
