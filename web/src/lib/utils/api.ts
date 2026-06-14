import type {
  ApiResponse,
  User,
  MaterialInspection,
  InspectionDetail,
  PaginatedResponse,
  BatchActionResponse,
  WarningStats,
  Attachment,
  AuditNote
} from '../types';

const API_BASE = '/api';

function getHeaders(): HeadersInit {
  const userId = localStorage.getItem('user_id') || '';
  return {
    'Content-Type': 'application/json',
    'X-User-Id': userId
  };
}

async function request<T>(
  path: string,
  options: RequestInit = {}
): Promise<ApiResponse<T>> {
  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      ...getHeaders(),
      ...options.headers
    }
  });

  if (!response.ok) {
    const data = await response.json().catch(() => ({
      success: false,
      message: `请求失败: ${response.status}`
    }));
    return data as ApiResponse<T>;
  }

  return response.json();
}

export async function login(username: string): Promise<ApiResponse<{ user: User; token: string }>> {
  return request('/login', {
    method: 'POST',
    body: JSON.stringify({ username })
  });
}

export async function getCurrentUser(): Promise<ApiResponse<User>> {
  return request<User>('/me');
}

export async function listInspections(params: {
  status?: string;
  role?: string;
  keyword?: string;
  page?: number;
  page_size?: number;
  warning_type?: string;
}): Promise<ApiResponse<PaginatedResponse<MaterialInspection>>> {
  const searchParams = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') {
      searchParams.append(key, String(value));
    }
  });
  return request<PaginatedResponse<MaterialInspection>>(
    `/inspections?${searchParams.toString()}`
  );
}

export async function getInspectionDetail(id: string): Promise<ApiResponse<InspectionDetail>> {
  return request<InspectionDetail>(`/inspections/${id}`);
}

export async function createInspection(data: {
  material_name: string;
  material_spec: string;
  quantity: number;
  supplier: string;
  project_name: string;
  remarks?: string;
  deadline?: string;
}): Promise<ApiResponse<MaterialInspection>> {
  return request<MaterialInspection>('/inspections', {
    method: 'POST',
    body: JSON.stringify(data)
  });
}

export async function updateInspection(
  id: string,
  data: {
    material_name?: string;
    material_spec?: string;
    quantity?: number;
    supplier?: string;
    project_name?: string;
    remarks?: string;
    deadline?: string;
    version: number;
  }
): Promise<ApiResponse<MaterialInspection>> {
  return request<MaterialInspection>(`/inspections/${id}`, {
    method: 'PUT',
    body: JSON.stringify(data)
  });
}

export async function submitForSupervisor(
  id: string,
  version: number,
  opinion?: string
): Promise<ApiResponse<MaterialInspection>> {
  return request<MaterialInspection>(`/inspections/${id}/submit`, {
    method: 'POST',
    body: JSON.stringify({ version, opinion })
  });
}

export async function supervisorReview(
  id: string,
  version: number,
  approved: boolean,
  opinion: string
): Promise<ApiResponse<MaterialInspection>> {
  return request<MaterialInspection>(`/inspections/${id}/supervisor-review`, {
    method: 'POST',
    body: JSON.stringify({ version, approved, opinion })
  });
}

export async function reviewerArchive(
  id: string,
  version: number,
  opinion: string
): Promise<ApiResponse<MaterialInspection>> {
  return request<MaterialInspection>(`/inspections/${id}/archive`, {
    method: 'POST',
    body: JSON.stringify({ version, approved: true, opinion })
  });
}

export async function batchAction(
  ids: string[],
  action: string,
  opinion?: string
): Promise<ApiResponse<BatchActionResponse>> {
  return request<BatchActionResponse>('/inspections/batch', {
    method: 'POST',
    body: JSON.stringify({ ids, action, opinion })
  });
}

export async function addAttachment(
  id: string,
  data: {
    file_name: string;
    file_type: string;
    file_size: number;
    evidence_type?: string;
  }
): Promise<ApiResponse<Attachment>> {
  return request<Attachment>(`/inspections/${id}/attachments`, {
    method: 'POST',
    body: JSON.stringify(data)
  });
}

export async function addAuditNote(
  id: string,
  data: {
    content: string;
    note_type: string;
  }
): Promise<ApiResponse<AuditNote>> {
  return request<AuditNote>(`/inspections/${id}/audit-notes`, {
    method: 'POST',
    body: JSON.stringify(data)
  });
}

export async function getWarningStats(): Promise<ApiResponse<WarningStats>> {
  return request<WarningStats>('/warning-stats');
}
