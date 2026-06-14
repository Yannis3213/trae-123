import type {
  LoginResponse,
  UserInfo,
  OrderListResponse,
  InspectionOrderDetail,
  ProcessOrderRequest,
  BatchProcessRequest,
  BatchProcessResponse,
  StatisticsSummary,
  CreateOrderRequest,
} from './types';

const API_BASE = '/api';

function getToken(): string | null {
  return localStorage.getItem('auth_token');
}

function getHeaders(): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  const token = getToken();
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  return headers;
}

async function handleResponse<T>(response: Response): Promise<T> {
  if (!response.ok) {
    let errorMessage = `HTTP ${response.status}`;
    try {
      const errorData = await response.json();
      errorMessage = errorData.message || errorMessage;
    } catch (_) {
      // ignore
    }
    throw new Error(errorMessage);
  }
  return response.json();
}

export const api = {
  login: async (username: string, password: string): Promise<LoginResponse> => {
    const response = await fetch(`${API_BASE}/auth/login`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ username, password }),
    });
    return handleResponse<LoginResponse>(response);
  },

  getMe: async (): Promise<UserInfo> => {
    const response = await fetch(`${API_BASE}/auth/me`, {
      headers: getHeaders(),
    });
    return handleResponse<UserInfo>(response);
  },

  listOrders: async (params: {
    page?: number;
    page_size?: number;
    status?: string;
    priority?: string;
    work_type?: string;
    keyword?: string;
    overdue_status?: string;
  } = {}): Promise<OrderListResponse> => {
    const searchParams = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null) {
        searchParams.append(key, String(value));
      }
    });
    const response = await fetch(`${API_BASE}/orders?${searchParams.toString()}`, {
      headers: getHeaders(),
    });
    return handleResponse<OrderListResponse>(response);
  },

  getOrderDetail: async (id: number): Promise<InspectionOrderDetail> => {
    const response = await fetch(`${API_BASE}/orders/${id}`, {
      headers: getHeaders(),
    });
    return handleResponse<InspectionOrderDetail>(response);
  },

  createOrder: async (req: CreateOrderRequest): Promise<number> => {
    const response = await fetch(`${API_BASE}/orders`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(req),
    });
    return handleResponse<number>(response);
  },

  processOrder: async (req: ProcessOrderRequest): Promise<{ success: boolean; message: string }> => {
    const response = await fetch(`${API_BASE}/orders/process`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(req),
    });
    return handleResponse<{ success: boolean; message: string }>(response);
  },

  batchProcess: async (req: BatchProcessRequest): Promise<BatchProcessResponse> => {
    const response = await fetch(`${API_BASE}/orders/batch-process`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(req),
    });
    return handleResponse<BatchProcessResponse>(response);
  },

  getStatistics: async (): Promise<StatisticsSummary> => {
    const response = await fetch(`${API_BASE}/statistics/summary`, {
      headers: getHeaders(),
    });
    return handleResponse<StatisticsSummary>(response);
  },
};

export interface CreateOrderRequest {
  title: string;
  description?: string;
  equipment_code: string;
  equipment_name: string;
  priority: string;
  deadline: string;
  responsible_person: string;
  work_type: string;
  abnormal_tags?: string[];
}
