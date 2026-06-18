const BASE_URL = import.meta.env.DEV ? 'http://localhost:8002/api' : '/api';

export async function apiFetch<T>(path: string, token: string | null, options?: RequestInit): Promise<{ data: T; success: boolean; message: string; currentRole: string }> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options?.headers as Record<string, string> || {}),
  };

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const response = await fetch(`${BASE_URL}${path}`, {
    ...options,
    headers,
  });

  const result = await response.json();

  if (!response.ok) {
    throw new Error(result.message || '请求失败');
  }

  return result;
}

export async function apiGet<T>(path: string, token: string | null): Promise<{ data: T; success: boolean; message: string; currentRole: string }> {
  return apiFetch<T>(path, token, { method: 'GET' });
}

export async function apiPost<T>(path: string, token: string | null, body?: unknown): Promise<{ data: T; success: boolean; message: string; currentRole: string }> {
  return apiFetch<T>(path, token, {
    method: 'POST',
    body: body ? JSON.stringify(body) : undefined,
  });
}

export async function apiPut<T>(path: string, token: string | null, body?: unknown): Promise<{ data: T; success: boolean; message: string; currentRole: string }> {
  return apiFetch<T>(path, token, {
    method: 'PUT',
    body: body ? JSON.stringify(body) : undefined,
  });
}
