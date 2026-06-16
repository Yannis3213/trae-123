import { API_BASE_URL, type TokenResponse, type User } from '../types';

const TOKEN_KEY = 'library_activity_token';
const USER_KEY = 'library_activity_user';

export function getToken(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem(TOKEN_KEY);
}

export function getUser(): User | null {
  if (typeof window === 'undefined') return null;
  const userStr = localStorage.getItem(USER_KEY);
  if (userStr) {
    try {
      return JSON.parse(userStr);
    } catch {
      return null;
    }
  }
  return null;
}

export function setAuth(token: string, user: User): void {
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(USER_KEY, JSON.stringify(user));
}

export function clearAuth(): void {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
}

export async function apiRequest<T>(
  endpoint: string,
  options: RequestInit = {}
): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> || {}),
  };

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const response = await fetch(`${API_BASE_URL}${endpoint}`, {
    ...options,
    headers,
  });

  if (response.status === 401) {
    clearAuth();
    if (typeof window !== 'undefined') {
      window.location.href = '/';
    }
    throw new Error('未授权');
  }

  if (!response.ok) {
    let errorMessage = '请求失败';
    try {
      const errorData = await response.json();
      errorMessage = errorData.detail || errorMessage;
    } catch {}
    throw new Error(errorMessage);
  }

  return response.json();
}

export async function login(username: string, password: string): Promise<TokenResponse> {
  const formData = new URLSearchParams();
  formData.append('username', username);
  formData.append('password', password);

  const response = await fetch(`${API_BASE_URL}/auth/login`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: formData,
  });

  if (!response.ok) {
    let errorMessage = '登录失败';
    try {
      const errorData = await response.json();
      errorMessage = errorData.detail || errorMessage;
    } catch {}
    throw new Error(errorMessage);
  }

  const data = await response.json();
  setAuth(data.access_token, data.user);
  return data;
}

export interface ActivityFormCreateData {
  reader_name: string;
  reader_card_no: string;
  reader_phone?: string;
  activity_title: string;
  activity_date?: string;
  registration_id?: number;
  event_id?: number;
  source?: string;
}

export async function createActivityForm(data: ActivityFormCreateData) {
  return apiRequest('/activity-forms', {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

export async function updateActivityForm(formId: number, data: Partial<ActivityFormCreateData> & { remark?: string }) {
  return apiRequest(`/activity-forms/${formId}`, {
    method: 'PUT',
    body: JSON.stringify(data),
  });
}

export async function updateFormStatus(formId: number, target_status: string, remark?: string, reason_type?: string, reason_description?: string) {
  return apiRequest(`/activity-forms/${formId}/status`, {
    method: 'POST',
    body: JSON.stringify({ target_status, remark, reason_type, reason_description }),
  });
}

export async function getEvents() {
  return apiRequest('/events');
}

export async function getRegistrations(eventId?: number, includeForm = true) {
  const params = new URLSearchParams();
  if (eventId) params.append('event_id', String(eventId));
  if (includeForm) params.append('include_form', 'true');
  return apiRequest(`/registrations?${params.toString()}`);
}

export async function createRegistration(data: { event_id: number; reader_name: string; reader_card_no: string; reader_phone?: string }) {
  return apiRequest('/registrations', {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

export async function getCheckins(includeForm = true) {
  const params = new URLSearchParams();
  if (includeForm) params.append('include_form', 'true');
  return apiRequest(`/checkins?${params.toString()}`);
}

export async function createCheckin(registration_id: number, checkin_method: string = 'manual') {
  return apiRequest('/checkins', {
    method: 'POST',
    body: JSON.stringify({ registration_id, checkin_method }),
  });
}
