import type { EventItem, EventListParams, EventListResponse, ImportMode, ImportRecord, ActionData, User } from './types';
import { getToken } from './auth';

const API_BASE = '/api';

function getAuthHeaders(): Record<string, string> {
  const token = getToken();
  const headers: Record<string, string> = {};
  if (token) headers['Authorization'] = `Bearer ${token}`;
  return headers;
}

async function request<T>(url: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(`${API_BASE}${url}`, {
    ...options,
    headers: { ...getAuthHeaders(), ...options.headers },
  });
  if (response.status === 401) {
    localStorage.removeItem('medical_event_auth');
    localStorage.removeItem('medical_event_token');
    window.location.href = '/login';
    throw new Error('登录已过期');
  }
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.detail || `请求失败: ${response.status}`);
  }
  return response.json();
}

export const api = {
  async getEvents(params: EventListParams = {}): Promise<EventListResponse> {
    const searchParams = new URLSearchParams();
    if (params.page) searchParams.append('page', String(params.page));
    if (params.page_size) searchParams.append('page_size', String(params.page_size));
    if (params.status) searchParams.append('status', params.status);
    if (params.department) searchParams.append('department', params.department);
    if (params.keyword) searchParams.append('keyword', params.keyword);
    return request<EventListResponse>(`/events?${searchParams.toString()}`);
  },

  async getEvent(id: number): Promise<EventItem> {
    return request<EventItem>(`/events/${id}`);
  },

  async createEvent(data: Partial<EventItem>): Promise<EventItem> {
    return request<EventItem>('/events', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
  },

  async updateEvent(id: number, data: Partial<EventItem>): Promise<EventItem> {
    return request<EventItem>(`/events/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
  },

  async assignEvent(id: number, data: ActionData): Promise<EventItem> {
    return request<EventItem>(`/events/${id}/assign`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
  },

  async visitEvent(id: number, data: ActionData): Promise<EventItem> {
    return request<EventItem>(`/events/${id}/visit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
  },

  async reviewEvent(id: number, data: ActionData): Promise<EventItem> {
    return request<EventItem>(`/events/${id}/review`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
  },

  async returnEvent(id: number, data: ActionData): Promise<EventItem> {
    return request<EventItem>(`/events/${id}/return`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
  },

  async supplementEvent(id: number, data: { remark?: string; evidence?: string; description?: string }): Promise<EventItem> {
    return request<EventItem>(`/events/${id}/supplement`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
  },

  async batchAssign(eventIds: number[], handlerId: number, remark?: string) {
    return request('/events/batch/assign', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ event_ids: eventIds, handler_id: handlerId, remark }),
    });
  },

  async batchReview(eventIds: number[], remark?: string) {
    return request('/events/batch/review', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ event_ids: eventIds, remark }),
    });
  },

  async importEvents(file: File, importType: ImportMode) {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('import_type', importType);
    return request('/events/import', {
      method: 'POST',
      body: formData,
    });
  },

  async getImportHistory(): Promise<ImportRecord[]> {
    return request<ImportRecord[]>('/imports');
  },

  async retryImport(id: number) {
    return request(`/imports/${id}/retry`, { method: 'POST' });
  },

  async uploadAttachment(eventId: number, file: File) {
    const formData = new FormData();
    formData.append('file', file);
    return request(`/events/${eventId}/attachments`, {
      method: 'POST',
      body: formData,
    });
  },

  async getAttachments(eventId: number) {
    return request(`/events/${eventId}/attachments`);
  },

  async getUsers(): Promise<User[]> {
    return request<User[]>('/users');
  },

  getDepartments(): string[] {
    return ['内科', '外科', '儿科', '妇产科', '骨科', '神经科', '心血管科', '急诊科', 'ICU', '其他'];
  },

  getEventTypes(): { value: string; label: string }[] {
    return [
      { value: '不良事件', label: '不良事件' },
      { value: '事件上报', label: '事件上报' },
      { value: '整改追踪', label: '整改追踪' },
    ];
  },

  getEventLevels(): { value: string; label: string }[] {
    return [
      { value: '一般', label: '一般' },
      { value: '严重', label: '严重' },
      { value: '重大', label: '重大' },
    ];
  },
};

export function getStatusLabel(status: string): string {
  return status;
}

export function getStatusColor(status: string): string {
  const colors: Record<string, string> = {
    '待分派': 'bg-orange-100 text-orange-800',
    '已转办': 'bg-blue-100 text-blue-800',
    '已回访': 'bg-green-100 text-green-800',
    '已退回': 'bg-red-100 text-red-800',
    '已归档': 'bg-gray-100 text-gray-800',
  };
  return colors[status] || 'bg-gray-100 text-gray-800';
}

export function getEventLevelColor(level: string): string {
  const colors: Record<string, string> = {
    '一般': 'bg-gray-100 text-gray-800',
    '严重': 'bg-yellow-100 text-yellow-800',
    '重大': 'bg-red-100 text-red-800',
  };
  return colors[level] || 'bg-gray-100 text-gray-800';
}

export const CSV_TEMPLATE = `patient_name,patient_id,department,event_type,event_level,event_date,description
张三,P00001,内科,不良事件,一般,2025-06-10,患者输液过程中出现过敏反应
`;
