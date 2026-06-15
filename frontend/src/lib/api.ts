const BASE_URL = 'http://localhost:8009';

function getToken(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem('token');
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> || {}),
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const res = await fetch(`${BASE_URL}${path}`, {
    ...options,
    headers,
  });

  const data = await res.json();

  if (!res.ok) {
    throw new Error(data.error || '请求失败');
  }

  return data.data as T;
}

export const api = {
  login: (username: string, password: string) =>
    request<any>('/api/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    }),

  listForms: async (params?: { status?: string; page?: number; size?: number }) => {
    const qs = new URLSearchParams();
    if (params?.status) qs.set('status', params.status);
    if (params?.page) qs.set('page', String(params.page));
    if (params?.size) qs.set('size', String(params.size));
    const query = qs.toString();
    const data = await request<any>(`/api/forms${query ? `?${query}` : ''}`);
    if (Array.isArray(data)) return data;
    if (data?.forms) return data.forms;
    return [];
  },

  getForm: async (id: string) => {
    const data = await request<any>(`/api/forms/${id}`);
    if (data?.form) {
      return {
        ...data.form,
        supplements: data.supplements || [],
        exceptions: data.exceptions || [],
        timeline_events: data.timeline_events || [],
        audit_notes: data.audit_notes || [],
      };
    }
    return data;
  },

  createForm: (data: any) =>
    request<any>('/api/forms', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  advanceForm: (id: string, data: any) =>
    request<any>(`/api/forms/${id}/advance`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),

  supplementForm: (id: string, data: any) =>
    request<any>(`/api/forms/${id}/supplement`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  markException: (id: string, data: any) =>
    request<any>(`/api/forms/${id}/exception`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),

  batchAdvance: (data: any) =>
    request<any[]>('/api/forms/batch', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  getTimeline: (id: string) =>
    request<any[]>(`/api/forms/${id}/timeline`),

  getAuditNotes: (id: string) =>
    request<any[]>(`/api/forms/${id}/audit`),

  addAuditNote: (id: string, content: string) =>
    request<any>(`/api/forms/${id}/audit`, {
      method: 'POST',
      body: JSON.stringify({ content }),
    }),
};
