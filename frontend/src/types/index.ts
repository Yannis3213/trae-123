export type UserRole = 'registrar' | 'auditor' | 'manager';

export interface User {
  id: number;
  name: string;
  role: UserRole;
  avatar?: string;
}

export type FormStatus = 'draft' | 'pending_review' | 'archived';

export type SignInStatus = 'not_started' | 'in_progress' | 'completed';

export type CertificateStatus = 'not_issued' | 'issued';

export const FORM_STATUS_MAP: Record<FormStatus, string> = {
  draft: '草稿',
  pending_review: '待复核',
  archived: '已归档',
};

export const SIGNIN_STATUS_MAP: Record<SignInStatus, string> = {
  not_started: '未开始',
  in_progress: '进行中',
  completed: '已完成',
};

export const CERTIFICATE_STATUS_MAP: Record<CertificateStatus, string> = {
  not_issued: '未发放',
  issued: '已发放',
};

export const ROLE_MAP: Record<UserRole, string> = {
  registrar: '课程顾问',
  auditor: '讲师运营',
  manager: '项目经理',
};

export interface AuditLog {
  id: number;
  formId: number;
  operatorId: number;
  operatorName: string;
  action: string;
  oldStatus?: string;
  newStatus?: string;
  remark?: string;
  createdAt: string;
}

export interface EnrollmentForm {
  id: number;
  formNo: string;
  studentName: string;
  studentPhone: string;
  courseName: string;
  courseDate: string;
  status: FormStatus;
  currentHandler: string;
  version: number;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  expireDate: string;
  isOverdue: boolean;
  signInStatus: SignInStatus;
  certificateStatus: CertificateStatus;
  remark?: string;
  evidence?: string;
  abnormalReason?: string;
}

export interface FormUpdateData {
  studentName?: string;
  studentPhone?: string;
  courseName?: string;
  courseDate?: string;
  expireDate?: string;
  signInStatus?: SignInStatus;
  certificateStatus?: CertificateStatus;
  remark?: string;
  evidence?: string;
  abnormalReason?: string;
}

export interface LoginRequest {
  username: string;
  password: string;
}

export interface LoginResponse {
  token: string;
  user: User;
}

export interface ApiResponse<T = unknown> {
  code: number;
  message: string;
  data: T;
}

export interface FormListParams {
  status?: FormStatus;
  groupType?: 'overdue' | 'expiring' | 'normal';
  page?: number;
  pageSize?: number;
}

export interface FormListResponse {
  list: EnrollmentForm[];
  total: number;
}

export interface StatisticsData {
  draftCount: number;
  pendingReviewCount: number;
  archivedCount: number;
  overdueCount: number;
  expiringSoonCount: number;
}

export interface BatchArchiveResult {
  success: number;
  failed: number;
  total: number;
  items: {
    id: number;
    formNo?: string;
    success: boolean;
    message?: string;
  }[];
}
