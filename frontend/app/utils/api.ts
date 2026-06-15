const API_BASE_URL = 'http://localhost:8010/api';

interface FetchOptions extends RequestInit {
  requireAuth?: boolean;
}

async function fetchApi<T>(endpoint: string, options: FetchOptions = {}): Promise<T> {
  const { requireAuth = true, headers, body, ...rest } = options;
  const requestHeaders: Record<string, string> = {
    ...(headers as Record<string, string>),
  };
  if (!(body instanceof FormData)) {
    requestHeaders['Content-Type'] = 'application/json';
  }
  if (requireAuth && !requestHeaders['X-User-Id']) {
    const userId = localStorage.getItem('userId');
    if (userId) {
      requestHeaders['X-User-Id'] = userId;
    }
  }
  const response = await fetch(`${API_BASE_URL}${endpoint}`, {
    ...rest,
    body,
    headers: Object.keys(requestHeaders).length > 0 ? requestHeaders : undefined,
    credentials: 'include',
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data.message || data.error || '请求失败') as Error & { status?: number; errorType?: string };
    error.status = response.status;
    error.errorType = data.error_type;
    throw error;
  }
  return data as T;
}

export const api = {
  login: (username: string) =>
    fetchApi('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username }),
      requireAuth: false,
    }),

  getCurrentUser: () => fetchApi('/auth/current'),

  getUsers: (role?: string) =>
    fetchApi(`/auth/users${role ? `?role=${role}` : ''}`),

  getAnalyses: (filters?: {
    status?: string;
    station?: string;
    month?: string;
    warning_status?: string;
    current_node?: string;
  }) => {
    const params = new URLSearchParams();
    if (filters) {
      Object.entries(filters).forEach(([key, value]) => {
        if (value) params.append(key, value);
      });
    }
    const queryString = params.toString();
    return fetchApi(`/analyses${queryString ? `?${queryString}` : ''}`);
  },

  getAnalysisStats: () => fetchApi('/analyses/stats'),

  getAnalysisDetail: (id: number) => fetchApi(`/analyses/${id}`),

  createAnalysis: (data: {
    station_name: string;
    month: string;
    power_generation: number;
    theoretical_power: number;
    abnormal_loss?: number;
    comment?: string;
    deadline_days?: number;
  }) =>
    fetchApi('/analyses', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  checkEvidence: (id: number) => fetchApi(`/analyses/${id}/evidence/check`),

  submitRegistration: (id: number, data?: { comment?: string; correction_reason?: string; version?: number }) =>
    fetchApi(`/analyses/${id}/registration/submit`, {
      method: 'POST',
      body: JSON.stringify(data || {}),
    }),

  approveVerification: (id: number, data?: { comment?: string; version?: number }) =>
    fetchApi(`/analyses/${id}/verification/approve`, {
      method: 'POST',
      body: JSON.stringify(data || {}),
    }),

  returnVerification: (id: number, data: { return_opinion: string; comment?: string; version?: number }) =>
    fetchApi(`/analyses/${id}/verification/return`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  approveReview: (id: number, data?: { comment?: string; version?: number }) =>
    fetchApi(`/analyses/${id}/review/approve`, {
      method: 'POST',
      body: JSON.stringify(data || {}),
    }),

  returnReview: (id: number, data: { return_opinion: string; comment?: string; version?: number }) =>
    fetchApi(`/analyses/${id}/review/return`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  syncAnalysis: (id: number, data?: { comment?: string; version?: number }) =>
    fetchApi(`/analyses/${id}/sync`, {
      method: 'POST',
      body: JSON.stringify(data || {}),
    }),

  batchProcess: (data: {
    analysis_ids: number[];
    action: string;
    return_opinion?: string;
    comment?: string;
    versions?: Record<number, number>;
  }) =>
    fetchApi('/analyses/batch/process', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  uploadAttachment: (id: number, file: File, category: string) => {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('category', category);
    return fetchApi(`/analyses/${id}/attachments`, {
      method: 'POST',
      body: formData,
    });
  },

  deleteAttachment: (analysisId: number, attachmentId: number) =>
    fetchApi(`/analyses/${analysisId}/attachments/${attachmentId}`, {
      method: 'DELETE',
    }),

  resolveException: (
    analysisId: number,
    exceptionId: number,
    data: {
      resolution_note: string;
      new_deadline_days?: number;
    }
  ) =>
    fetchApi(`/analyses/${analysisId}/exception/${exceptionId}/resolve`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  healthCheck: () =>
    fetchApi('/health', {
      requireAuth: false,
    }),
};
