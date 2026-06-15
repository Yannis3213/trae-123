export type BatchResultStatus = 'success' | 'failed' | 'pending';

export interface BatchImportResult {
  id: string;
  batch_id: string;
  row_index: number;
  status: BatchResultStatus;
  order_no?: string;
  error_message?: string;
  data: Record<string, unknown>;
}

export interface BatchProcessResponse {
  batch_id: string;
  total: number;
  success: number;
  failed: number;
  results: BatchImportResult[];
}

export interface DashboardStats {
  total_count: number;
  draft_count: number;
  submitted_count: number;
  reviewing_count: number;
  returned_count: number;
  rechecking_count: number;
  archived_count: number;
  overdue_count: number;
}
