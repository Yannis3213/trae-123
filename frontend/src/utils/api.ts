import type {
  ApiResponse,
  SpecialServiceOrder,
  OrderListResponse,
  OrderDetailResponse,
  BatchResult,
  Statistics,
  User,
  BatchOperationRecord,
  DiffSnapshot,
} from './types';

const API_BASE = '/api';

function getAuthToken(): string | null {
  if (typeof window !== 'undefined' && window.localStorage) {
    return window.localStorage.getItem('auth_token');
  }
  return null;
}

async function request<T>(url: string, options: RequestInit = {}): Promise<T> {
  const token = getAuthToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> || {}),
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${url}`, {
    ...options,
    headers,
  });

  const data = await res.json() as ApiResponse<T>;
  if (data.code !== 0) {
    throw new Error(data.message || '请求失败');
  }
  return data.data;
}

export const api = {
  login: (username: string, password: string) =>
    request<{ user: User; token: string }>('/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    }),

  getUsers: () => request<User[]>('/users'),

  simulateUser: (username: string) =>
    request<{ user: User; token: string }>('/simulate-user', {
      method: 'POST',
      body: JSON.stringify({ username }),
    }),

  getOrders: (params: Record<string, any> = {}) => {
    const query = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') {
        query.append(key, String(value));
      }
    });
    return request<OrderListResponse>(`/orders?${query.toString()}`);
  },

  getOrderDetail: (id: string) =>
    request<OrderDetailResponse>(`/orders/${id}`),

  executeAction: (id: string, data: {
    action_type: string;
    remark?: string;
    reject_reason?: string;
    result?: string;
  }) =>
    request<{ order: SpecialServiceOrder; operator: string; operator_role: string }>(`/orders/${id}/action`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  batchExecuteAction: (orderIds: string[], actionType: string, data?: {
    remark?: string;
    reject_reason?: string;
    result?: string;
  }) =>
    request<BatchResult>('/orders/batch/action', {
      method: 'POST',
      body: JSON.stringify({
        order_ids: orderIds,
        action_type: actionType,
        ...(data || {}),
      }),
    }),

  getStatistics: () => request<Statistics>('/statistics'),

  getBatchOperations: (params: Record<string, any> = {}) => {
    const query = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') {
        query.append(key, String(value));
      }
    });
    return request<{ list: BatchOperationRecord[]; page: number; page_size: number }>(`/batch-operations?${query.toString()}`);
  },

  getBatchOperation: (id: string) =>
    request<BatchOperationRecord>(`/batch-operations/${id}`),

  getOrderDiffSnapshot: (orderId: string) =>
    request<DiffSnapshot>(`/orders/${orderId}/diff-snapshot`),
};

export function formatDate(dateStr: string): string {
  if (!dateStr) return '';
  const date = new Date(dateStr);
  if (isNaN(date.getTime())) return dateStr;
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${year}-${month}-${day} ${hours}:${minutes}`;
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
  return (bytes / (1024 * 1024)).toFixed(2) + ' MB';
}
