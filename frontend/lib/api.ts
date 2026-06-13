const API_BASE = '/api';

interface RequestOptions extends RequestInit {
  headers?: Record<string, string>;
}

export async function apiRequest<T>(
  endpoint: string,
  options: RequestOptions = {}
): Promise<T> {
  const currentUser = localStorage.getItem('currentUser');
  let userInfo: { username: string; role: string } | null = null;
  if (currentUser) {
    try {
      userInfo = JSON.parse(currentUser);
    } catch (e) {
      // ignore
    }
  }

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...options.headers,
  };

  if (userInfo) {
    headers['X-User-Name'] = userInfo.username;
    headers['X-User-Role'] = userInfo.role;
  }

  const response = await fetch(`${API_BASE}${endpoint}`, {
    ...options,
    headers,
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({ detail: '请求失败' }));
    throw new Error(errorData.detail || `请求失败: ${response.status}`);
  }

  return response.json();
}

export async function login(username: string) {
  const res = await apiRequest<{ id: number; username: string; name: string; role: string }>(
    '/auth/login',
    {
      method: 'POST',
      body: JSON.stringify({ username }),
    }
  );
  return res;
}

export async function getUsers() {
  return apiRequest<{ id: number; username: string; name: string; role: string }[]>(
    '/auth/users'
  );
}

export async function getStatistics() {
  return apiRequest<{ total: number; pending: number; processing: number; completed: number; exception: number }>(
    '/deviation-orders/statistics'
  );
}

export async function getDeviationOrders(params: {
  status?: string;
  warning_level?: string;
  keyword?: string;
  skip?: number;
  limit?: number;
}) {
  const searchParams = new URLSearchParams();
  if (params.status) searchParams.set('status', params.status);
  if (params.warning_level) searchParams.set('warning_level', params.warning_level);
  if (params.keyword) searchParams.set('keyword', params.keyword);
  if (params.skip !== undefined) searchParams.set('skip', String(params.skip));
  if (params.limit !== undefined) searchParams.set('limit', String(params.limit));

  return apiRequest<{ total: number; items: any[] }>(
    `/deviation-orders/?${searchParams.toString()}`
  );
}

export async function getDeviationOrder(id: number) {
  return apiRequest<any>(`/deviation-orders/${id}`);
}

export async function assignOrder(id: number, data: { handler_username: string; version: number; remark?: string }) {
  return apiRequest<any>(`/deviation-orders/${id}/assign`, {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

export async function processOrder(id: number, data: any) {
  return apiRequest<any>(`/deviation-orders/${id}/process`, {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

export async function correctOrder(id: number, data: any) {
  return apiRequest<any>(`/deviation-orders/${id}/correct`, {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

export async function batchProcessOrders(data: any) {
  return apiRequest<any>('/deviation-orders/batch', {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

export async function getBatchResult(batchId: string) {
  return apiRequest<any>(`/deviation-orders/batch/${batchId}`);
}

export async function getProcessingRecords(id: number) {
  return apiRequest<any[]>(`/deviation-orders/${id}/records`);
}

export async function getAuditNotes(id: number) {
  return apiRequest<any[]>(`/deviation-orders/${id}/audit-notes`);
}

export async function getExceptionReasons() {
  return apiRequest<any[]>('/exception-reasons/');
}

export async function createDeviationOrder(data: any) {
  return apiRequest<any>('/deviation-orders/', {
    method: 'POST',
    body: JSON.stringify(data),
  });
}
