export interface ImportBatch {
  id: number;
  batch_no: string;
  file_name: string;
  total_count: number;
  success_count: number;
  fail_count: number;
  imported_by: string;
  imported_at: string;
  source: string;
}

export interface ImportResult {
  id: number;
  batch_no: string;
  row_index: number;
  order_no: string;
  order_id: number;
  success: boolean;
  message: string;
  title: string;
  sku: string;
  quantity: number;
}

export interface BatchImportItem {
  order_no?: string;
  title: string;
  sku: string;
  quantity: number;
  reason?: string;
  source_type?: string;
  batch_no?: string;
  offline_ledger?: string;
  description?: string;
}

export interface BatchImportRequest {
  file_name?: string;
  source?: string;
  items: BatchImportItem[];
}

export interface BatchImportResponse {
  batch_no: string;
  total_count: number;
  success_count: number;
  fail_count: number;
  results: BatchProcessResult[];
}

export interface BatchProcessItem {
  id: number;
  version: number;
  action: string;
  remark?: string;
  reason_type?: string;
  reason?: string;
  detail?: string;
}

export interface BatchProcessRequest {
  items: BatchProcessItem[];
}

export interface BatchProcessResult {
  id: number;
  order_id?: number;
  success: boolean;
  message: string;
}

export interface BatchResultsResponse {
  batch: ImportBatch;
  results: ImportResult[];
}

export interface BatchRetryResponse {
  batch_no: string;
  total_count: number;
  success_count: number;
  fail_count: number;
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
