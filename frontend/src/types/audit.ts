import type { UserRole } from './auth';

export interface AuditLog {
  id: number;
  order_id: number;
  action: string;
  operator: string;
  operator_role: UserRole;
  detail: string;
  ip: string;
  created_at: string;
}
