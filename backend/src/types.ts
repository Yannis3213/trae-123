import { getDb } from './db.js';

export type OrderStatus = 'pending' | 'inspecting' | 'completed' | 'failed' | 'archived';
export type UserRole = 'clerk' | 'supervisor' | 'manager';
export type WarningLevel = 'normal' | 'approaching' | 'overdue';

export interface User {
  id: string;
  username: string;
  password_hash: string;
  role: UserRole;
  display_name: string;
  created_at: string;
}

export interface RectificationOrderRow {
  id: string;
  order_no: string;
  project_name: string;
  hazard_description: string;
  status: OrderStatus;
  due_date: string;
  assignee_id: string;
  evidence: string;
  correction_note: string;
  exception_reason: string;
  version: number;
  created_at: string;
  updated_at: string;
}

export interface OperationLogRow {
  id: string;
  order_id: string;
  operator_id: string;
  operator_name: string;
  operator_role: UserRole;
  action: string;
  from_status: OrderStatus;
  to_status: OrderStatus;
  detail: string;
  exception_reason: string;
  created_at: string;
}

export interface AuditTrailRow {
  id: string;
  order_id: string;
  action: string;
  actor_role: UserRole;
  actor_name: string;
  from_status: OrderStatus;
  to_status: OrderStatus;
  remark: string;
  exception_reason?: string;
  created_at: string;
}

export interface RectificationOrderDTO {
  id: string;
  orderNo: string;
  projectName: string;
  hazardDescription: string;
  status: OrderStatus;
  dueDate: string;
  assigneeId: string;
  assigneeName: string;
  evidence: string[];
  correctionNote: string;
  exceptionReason: string;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface OperationLogDTO {
  id: string;
  orderId: string;
  operatorId: string;
  operatorName: string;
  operatorRole: UserRole;
  action: string;
  fromStatus: OrderStatus;
  toStatus: OrderStatus;
  detail: string;
  exceptionReason: string;
  createdAt: string;
}

export interface AuditTrailDTO {
  id: string;
  orderId: string;
  action: string;
  actorRole: UserRole;
  actorName: string;
  fromStatus: OrderStatus;
  toStatus: OrderStatus;
  remark: string;
  exceptionReason?: string;
  createdAt: string;
}

export interface ApiResponse<T> {
  success: boolean;
  data: T;
  message: string;
  currentRole: string;
}

export interface BatchResult {
  orderId: string;
  success: boolean;
  newStatus?: OrderStatus;
  reason?: string;
}

export interface BatchRequest {
  orderIds: string[];
  action: 'correct' | 'process' | 'inspect' | 'review' | 'confirm';
  payload: Record<string, unknown>;
  versions?: Record<string, number>;
}

export interface BatchResponse {
  results: BatchResult[];
  successCount: number;
  failCount: number;
}

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export interface DashboardStats {
  pending: number;
  inspecting: number;
  completed: number;
  failed: number;
  archived: number;
  total: number;
}

export interface WarningItem {
  orderId: string;
  orderNo: string;
  projectName: string;
  hazardDescription: string;
  dueDate: string;
  assigneeName: string;
  level: WarningLevel;
  daysRemaining: number;
}

export interface LoginRequest {
  username: string;
  password: string;
}

export interface LoginResponse {
  token: string;
  user: {
    id: string;
    username: string;
    role: UserRole;
    displayName: string;
  };
}

export const STATUS_LABELS: Record<OrderStatus, string> = {
  pending: '待核验',
  inspecting: '核验中',
  completed: '核验完成',
  failed: '核验失败',
  archived: '已归档',
};

export const ROLE_LABELS: Record<UserRole, string> = {
  clerk: '安全整改登记员',
  supervisor: '安全整改审核主管',
  manager: '建筑施工项目部复核负责人',
};

export const WARNING_LABELS: Record<WarningLevel, string> = {
  normal: '正常',
  approaching: '临期',
  overdue: '逾期',
};

export function rowToOrderDTO(row: RectificationOrderRow): RectificationOrderDTO {
  let evidence: string[] = [];
  try {
    evidence = JSON.parse(row.evidence || '[]');
  } catch {
    evidence = [];
  }

  const assignee = getDb().prepare('SELECT display_name FROM users WHERE id = ?').get(row.assignee_id) as { display_name: string } | undefined;

  return {
    id: row.id,
    orderNo: row.order_no,
    projectName: row.project_name,
    hazardDescription: row.hazard_description,
    status: row.status,
    dueDate: row.due_date,
    assigneeId: row.assignee_id,
    assigneeName: assignee?.display_name || '未知',
    evidence,
    correctionNote: row.correction_note,
    exceptionReason: row.exception_reason,
    version: row.version,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function logRowToDTO(row: OperationLogRow): OperationLogDTO {
  return {
    id: row.id,
    orderId: row.order_id,
    operatorId: row.operator_id,
    operatorName: row.operator_name,
    operatorRole: row.operator_role,
    action: row.action,
    fromStatus: row.from_status,
    toStatus: row.to_status,
    detail: row.detail,
    exceptionReason: row.exception_reason,
    createdAt: row.created_at,
  };
}

export function auditRowToDTO(row: AuditTrailRow): AuditTrailDTO {
  return {
    id: row.id,
    orderId: row.order_id,
    action: row.action,
    actorRole: row.actor_role,
    actorName: row.actor_name,
    fromStatus: row.from_status,
    toStatus: row.to_status,
    remark: row.remark,
    exceptionReason: row.exception_reason || '',
    createdAt: row.created_at,
  };
}
