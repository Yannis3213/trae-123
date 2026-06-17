export interface User {
  id: number;
  username: string;
  name: string;
  role: 'site_duty_officer' | 'ops_engineer' | 'ops_manager';
  station_id: number;
}

export interface Requisition {
  id: number;
  requisition_no: string;
  spare_part_name: string;
  spare_part_code: string;
  quantity: number;
  urgency: 'normal' | 'urgent' | 'critical';
  status: 'pending_correction' | 'under_review' | 'completed' | 'rejected';
  scenario: 'normal' | 'out_of_stock' | 'timeout' | 'returned' | 'conflict';
  station: string;
  applicant: string;
  purpose: string;
  remark: string;
  can_action: string[];
  created_at: string;
  updated_at: string;
}

export interface RequisitionDetail extends Requisition {
  tracks: Track[];
  attachments: Attachment[];
}

export interface Track {
  id: number;
  requisition_id: number;
  action: string;
  operator: string;
  actor_role: string;
  remark: string;
  created_at: string;
}

export interface Attachment {
  id: number;
  requisition_id: number;
  filename: string;
  file_path: string;
  uploaded_by: number;
  uploaded_at: string;
}

export interface ImportBatch {
  id: number;
  batch_no: string;
  mode: 'create' | 'overwrite' | 'conflict';
  total: number;
  success: number;
  fail: number;
  skip: number;
  status: 'processing' | 'completed' | 'failed';
  created_at: string;
}

export interface ImportRetry {
  id: number;
  import_id: number;
  data: string;
  error: string;
  retry_count: number;
  retried: boolean;
  status: 'pending' | 'success' | 'exhausted';
}

export interface ImportAuditLog {
  id: number;
  import_id: number;
  requisition_id: number;
  requisition_no: string;
  action: string;
  detail: string;
  actor_id: number;
  created_at: string;
}

export interface StatsSummary {
  total: number;
  pending_correction: number;
  under_review: number;
  completed: number;
  rejected: number;
  normal: number;
  out_of_stock: number;
  timeout: number;
  returned: number;
  conflict: number;
}

export interface StationBreakdown {
  station: string;
  normal: number;
  urgent: number;
  critical: number;
  total: number;
}

export interface SparePartApplication {
  id: number;
  station_id: number;
  requisition_no: string;
  part_name: string;
  quantity: number;
  status: string;
  created_at: string;
}

export interface MaintenanceUsage {
  id: number;
  station_id: number;
  requisition_no: string;
  part_name: string;
  quantity: number;
  equipment: string;
  created_at: string;
}

export interface InventoryWriteback {
  id: number;
  station_id: number;
  requisition_no: string;
  part_name: string;
  quantity_change: number;
  reason: string;
  created_at: string;
}
