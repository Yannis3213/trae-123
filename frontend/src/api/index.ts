export interface User {
  id: number;
  username: string;
  first_name: string;
  last_name: string;
  role: string;
  role_display: string;
}

export interface Attachment {
  id: number;
  file_name: string;
  file_path: string;
  file_size: number;
  file_type: string;
  uploaded_by?: string;
  uploaded_at: string;
}

export interface LoadingConfirmation {
  id: number;
  loading_date?: string;
  loading_address: string;
  container_no: string;
  seal_no: string;
  driver_name: string;
  driver_phone: string;
  truck_plate: string;
  actual_qty: number;
  actual_weight: number;
  actual_volume: number;
  packing_list_attached: boolean;
  commercial_invoice_attached: boolean;
  confirmed: boolean;
  confirmed_by?: string;
  confirmed_at?: string;
  opinion: string;
  evidence: string;
  remark: string;
}

export interface BookingRegistration {
  id: number;
  so_no: string;
  carrier: string;
  booking_fee: number;
  ocean_freight: number;
  currency: string;
  registered: boolean;
  registered_by?: string;
  registered_at?: string;
  opinion: string;
  evidence: string;
  remark: string;
}

export interface OperationRecord {
  id: number;
  action: string;
  action_display: string;
  operator?: string;
  operator_role: string;
  operator_role_display: string;
  from_status: string;
  to_status: string;
  from_status_display: string;
  to_status_display: string;
  opinion: string;
  remark: string;
  evidence: string;
  exception_reason: string;
  created_at: string;
}

export interface BookingApplication {
  id: number;
  booking_no: string;
  customer_name: string;
  shipper: string;
  consignee: string;
  notify_party: string;
  pol: string;
  pod: string;
  final_dest: string;
  vessel: string;
  voyage: string;
  etd?: string;
  eta?: string;
  container_type: string;
  container_qty: number;
  cargo_desc: string;
  weight: number;
  volume: number;
  status: string;
  status_display: string;
  version: number;
  sales_person?: string;
  handler?: string;
  last_handler?: string;
  last_opinion: string;
  audit_remark: string;
  created_at: string;
  updated_at: string;
  synced_at?: string;
  loading_confirmation?: LoadingConfirmation;
  registration?: BookingRegistration;
  allowed_actions: string[];
}

export interface BookingDetail extends BookingApplication {
  attachments: Attachment[];
  operation_records: OperationRecord[];
}

export interface BookingListResponse {
  total: number;
  items: BookingApplication[];
}

export interface Statistics {
  pending_review: number;
  review_passed: number;
  synced: number;
  needs_correction: number;
  rejected: number;
  total: number;
}

export interface BatchImportItem {
  id: number;
  booking_no: string;
  row_index: number;
  raw_data: Record<string, any>;
  result_type: string;
  result_type_display: string;
  failure_reason: string;
  failure_reason_display: string;
  failure_detail: string;
  retry_count: number;
}

export interface BatchImportResult {
  import_id: number;
  import_no: string;
  total: number;
  success: number;
  failed: number;
  new_count: number;
  overwrite_count: number;
  conflict_count: number;
  items: BatchImportItem[];
}

const API_BASE = '/api';

const FAILURE_REASON_MAP: Record<string, string> = {
  old_version: '版本冲突',
  unauthorized: '越权操作',
  status_conflict: '状态冲突',
  missing_evidence: '缺少证据',
  validation_error: '校验错误',
};

export function parseActionError(msg: string): string {
  try {
    const parsed = JSON.parse(msg);
    if (parsed.failure_reason) {
      const reason = FAILURE_REASON_MAP[parsed.failure_reason] || parsed.failure_reason;
      return `${reason}：${parsed.failure_detail || ''}`;
    }
  } catch {}
  return msg;
}

async function request<T>(url: string, options: RequestInit = {}): Promise<T> {
  const isFormData = options.body instanceof FormData;
  const defaultHeaders: Record<string, string> = {};
  if (!isFormData) {
    defaultHeaders['Content-Type'] = 'application/json';
  }

  const res = await fetch(`${API_BASE}${url}`, {
    ...options,
    credentials: 'include',
    headers: {
      ...defaultHeaders,
      ...options.headers,
    },
  });

  if (!res.ok) {
    let msg = `请求失败 (${res.status})`;
    try {
      const data = await res.json();
      if (data.detail) {
        msg = parseActionError(data.detail);
      }
    } catch {}
    throw new Error(msg);
  }

  if (res.status === 204) {
    return {} as T;
  }

  return res.json();
}

export const authApi = {
  login: (username: string, password: string) =>
    request<{ token: string; user: User }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    }),

  me: () => request<User>('/auth/me'),

  logout: () =>
    request<{ message: string }>('/auth/logout', {
      method: 'POST',
    }),
};

export const bookingApi = {
  list: (params: { status?: string; keyword?: string; page?: number; page_size?: number } = {}) => {
    const searchParams = new URLSearchParams();
    if (params.status) searchParams.set('status', params.status);
    if (params.keyword) searchParams.set('keyword', params.keyword);
    if (params.page) searchParams.set('page', String(params.page));
    if (params.page_size) searchParams.set('page_size', String(params.page_size));
    const qs = searchParams.toString();
    return request<BookingListResponse>(`/bookings${qs ? `?${qs}` : ''}`);
  },

  get: (id: number) => request<BookingDetail>(`/bookings/${id}`),

  create: (data: any) =>
    request<BookingApplication>('/bookings', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  update: (id: number, data: any) =>
    request<BookingApplication>(`/bookings/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),

  updateLoading: (id: number, data: any) =>
    request<LoadingConfirmation>(`/bookings/${id}/loading`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),

  confirmLoading: (id: number, version: number, opinion = '', evidence = '', remark = '') =>
    request<LoadingConfirmation>(`/bookings/${id}/loading/confirm`, {
      method: 'POST',
      body: JSON.stringify({ version, opinion, evidence, remark }),
    }),

  updateRegistration: (id: number, data: any) =>
    request<BookingRegistration>(`/bookings/${id}/registration`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),

  registerBooking: (id: number, version: number, data: { so_no?: string; carrier?: string; booking_fee?: number; ocean_freight?: number; currency?: string; opinion?: string; remark?: string; evidence?: string }) =>
    request<BookingRegistration>(`/bookings/${id}/registration/register`, {
      method: 'POST',
      body: JSON.stringify({ version, ...data }),
    }),

  correct: (id: number, version: number, data: any) =>
    request<BookingDetail>(`/bookings/${id}/correction`, {
      method: 'POST',
      body: JSON.stringify({ version, ...data }),
    }),

  review: (id: number, version: number, data: { passed: boolean; opinion?: string; remark?: string; evidence?: string }) =>
    request<BookingDetail>(`/bookings/${id}/review`, {
      method: 'POST',
      body: JSON.stringify({ version, ...data }),
    }),

  handle: (id: number, version: number, data: { action: string; opinion?: string; remark?: string; evidence?: string }) =>
    request<BookingDetail>(`/bookings/${id}/handle`, {
      method: 'POST',
      body: JSON.stringify({ version, ...data }),
    }),

  listAttachments: (id: number) => request<Attachment[]>(`/bookings/${id}/attachments`),

  uploadAttachment: (id: number, file: File, remark = '') => {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('remark', remark);
    return request<Attachment>(`/bookings/${id}/attachments`, {
      method: 'POST',
      body: formData,
    });
  },
};

export const batchApi = {
  import: (file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    return request<BatchImportResult>('/batch/import', {
      method: 'POST',
      body: formData,
    });
  },

  list: (params: { page?: number; page_size?: number } = {}) => {
    const searchParams = new URLSearchParams();
    if (params.page) searchParams.set('page', String(params.page));
    if (params.page_size) searchParams.set('page_size', String(params.page_size));
    const qs = searchParams.toString();
    return request<any[]>(`/batch/imports${qs ? `?${qs}` : ''}`);
  },

  get: (id: number) => request<any>(`/batch/imports/${id}`),

  retry: (importId: number, itemIds: number[]) =>
    request<BatchImportResult>(`/batch/imports/${importId}/retry`, {
      method: 'POST',
      body: JSON.stringify({ item_ids: itemIds }),
    }),

  getRetries: (importId: number, itemId: number) =>
    request<any[]>(`/batch/imports/${importId}/items/${itemId}/retries`),
};

export const statisticsApi = {
  get: () => request<Statistics>('/statistics'),
};

export const userApi = {
  list: () => request<User[]>('/users'),
};

export function getStatusTagClass(status: string): string {
  const map: Record<string, string> = {
    pending_review: 'tag-blue',
    review_passed: 'tag-green',
    synced: 'tag-purple',
    needs_correction: 'tag-orange',
    rejected: 'tag-red',
  };
  return map[status] || 'tag-gray';
}

export function formatDate(dateStr?: string): string {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('zh-CN');
}

export function formatDateTime(dateStr?: string): string {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return dateStr;
  return d.toLocaleString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}
