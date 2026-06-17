export const API_BASE = 'http://localhost:8008/api';

export interface User {
  id: number;
  username: string;
  name: string;
  role: string;
  role_name: string;
}

export interface AllowedAction {
  action: string;
  short_name: string;
  description: string;
}

export interface MealConfirmation {
  id: number;
  confirmation_no: string;
  child_name: string;
  child_class: string;
  month: string;
  status: string;
  status_name: string;
  queue_label: string;
  tab_category: string;
  urgency: string;
  created_at: string;
  updated_at: string;
  deadline: string;
  version: number;
  correction_count: number;
  last_correction_note: string;
  has_meal_plan: boolean;
  has_allergy_check: boolean;
  has_parent_feedback: boolean;
  allowed_actions: AllowedAction[];
  meal_plan?: MealPlan;
  allergy_check?: AllergyCheck;
  parent_feedback?: ParentFeedback;
}

export interface MealPlan {
  id: number;
  breakfast: string;
  lunch: string;
  dinner: string;
  snacks: string;
  notes: string;
  created_at: string;
  updated_at: string;
}

export interface AllergyCheck {
  id: number;
  has_allergies: boolean;
  allergies: string;
  checked_by: string;
  check_date: string;
  result: string;
  notes: string;
  created_at: string;
  updated_at: string;
}

export interface ParentFeedback {
  id: number;
  parent_name: string;
  feedback_date: string;
  content: string;
  satisfaction: string;
  has_special_request: boolean;
  special_request: string;
  created_at: string;
  updated_at: string;
}

export interface AuditLog {
  id: number;
  confirmation_id: number;
  user_id: number;
  user_name: string;
  user_role: string;
  action: string;
  action_description: string;
  old_status: string;
  new_status: string;
  old_queue_label: string;
  new_queue_label: string;
  details: string;
  created_at: string;
}

export interface BatchResultItem {
  id: number;
  batch_no: string;
  confirmation_id: number;
  confirmation_no: string;
  success: boolean;
  error_type: string;
  error_type_name: string;
  error_message: string;
  queue_label: string;
  created_at: string;
}

export interface Statistics {
  month: string;
  total: number;
  status_counts: Record<string, number>;
  urgency_counts: Record<string, number>;
  completion_rate: number;
}

class ApiClient {
  private token: string | null = null;

  constructor() {
    this.token = localStorage.getItem('token');
  }

  setToken(token: string | null) {
    this.token = token;
    if (token) {
      localStorage.setItem('token', token);
    } else {
      localStorage.removeItem('token');
    }
  }

  getToken(): string | null {
    return this.token;
  }

  private async request<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...options.headers as Record<string, string>,
    };

    if (this.token) {
      headers['Authorization'] = `Bearer ${this.token}`;
    }

    const response = await fetch(`${API_BASE}${endpoint}`, {
      ...options,
      headers,
      credentials: 'include',
    });

    if (response.status === 401) {
      this.setToken(null);
      window.location.href = '/';
      throw new Error('未登录，请先登录');
    }

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || '请求失败');
    }

    return data as T;
  }

  async login(username: string, password: string): Promise<{ token: string; user: User }> {
    return this.request('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    });
  }

  async logout(): Promise<void> {
    await this.request('/auth/logout', { method: 'POST' });
    this.setToken(null);
  }

  async getMe(): Promise<{ user: User }> {
    return this.request('/auth/me');
  }

  async getAuthExplanation(): Promise<{ title: string; content: string; roles: Array<{ role: string; name: string; description: string }> }> {
    return this.request('/auth/explanation');
  }

  async getConfirmations(tab: string): Promise<{
    total: number;
    groups: {
      overdue: { name: string; items: MealConfirmation[] };
      expiring: { name: string; items: MealConfirmation[] };
      normal: { name: string; items: MealConfirmation[] };
    };
    counts: { overdue: number; expiring: number; normal: number };
  }> {
    return this.request(`/confirmations?tab=${tab}`);
  }

  async getConfirmation(id: number): Promise<{ confirmation: MealConfirmation }> {
    return this.request(`/confirmations/${id}`);
  }

  async requestCorrection(id: number, note: string): Promise<{ confirmation: MealConfirmation }> {
    return this.request(`/confirmations/${id}/request-correction`, {
      method: 'POST',
      body: JSON.stringify({ note }),
    });
  }

  async submitCorrection(id: number, data: Record<string, unknown>): Promise<{ confirmation: MealConfirmation }> {
    return this.request(`/confirmations/${id}/submit-correction`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async reviewConfirmation(id: number, note: string): Promise<{ confirmation: MealConfirmation }> {
    return this.request(`/confirmations/${id}/review`, {
      method: 'POST',
      body: JSON.stringify({ note }),
    });
  }

  async markAbnormal(id: number, note: string): Promise<{ confirmation: MealConfirmation }> {
    return this.request(`/confirmations/${id}/mark-abnormal`, {
      method: 'POST',
      body: JSON.stringify({ note }),
    });
  }

  async reReview(id: number, note: string): Promise<{ confirmation: MealConfirmation }> {
    return this.request(`/confirmations/${id}/re-review`, {
      method: 'POST',
      body: JSON.stringify({ note }),
    });
  }

  async archiveConfirmation(id: number, note: string): Promise<{ confirmation: MealConfirmation }> {
    return this.request(`/confirmations/${id}/archive`, {
      method: 'POST',
      body: JSON.stringify({ note }),
    });
  }

  async batchProcess(ids: number[], action: string, note: string): Promise<{
    batch_no: string;
    total: number;
    success_count: number;
    fail_count: number;
    results: BatchResultItem[];
  }> {
    return this.request('/confirmations/batch', {
      method: 'POST',
      body: JSON.stringify({ ids, action, note }),
    });
  }

  async getBatchResults(batchNo: string): Promise<{
    batch_no: string;
    total: number;
    success_count: number;
    fail_count: number;
    success_items: BatchResultItem[];
    fail_items: BatchResultItem[];
  }> {
    return this.request(`/batch-results/${batchNo}`);
  }

  async getAuditLogs(id: number): Promise<{ logs: AuditLog[] }> {
    return this.request(`/confirmations/${id}/audit-logs`);
  }

  async getStatistics(month?: string): Promise<Statistics> {
    const url = month ? `/statistics?month=${month}` : '/statistics';
    return this.request(url);
  }
}

export const api = new ApiClient();
