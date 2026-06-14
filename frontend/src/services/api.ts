import {
  type LoginRequest,
  type TokenResponse,
  type User,
  type ColdChainOutboundOrder,
  type ColdChainOutboundOrderDetail,
  type ColdChainOutboundOrderCreate,
  type OrderTransitionRequest,
  type BatchProcessingRequest,
  type BatchProcessingResponse,
  type StatisticsResponse,
  type ListResponse,
  type ListFilterParams,
  type AuditRemarkCreate,
  type AuditRemark,
} from '~/types';

const API_BASE_URL = '/api';

function getAuthHeaders(): HeadersInit {
  const token = localStorage.getItem('access_token');
  return {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

async function handleResponse<T>(response: Response): Promise<T> {
  if (!response.ok) {
    let errorMessage = `HTTP ${response.status}`;
    try {
      const errorData = await response.json();
      errorMessage = errorData.detail || errorData.message || errorMessage;
    } catch {
      // ignore
    }
    throw new Error(errorMessage);
  }
  if (response.status === 204) {
    return {} as T;
  }
  return response.json();
}

export const authApi = {
  async login(data: LoginRequest): Promise<TokenResponse> {
    const response = await fetch(`${API_BASE_URL}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    return handleResponse<TokenResponse>(response);
  },

  async getMe(): Promise<User> {
    const response = await fetch(`${API_BASE_URL}/auth/me`, {
      headers: getAuthHeaders(),
    });
    return handleResponse<User>(response);
  },

  logout(): void {
    localStorage.removeItem('access_token');
    localStorage.removeItem('user');
  },

  setToken(token: string): void {
    localStorage.setItem('access_token', token);
  },

  getToken(): string | null {
    return localStorage.getItem('access_token');
  },

  setUser(user: User): void {
    localStorage.setItem('user', JSON.stringify(user));
  },

  getUser(): User | null {
    const userStr = localStorage.getItem('user');
    return userStr ? JSON.parse(userStr) : null;
  },
};

export const ordersApi = {
  async create(data: ColdChainOutboundOrderCreate): Promise<ColdChainOutboundOrder> {
    const response = await fetch(`${API_BASE_URL}/cold-chain-outbound-orders`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify(data),
    });
    return handleResponse<ColdChainOutboundOrder>(response);
  },

  async getList(params?: ListFilterParams): Promise<ListResponse<ColdChainOutboundOrder>> {
    const searchParams = new URLSearchParams();
    if (params) {
      Object.entries(params).forEach(([key, value]) => {
        if (value !== undefined && value !== null && value !== '') {
          searchParams.append(key, String(value));
        }
      });
    }
    const queryString = searchParams.toString();
    const url = `${API_BASE_URL}/cold-chain-outbound-orders${queryString ? `?${queryString}` : ''}`;
    const response = await fetch(url, {
      headers: getAuthHeaders(),
    });
    return handleResponse<ListResponse<ColdChainOutboundOrder>>(response);
  },

  async getStatistics(): Promise<StatisticsResponse> {
    const response = await fetch(`${API_BASE_URL}/cold-chain-outbound-orders/statistics`, {
      headers: getAuthHeaders(),
    });
    return handleResponse<StatisticsResponse>(response);
  },

  async getDetail(orderId: number): Promise<ColdChainOutboundOrderDetail> {
    const response = await fetch(`${API_BASE_URL}/cold-chain-outbound-orders/${orderId}`, {
      headers: getAuthHeaders(),
    });
    return handleResponse<ColdChainOutboundOrderDetail>(response);
  },

  async transition(data: OrderTransitionRequest): Promise<ColdChainOutboundOrderDetail> {
    const response = await fetch(`${API_BASE_URL}/cold-chain-outbound-orders/transition`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify(data),
    });
    return handleResponse<ColdChainOutboundOrderDetail>(response);
  },

  async batchProcess(data: BatchProcessingRequest): Promise<BatchProcessingResponse> {
    const response = await fetch(`${API_BASE_URL}/cold-chain-outbound-orders/batch-process`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify(data),
    });
    return handleResponse<BatchProcessingResponse>(response);
  },

  async uploadAttachment(
    orderId: number,
    file: File,
    node: string,
    isRequired: boolean
  ): Promise<any> {
    const formData = new FormData();
    formData.append('file', file);
    const url = `${API_BASE_URL}/cold-chain-outbound-orders/${orderId}/attachments?node=${node}&is_required=${isRequired}`;
    const token = localStorage.getItem('access_token');
    const response = await fetch(url, {
      method: 'POST',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: formData,
    });
    return handleResponse(response);
  },

  async addAuditRemark(orderId: number, remark: string): Promise<AuditRemark> {
    const data: AuditRemarkCreate = {
      order_id: orderId,
      remark,
      created_by: '',
    };
    const response = await fetch(`${API_BASE_URL}/cold-chain-outbound-orders/${orderId}/audit-remarks`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify(data),
    });
    return handleResponse<AuditRemark>(response);
  },

  async getUsers(): Promise<User[]> {
    const response = await fetch(`${API_BASE_URL}/users`, {
      headers: getAuthHeaders(),
    });
    return handleResponse<User[]>(response);
  },

  async healthCheck(): Promise<{ status: string; message: string }> {
    const response = await fetch(`${API_BASE_URL}/health`);
    return handleResponse(response);
  },
};
