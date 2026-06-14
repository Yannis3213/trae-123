import type { ApiResponse, AuthToken, DishOrder, BatchProcessRequest, BatchProcessResult } from '../types';

const API_BASE = '/api';

class ApiClient {
  private token: string | null = null;

  setToken(token: string) {
    this.token = token;
    localStorage.setItem('auth_token', token);
  }

  clearToken() {
    this.token = null;
    localStorage.removeItem('auth_token');
  }

  getToken(): string | null {
    if (!this.token) {
      this.token = localStorage.getItem('auth_token');
    }
    return this.token;
  }

  private async request<T>(
    method: string,
    url: string,
    data?: any,
    options?: { skipAuth?: boolean }
  ): Promise<ApiResponse<T>> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };

    if (!options?.skipAuth) {
      const token = this.getToken();
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }
    }

    const config: RequestInit = {
      method,
      headers,
    };

    if (data && method !== 'GET') {
      config.body = JSON.stringify(data);
    }

    try {
      const response = await fetch(`${API_BASE}${url}`, config);
      const result = await response.json();
      return result;
    } catch (error: any) {
      return {
        success: false,
        error: {
          type: 'DATA_CONFLICT',
          message: error.message || '网络请求失败',
        },
      };
    }
  }

  async login(username: string, password: string): Promise<ApiResponse<{ token: string; user: AuthToken }>> {
    return this.request('POST', '/auth/login', { username, password }, { skipAuth: true });
  }

  async getCurrentUser(): Promise<ApiResponse<AuthToken>> {
    return this.request('GET', '/auth/me');
  }

  async getOrders(filters?: {
    status?: string;
    priority?: string;
    handlerId?: string;
    creatorId?: string;
    deadlineFrom?: string;
    deadlineTo?: string;
    keyword?: string;
  }): Promise<ApiResponse<DishOrder[]>> {
    const params = new URLSearchParams();
    if (filters) {
      Object.entries(filters).forEach(([key, value]) => {
        if (value) params.append(key, value);
      });
    }
    const queryString = params.toString();
    return this.request('GET', `/orders${queryString ? `?${queryString}` : ''}`);
  }

  async getOrderDetail(id: string): Promise<ApiResponse<{
    order: DishOrder;
    records: any[];
    attachments: any[];
    exceptions: any[];
  }>> {
    return this.request('GET', `/orders/${id}`);
  }

  async createOrder(data: Partial<DishOrder>): Promise<ApiResponse<DishOrder>> {
    return this.request('POST', '/orders', data);
  }

  async updateOrder(id: string, data: Partial<DishOrder> & { version: number }): Promise<ApiResponse<DishOrder>> {
    return this.request('PUT', `/orders/${id}`, data);
  }

  async submitOrder(id: string, version: number, remark?: string): Promise<ApiResponse<DishOrder>> {
    return this.request('POST', `/orders/${id}/submit`, { version, remark });
  }

  async verifyOrder(id: string, version: number, remark?: string): Promise<ApiResponse<DishOrder>> {
    return this.request('POST', `/orders/${id}/verify`, { version, remark });
  }

  async reviewOrder(id: string, version: number, remark?: string): Promise<ApiResponse<DishOrder>> {
    return this.request('POST', `/orders/${id}/review`, { version, remark });
  }

  async rejectOrder(id: string, version: number, remark: string): Promise<ApiResponse<DishOrder>> {
    return this.request('POST', `/orders/${id}/reject`, { version, remark });
  }

  async batchProcess(request: BatchProcessRequest): Promise<ApiResponse<BatchProcessResult>> {
    return this.request('POST', '/orders/batch', request);
  }

  async getStatistics(): Promise<ApiResponse<Record<string, number>>> {
    return this.request('GET', '/orders/statistics');
  }

  async importBatch(batchNo: string, source: string, orders: any[]): Promise<ApiResponse<any>> {
    return this.request('POST', '/orders/import', { batchNo, source, orders });
  }

  async getBatch(batchId: string): Promise<ApiResponse<any>> {
    return this.request('GET', `/orders/import/${batchId}`);
  }

  async getHealth(): Promise<ApiResponse<any>> {
    return this.request('GET', '/health', undefined, { skipAuth: true });
  }
}

export const apiClient = new ApiClient();
