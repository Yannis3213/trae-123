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

export interface RectificationOrder {
  id: string;
  order_no: string;
  project_name: string;
  hazard_description: string;
  status: OrderStatus;
  due_date: string;
  assignee_id: string;
  assignee_name: string;
  evidence: string[];
  correction_note: string;
  exception_reason: string;
  version: number;
  created_at: string;
  updated_at: string;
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

export interface OperationLog {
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

export interface AuditTrail {
  id: string;
  order_id: string;
  action: string;
  actor_role: UserRole;
  actor_name: string;
  from_status: OrderStatus;
  to_status: OrderStatus;
  remark: string;
  created_at: string;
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
  reason?: string;
}

export interface BatchRequest {
  orderIds: string[];
  action: 'correct' | 'process' | 'review' | 'inspect' | 'confirm';
  payload: Record<string, unknown>;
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

export function rowToOrder(row: RectificationOrderRow): RectificationOrder {
  let evidence: string[] = [];
  try {
    evidence = JSON.parse(row.evidence || '[]');
  } catch {
    evidence = [];
  }

  const assignee = getDb().prepare('SELECT display_name FROM users WHERE id = ?').get(row.assignee_id) as { display_name: string } | undefined;

  return {
    ...row,
    evidence,
    assignee_name: assignee?.display_name || '未知',
  };
}

import { getDb } from './db.js';
