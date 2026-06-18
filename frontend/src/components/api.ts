import axios, { type AxiosInstance } from 'axios';

const API_BASE = import.meta.env.DEV ? 'http://localhost:8005' : '';

export interface ApiResponse<T> {
  code: number;
  message?: string;
  data?: T;
}

export interface User {
  id: number;
  username: string;
  name: string;
  role: 'customer_service' | 'engineering_supervisor' | 'park_manager';
  role_name: string;
}

export interface DecorationOrder {
  id: number;
  order_no: string;
  enterprise_name: string;
  park_name: string;
  building_no: string | null;
  floor_no: string | null;
  room_no: string | null;
  decoration_area: number | null;
  construction_type: string;
  applicant_name: string | null;
  applicant_phone: string | null;
  planned_start_date: string | null;
  planned_end_date: string | null;
  status: string;
  status_name: string;
  current_stage: 'registration' | 'verification' | 'review';
  current_stage_name: string;
  current_handler_role: string | null;
  current_handler_name: string | null;
  created_by: number | null;
  created_by_name: string | null;
  created_at: string;
  updated_at: string;
  attachments?: Attachment[];
  process_records?: ProcessRecord[];
  exceptions?: ExceptionReason[];
}

export interface Attachment {
  id: number;
  order_id: number;
  stage: 'registration' | 'verification' | 'review';
  stage_name: string;
  file_name: string;
  file_path: string;
  file_type: string | null;
  file_size: number | null;
  uploaded_by: number | null;
  uploaded_by_name: string | null;
  evidence_type: string | null;
  description: string | null;
  url: string;
  created_at: string;
}

export type ToastType = 'success' | 'error' | 'info' | 'warning';

export interface ProcessRecord {
  id: number;
  order_id: number;
  stage: string;
  stage_name: string;
  action: string;
  action_type: string;
  operator_id: number | null;
  operator_name: string | null;
  operator_role: string | null;
  content: string | null;
  evidence_description: string | null;
  exception_reason: string | null;
  created_at: string;
}

export interface ExceptionReason {
  id: number;
  order_id: number;
  stage: string;
  stage_name: string;
  reason_code: string | null;
  reason_text: string;
  category: string | null;
  raised_by: number | null;
  raised_by_name: string | null;
  resolved: boolean;
  resolved_by: number | null;
  resolved_by_name: string | null;
  resolved_at: string | null;
  resolution_note: string | null;
  created_at: string;
}

export interface ImportResult {
  row_index: number;
  order_no: string;
  result: 'new' | 'overwrite' | 'conflict' | 'failed' | 'skipped';
  error_message?: string | null;
  existing_id?: number | null;
  raw_data?: any;
}

export interface OrderListResponse {
  list: DecorationOrder[];
  total: number;
  page: number;
  page_size: number;
  status_stats: {
    pending_accept: number;
    accepted: number;
    passed: number;
    total: number;
  };
}

function createApi(): AxiosInstance {
  const instance = axios.create({
    baseURL: API_BASE,
    timeout: 30000,
  });

  instance.interceptors.request.use((config) => {
    const stored = localStorage.getItem('decoration_current_user');
    if (stored) {
      try {
        const user = JSON.parse(stored);
        if (user.id && user.username) {
          config.headers.set('X-User-Id', String(user.id));
          config.headers.set('X-Username', user.username);
        }
      } catch { /* ignore */ }
    }
    return config;
  });

  instance.interceptors.response.use(
    (response) => response.data,
    (error) => {
      console.error('[API Error]', error.message, error.response?.data);
      return Promise.reject(error);
    }
  );

  return instance;
}

const api = createApi();

export const decorationApi = {
  getDemoUsers: () =>
    api.get<any, ApiResponse<User[]>>('/api/users/demo'),
  login: (username: string) =>
    api.post<any, ApiResponse<User>>('/api/users/login', { username }),
  listOrders: (params: {
    status?: string;
    stage?: string;
    handler_role?: string;
    keyword?: string;
    park_name?: string;
    page?: number;
    page_size?: number;
  }) =>
    api.get<any, ApiResponse<OrderListResponse>>('/api/orders', { params }),
  getOrder: (id: number) =>
    api.get<any, ApiResponse<DecorationOrder>>(`/api/orders/${id}`),
  createOrder: (data: Partial<DecorationOrder>) =>
    api.post<any, ApiResponse<{ id: number; order_no: string }>>('/api/orders', data),
  updateOrder: (id: number, data: Partial<DecorationOrder>) =>
    api.put<any, ApiResponse<{ id: number }>>(`/api/orders/${id}`, data),
  acceptOrder: (id: number) =>
    api.post<any, ApiResponse<any>>(`/api/orders/${id}/accept`),
  submitReview: (id: number, data?: { review_content?: string; evidence_description?: string }) =>
    api.post<any, ApiResponse<any>>(`/api/orders/${id}/submit-review`, data),
  markSupplement: (id: number, data: {
    reason_text: string;
    category?: string;
    supplement_stage?: string;
    reason_code?: string;
  }) =>
    api.post<any, ApiResponse<any>>(`/api/orders/${id}/supplement`, data),
  finalPass: (id: number, data?: { archive_note?: string }) =>
    api.post<any, ApiResponse<any>>(`/api/orders/${id}/final-pass`),
  previewImport: (data: { records: any[]; import_type: string }) =>
    api.post<any, ApiResponse<{ preview_results: ImportResult[]; summary: any }>>('/api/imports/preview', data),
  executeImport: (data: {
    records: any[];
    import_type: string;
    file_name?: string;
    import_details?: ImportResult[];
  }) =>
    api.post<any, ApiResponse<any>>('/api/imports/execute', data),
  listImportRecords: (params?: { page?: number; page_size?: number }) =>
    api.get<any, ApiResponse<any>>('/api/imports/records', { params }),
  getImportRecordDetails: (id: number) =>
    api.get<any, ApiResponse<any>>(`/api/imports/records/${id}/details`),
  retryImport: (detailId: number, import_type?: string) =>
    api.post<any, ApiResponse<any>>(`/api/imports/retry/${detailId}`, { import_type }),
  getAuditLogs: (params?: any) =>
    api.get<any, ApiResponse<any>>('/api/audit/logs', { params }),
  getOrderTimeline: (orderId: number) =>
    api.get<any, ApiResponse<any>>(`/api/audit/order/${orderId}/timeline`),
  listAttachments: (orderId: number, stage?: string) =>
    api.get<any, ApiResponse<Attachment[]>>(`/api/orders/${orderId}/attachments`, { params: { stage } }),
  uploadAttachment: (orderId: number, formData: FormData) => {
    const stored = localStorage.getItem('decoration_current_user');
    const headers: Record<string, string> = {};
    if (stored) {
      try {
        const user = JSON.parse(stored);
        if (user.id && user.username) {
          headers['X-User-Id'] = String(user.id);
          headers['X-Username'] = user.username;
        }
      } catch { /* ignore */ }
    }
    return axios.post(`${API_BASE}/api/orders/${orderId}/attachments`, formData, {
      headers: { 'Content-Type': 'multipart/form-data', ...headers },
      timeout: 60000,
    }).then(r => r.data);
  },
  deleteAttachment: (orderId: number, attId: number) =>
    api.delete<any, ApiResponse<any>>(`/api/orders/${orderId}/attachments/${attId}`),
  completeSupplement: (orderId: number, data?: { resolution_note?: string; supplement_note?: string }) =>
    api.post<any, ApiResponse<any>>(`/api/orders/${orderId}/complete-supplement`, data),
};
