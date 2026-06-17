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
  status: string;
}

export interface StatsSummary {
  total: number;
  pending_correction: number;
  under_review: number;
  completed: number;
  rejected: number;
}

export interface StationBreakdown {
  station: string;
  normal: number;
  urgent: number;
  critical: number;
  total: number;
}
