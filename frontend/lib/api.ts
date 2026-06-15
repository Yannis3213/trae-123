const BASE_URL = '/api';

interface RequestOptions extends RequestInit {
  headers?: Record<string, string>;
}

function getAuthHeaders(): Record<string, string> {
  const userId = typeof window !== 'undefined' ? localStorage.getItem('user_id') : null;
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (userId) {
    headers['X-User-Id'] = userId;
  }
  return headers;
}

async function request<T>(
  path: string,
  options: RequestOptions = {}
): Promise<T> {
  const url = `${BASE_URL}${path}`;
  const headers = {
    ...getAuthHeaders(),
    ...(options.headers || {}),
  };

  const response = await fetch(url, {
    ...options,
    headers,
    credentials: 'include',
  });

  const data = await response.json();
  return data as T;
}

export const api = {
  auth: {
    login: (username: string, password: string) =>
      request('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ username, password }),
      }),
    logout: () =>
      request('/auth/logout', { method: 'POST' }),
    current: () => request('/auth/current'),
    users: (role?: string) =>
      request(`/auth/users${role ? `?role=${role}` : ''}`),
    roles: () => request('/auth/roles'),
  },

  filing: {
    list: (params: Record<string, any> = {}) => {
      const query = new URLSearchParams(params).toString();
      return request(`/filing${query ? `?${query}` : ''}`);
    },
    statistics: () => request('/filing/statistics'),
    get: (id: number) => request(`/filing/${id}`),
    create: (data: any) =>
      request('/filing', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    submit: (id: number, data: any = {}) =>
      request(`/filing/${id}/submit`, {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    review: (id: number, data: any) =>
      request(`/filing/${id}/review`, {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    siteCheck: (id: number, data: any) =>
      request(`/filing/${id}/site-check`, {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    confirm: (id: number, data: any = {}) =>
      request(`/filing/${id}/confirm`, {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    addAttachment: (id: number, data: any) =>
      request(`/filing/${id}/attachments`, {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    addAuditNote: (id: number, data: any) =>
      request(`/filing/${id}/audit-notes`, {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    statuses: () => request('/filing/statuses'),
    stages: () => request('/filing/stages'),
    priorities: () => request('/filing/priorities'),
  },

  batch: {
    listBatches: (params: Record<string, any> = {}) => {
      const query = new URLSearchParams(params).toString();
      return request(`/batch/batches${query ? `?${query}` : ''}`);
    },
    getBatch: (id: number) => request(`/batch/batches/${id}`),
    import: (data: any) =>
      request('/batch/import', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    retry: (id: number, data: any = {}) =>
      request(`/batch/batches/${id}/retry`, {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    process: (data: any) =>
      request('/batch/process', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
  },

  audit: {
    trail: (id: number) => request(`/audit/trail/${id}`),
    auditBatch: (id: number, data: any = {}) =>
      request(`/audit/batches/${id}/audit`, {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    allTrails: (params: Record<string, any> = {}) => {
      const query = new URLSearchParams(params).toString();
      return request(`/audit/trail/all${query ? `?${query}` : ''}`);
    },
  },
};
