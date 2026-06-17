const API_BASE = 'http://localhost:8006';

export interface ApiRequestOptions extends RequestInit {
  headers?: Record<string, string>;
}

export async function apiClient<T>(
  endpoint: string,
  options: ApiRequestOptions = {}
): Promise<T> {
  const userStr = localStorage.getItem('user');
  const user = userStr ? JSON.parse(userStr) : null;

  const defaultHeaders: Record<string, string> = {
    'Content-Type': 'application/json',
  };

  if (user) {
    defaultHeaders['x-user-role'] = user.role;
    defaultHeaders['x-user-name'] = user.name;
    defaultHeaders['x-user-id'] = user.userId;
  }

  const response = await fetch(`${API_BASE}${endpoint}`, {
    ...options,
    headers: {
      ...defaultHeaders,
      ...options.headers,
    },
  });

  if (!response.ok) {
    let errorData: any = {};
    try {
      errorData = await response.json();
    } catch {}
    throw new Error(errorData.detail?.message || `HTTP error! status: ${response.status}`);
  }

  return response.json() as Promise<T>;
}

export const authApi = {
  login: (username: string, password: string) =>
    apiClient('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    }),
};

export const applicationApi = {
  list: (queue?: string, status?: string) => {
    const params = new URLSearchParams();
    if (queue) params.append('queue', queue);
    if (status) params.append('status', status);
    const query = params.toString();
    return apiClient(`/api/applications${query ? `?${query}` : ''}`);
  },

  get: (id: string) => apiClient(`/api/applications/${id}`),

  create: (data: any) =>
    apiClient('/api/applications', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  updateStatus: (id: string, data: any) =>
    apiClient(`/api/applications/${id}/status`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),

  batchProcess: (data: any) =>
    apiClient('/api/applications/batch-process', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  rectify: (id: string, data: any) =>
    apiClient(`/api/applications/${id}/rectify`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),

  getRecords: (id: string) => apiClient(`/api/applications/${id}/records`),

  addNote: (id: string, data: any) =>
    apiClient(`/api/applications/${id}/notes`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),
};

export const queueApi = {
  getStats: () => apiClient('/api/queue/stats'),
  getMonthlyBoard: () => apiClient('/api/monthly-board'),
};
