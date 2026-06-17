export interface UserInfo {
  id: string;
  username: string;
  real_name: string;
  role: 'optometrist' | 'ophthalmologist' | 'operations_manager';
}

export interface LoginRequest {
  username: string;
  password: string;
}

export interface LoginResponse {
  token: string;
  user: UserInfo;
}

export interface TaskStatus {
  pending_verification: '待核验';
  verification_failed: '核验失败';
  verification_completed: '核验完成';
}

export interface TaskSubStatus {
  normal: '正常';
  missing_materials: '材料不齐';
  overdue: '逾期';
  returned_for_correction: '退回补正';
  status_conflict: '状态冲突';
}

export interface FollowupTask {
  id: string;
  task_no: string;
  patient_name: string;
  patient_id_card: string;
  phone: string;
  surgery_type: string;
  surgery_date?: string;
  status: string;
  sub_status: string;
  evidence_json: Record<string, boolean>;
  current_handler_id?: string;
  current_handler_name?: string;
  ophthalmologist_processed: boolean;
  ophthalmologist_processed_at?: string;
  version: number;
  deadline_at: string;
  created_at: string;
  updated_at: string;
}

export interface TaskListItem {
  id: string;
  task_no: string;
  patient_name: string;
  surgery_type: string;
  status: string;
  sub_status: string;
  current_handler_name?: string;
  version: number;
  ophthalmologist_processed: boolean;
  ophthalmologist_processed_at?: string;
  deadline_at: string;
  is_overdue: boolean;
  is_approaching: boolean;
  time_group: string;
  missing_evidence: string[];
  attachment_count: number;
  warning_level: string;
}

export interface ProcessingLog {
  id: string;
  task_id: string;
  operator_id: string;
  operator_name: string;
  operator_role: string;
  action: string;
  old_status?: string;
  new_status?: string;
  old_sub_status?: string;
  new_sub_status?: string;
  remark?: string;
  version?: number;
  created_at: string;
}

export interface AnomalyCause {
  id: string;
  task_id: string;
  cause_type: string;
  cause_detail: string;
  reported_by: string;
  reported_by_name?: string;
  processed_by?: string;
  processed_by_name?: string;
  resolution?: string;
  version?: number;
  reported_at: string;
}

export interface Attachment {
  id: string;
  task_id: string;
  file_name: string;
  file_type: string;
  file_size: number;
  uploaded_by: string;
  uploaded_at: string;
}

export interface TaskDetail {
  task: FollowupTask;
  attachments: Attachment[];
  logs: ProcessingLog[];
  anomaly_causes: AnomalyCause[];
  missing_evidence: string[];
  attachment_count: number;
  is_overdue: boolean;
  is_approaching: boolean;
  warning_level: string;
}

export interface StatsSummary {
  total_tasks: number;
  pending_verification: number;
  verification_failed: number;
  verification_completed: number;
  overdue_count: number;
  missing_materials_count: number;
}

export interface SummaryCard {
  id: string;
  task_id: string;
  task_no: string;
  patient_name: string;
  summary: string;
  status: string;
  date: string;
}

export interface PreoperativeAssessment {
  id: string;
  task_id: string;
  task_no?: string;
  patient_name?: string;
  visual_acuity: string;
  intraocular_pressure: string;
  corneal_thickness: string;
  fundus_examination: string;
  assessment_result: string;
  assessed_by: string;
  assessed_at: string;
}

export interface SurgerySchedule {
  id: string;
  task_id: string;
  task_no?: string;
  patient_name?: string;
  scheduled_date: string;
  operating_room: string;
  chief_surgeon: string;
  assistant: string;
  anesthesia_type: string;
  instruments_prepared: boolean;
  created_at: string;
}

export interface PostoperativeFollowup {
  id: string;
  task_id: string;
  task_no?: string;
  patient_name?: string;
  followup_date: string;
  visual_acuity_postop: string;
  intraocular_pressure_postop: string;
  wound_healing: string;
  complications?: string;
  medication: string;
  next_followup?: string;
  followup_by: string;
  created_at: string;
}

export interface ApiResponse<T> {
  code: number;
  message: string;
  data?: T;
}

export interface BatchSuccessItem {
  id: string;
  task_no: string;
  patient_name: string;
  new_status: string;
}

export interface BatchFailureItem {
  id: string;
  task_no: string;
  patient_name: string;
  cause_type: string;
  cause_detail: string;
  log_id?: string;
  anomaly_id?: string;
}

export interface BatchProcessResponse {
  success_count: number;
  failure_count: number;
  successes: BatchSuccessItem[];
  failures: BatchFailureItem[];
  failures_by_type: Record<string, BatchFailureItem[]>;
}

const BASE_URL = '/api';

function getToken(): string | null {
  return localStorage.getItem('token');
}

function setToken(token: string): void {
  localStorage.setItem('token', token);
}

function removeToken(): void {
  localStorage.removeItem('token');
}

function getCurrentUser(): UserInfo | null {
  const user = localStorage.getItem('user');
  return user ? JSON.parse(user) : null;
}

function setCurrentUser(user: UserInfo): void {
  localStorage.setItem('user', JSON.stringify(user));
}

function removeCurrentUser(): void {
  localStorage.removeItem('user');
}

async function request<T>(
  path: string,
  options: RequestInit = {}
): Promise<ApiResponse<T>> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> || {}),
  };

  const token = getToken();
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const response = await fetch(`${BASE_URL}${path}`, {
    ...options,
    headers,
  });

  const data = await response.json();
  return data as ApiResponse<T>;
}

export const api = {
  auth: {
    async login(req: LoginRequest): Promise<ApiResponse<LoginResponse>> {
      return request<LoginResponse>('/auth/login', {
        method: 'POST',
        body: JSON.stringify(req),
      });
    },

    async me(): Promise<ApiResponse<UserInfo>> {
      return request<UserInfo>('/auth/me');
    },

    async users(): Promise<ApiResponse<UserInfo[]>> {
      return request<UserInfo[]>('/auth/users');
    },

    logout(): void {
      removeToken();
      removeCurrentUser();
    },

    getToken,
    setToken,
    getCurrentUser,
    setCurrentUser,
  },

  tasks: {
    async list(status?: string, keyword?: string): Promise<ApiResponse<TaskListItem[]>> {
      const params = new URLSearchParams();
      if (status) params.set('status', status);
      if (keyword) params.set('keyword', keyword);
      const query = params.toString() ? `?${params.toString()}` : '';
      return request<TaskListItem[]>(`/tasks${query}`);
    },

    async queue(): Promise<ApiResponse<TaskListItem[]>> {
      return request<TaskListItem[]>('/tasks/queue');
    },

    async get(id: string): Promise<ApiResponse<TaskDetail>> {
      return request<TaskDetail>(`/tasks/${id}`);
    },

    async create(data: {
      patient_name: string;
      patient_id_card: string;
      phone: string;
      surgery_type: string;
      surgery_date?: string;
      deadline_at: string;
      evidence_json: Record<string, boolean>;
    }): Promise<ApiResponse<FollowupTask>> {
      return request<FollowupTask>('/tasks', {
        method: 'POST',
        body: JSON.stringify(data),
      });
    },

    async updateEvidence(
      id: string,
      data: { evidence_json: Record<string, boolean>; version: number; remark?: string }
    ): Promise<ApiResponse<FollowupTask>> {
      return request<FollowupTask>(`/tasks/${id}/evidence`, {
        method: 'PUT',
        body: JSON.stringify(data),
      });
    },

    async process(
      id: string,
      data: { version: number; remark?: string }
    ): Promise<ApiResponse<FollowupTask>> {
      return request<FollowupTask>(`/tasks/${id}/process`, {
        method: 'POST',
        body: JSON.stringify(data),
      });
    },

    async verify(
      id: string,
      data: { version: number; remark?: string }
    ): Promise<ApiResponse<FollowupTask>> {
      return request<FollowupTask>(`/tasks/${id}/verify`, {
        method: 'POST',
        body: JSON.stringify(data),
      });
    },

    async reject(
      id: string,
      data: { version: number; reason: string }
    ): Promise<ApiResponse<FollowupTask>> {
      return request<FollowupTask>(`/tasks/${id}/reject`, {
        method: 'POST',
        body: JSON.stringify(data),
      });
    },

    async batchProcess(data: {
      items?: Array<{ id: string; version: number }>;
      task_ids?: string[];
      action?: string;
      remark?: string;
    }): Promise<ApiResponse<BatchProcessResponse>> {
      return request<BatchProcessResponse>('/tasks/batch', {
        method: 'POST',
        body: JSON.stringify(data),
      });
    },

    async attachments(id: string): Promise<ApiResponse<Attachment[]>> {
      return request<Attachment[]>(`/tasks/${id}/attachments`);
    },

    async addAttachment(
      id: string,
      data: { file_name: string; file_type: string; file_size: number }
    ): Promise<ApiResponse<Attachment>> {
      return request<Attachment>(`/tasks/${id}/attachments`, {
        method: 'POST',
        body: JSON.stringify(data),
      });
    },

    async logs(id: string): Promise<ApiResponse<ProcessingLog[]>> {
      return request<ProcessingLog[]>(`/tasks/${id}/logs`);
    },

    async anomalies(id: string): Promise<ApiResponse<AnomalyCause[]>> {
      return request<AnomalyCause[]>(`/tasks/${id}/anomaly-causes`);
    },
  },

  stats: {
    async summary(): Promise<ApiResponse<StatsSummary>> {
      return request<StatsSummary>('/stats/summary');
    },
  },

  summaries: {
    async preoperative(): Promise<ApiResponse<SummaryCard[]>> {
      return request<SummaryCard[]>('/summaries/preoperative');
    },

    async surgery(): Promise<ApiResponse<SummaryCard[]>> {
      return request<SummaryCard[]>('/summaries/surgery');
    },

    async postoperative(): Promise<ApiResponse<SummaryCard[]>> {
      return request<SummaryCard[]>('/summaries/postoperative');
    },

    async preoperativeDetail(id: string): Promise<ApiResponse<PreoperativeAssessment>> {
      return request<PreoperativeAssessment>(`/preoperative/${id}`);
    },

    async surgeryDetail(id: string): Promise<ApiResponse<SurgerySchedule>> {
      return request<SurgerySchedule>(`/surgery/${id}`);
    },

    async postoperativeDetail(id: string): Promise<ApiResponse<PostoperativeFollowup>> {
      return request<PostoperativeFollowup>(`/postoperative/${id}`);
    },
  },

  preoperative: {
    async detail(id: string): Promise<ApiResponse<PreoperativeAssessment>> {
      return request<PreoperativeAssessment>(`/preoperative/${id}`);
    },
  },

  surgery: {
    async detail(id: string): Promise<ApiResponse<SurgerySchedule>> {
      return request<SurgerySchedule>(`/surgery/${id}`);
    },
  },

  postoperative: {
    async detail(id: string): Promise<ApiResponse<PostoperativeFollowup>> {
      return request<PostoperativeFollowup>(`/postoperative/${id}`);
    },
  },
};

export const roleLabels: Record<string, string> = {
  optometrist: '验光师',
  ophthalmologist: '眼科医生',
  operations_manager: '运营主管',
};

export const statusLabels: Record<string, string> = {
  pending_verification: '待核验',
  verification_failed: '核验失败',
  verification_completed: '核验完成',
};

export const subStatusLabels: Record<string, string> = {
  normal: '正常',
  missing_materials: '材料不齐',
  overdue: '逾期',
  returned_for_correction: '退回补正',
  status_conflict: '状态冲突',
};

export const anomalyTypeLabels: Record<string, string> = {
  missing_materials: '材料不齐',
  overdue: '逾期',
  returned_for_correction: '退回补正',
  status_conflict: '状态冲突',
  status_mismatch: '状态不匹配',
};

export const warningLevelColors: Record<string, string> = {
  overdue: 'bg-red-100 text-red-800 border-red-300',
  urgent: 'bg-orange-100 text-orange-800 border-orange-300',
  approaching: 'bg-yellow-100 text-yellow-800 border-yellow-300',
  normal: 'bg-green-100 text-green-800 border-green-300',
};

export const subStatusColors: Record<string, string> = {
  normal: 'bg-green-100 text-green-800',
  missing_materials: 'bg-red-100 text-red-800',
  overdue: 'bg-red-600 text-white',
  returned_for_correction: 'bg-yellow-100 text-yellow-800',
  status_conflict: 'bg-purple-100 text-purple-800',
};

export const evidenceLabels: Record<string, string> = {
  patient_id_card: '身份证',
  informed_consent: '知情同意书',
  medical_history: '既往病史说明',
  optometry_report: '验光报告',
  informed_consent_signed: '知情同意书已签字',
};

export const demoAccounts = [
  {
    username: 'optometrist',
    password: '123456',
    real_name: '刘验光师',
    role: 'optometrist' as const,
    description: '验光师 - 补齐材料',
  },
  {
    username: 'ophthalmologist',
    password: '123456',
    real_name: '陈医生',
    role: 'ophthalmologist' as const,
    description: '眼科医生 - 办理核验',
  },
  {
    username: 'operations',
    password: '123456',
    real_name: '周主管',
    role: 'operations_manager' as const,
    description: '运营主管 - 复核收口',
  },
];
