import type {
  LoginResponse,
  ProgressReport,
  ProgressReportDetail,
  PaginatedResponse,
  AuditLog,
  Correction,
  User,
  Attachment,
  StatusUpdateRequest,
  CorrectionRequest,
} from '../types';

const API_BASE = '/api';

function getToken(): string | null {
  return localStorage.getItem('access_token');
}

async function request<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string>),
  };

  const token = getToken();
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.detail || `HTTP ${response.status}`);
  }

  return response.json();
}

export const authApi = {
  login: (username: string, password: string): Promise<LoginResponse> =>
    request<LoginResponse>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    }),

  getMe: (): Promise<User> =>
    request<User>('/auth/me'),
};

export const reportsApi = {
  list: (params: {
    page?: number;
    page_size?: number;
    status?: string;
    business_line?: string;
    keyword?: string;
  } = {}): Promise<PaginatedResponse<ProgressReport>> => {
    const searchParams = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null) {
        searchParams.set(key, String(value));
      }
    });
    const query = searchParams.toString();
    return request<PaginatedResponse<ProgressReport>>(
      `/reports/${query ? `?${query}` : ''}`
    );
  },

  get: (id: number): Promise<ProgressReportDetail> =>
    request<ProgressReportDetail>(`/reports/${id}`),

  create: (data: Partial<ProgressReport>): Promise<ProgressReport> =>
    request<ProgressReport>('/reports/', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  update: (id: number, data: Partial<ProgressReport>): Promise<ProgressReport> =>
    request<ProgressReport>(`/reports/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),

  submit: (id: number, comment?: string): Promise<ProgressReport> =>
    request<ProgressReport>(`/reports/${id}/submit`, {
      method: 'POST',
      body: JSON.stringify({ comment }),
    }),

  review: (id: number, comment?: string): Promise<ProgressReport> =>
    request<ProgressReport>(`/reports/${id}/review`, {
      method: 'POST',
      body: JSON.stringify({ comment }),
    }),

  reject: (id: number, data: StatusUpdateRequest): Promise<ProgressReport> =>
    request<ProgressReport>(`/reports/${id}/reject`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  archive: (id: number, comment?: string): Promise<ProgressReport> =>
    request<ProgressReport>(`/reports/${id}/archive`, {
      method: 'POST',
      body: JSON.stringify({ comment }),
    }),

  batchArchive: (ids: number[], comment?: string): Promise<{ success: number; total: number }> =>
    request<{ success: number; total: number }>('/reports/batch-archive', {
      method: 'POST',
      body: JSON.stringify({ ids, comment }),
    }),

  sync: (id: number, comment?: string): Promise<ProgressReport> =>
    request<ProgressReport>(`/reports/${id}/sync`, {
      method: 'POST',
      body: JSON.stringify({ comment }),
    }),

  uploadAttachment: (reportId: number, file: File, stage?: string): Promise<Attachment> => {
    const formData = new FormData();
    formData.append('data', file);
    const token = getToken();
    const headers: Record<string, string> = {};
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }
    const query = stage ? `?stage=${encodeURIComponent(stage)}` : '';
    return fetch(`${API_BASE}/reports/${reportId}/attachments${query}`, {
      method: 'POST',
      headers,
      body: formData,
    }).then(res => {
      if (!res.ok) throw new Error('Upload failed');
      return res.json();
    });
  },

  getAttachments: (reportId: number): Promise<Attachment[]> =>
    request<Attachment[]>(`/reports/${reportId}/attachments`),

  downloadAttachment: (attachmentId: number): string =>
    `${API_BASE}/reports/attachments/${attachmentId}?token=${getToken()}`,

  deleteAttachment: (attachmentId: number): Promise<void> =>
    request<void>(`/reports/attachments/${attachmentId}`, {
      method: 'DELETE',
    }),
};

export const auditApi = {
  getReportLogs: (reportId: number): Promise<AuditLog[]> =>
    request<AuditLog[]>(`/audit/report/${reportId}`),
};

export const correctionsApi = {
  getReportCorrections: (reportId: number): Promise<Correction[]> =>
    request<Correction[]>(`/corrections/report/${reportId}`),

  create: (reportId: number, data: CorrectionRequest): Promise<Correction> =>
    request<Correction>(`/corrections/report/${reportId}`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  resolve: (correctionId: number, data: CorrectionRequest): Promise<Correction> =>
    request<Correction>(`/corrections/${correctionId}/resolve`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),
};
