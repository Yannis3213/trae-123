export type UserRole = 'warehouse_keeper' | 'warehouse_supervisor' | 'operation_manager';

export interface User {
  id: number;
  username: string;
  role: UserRole;
  name: string;
  department: string;
  created_at: string;
}

export interface LoginResponse {
  token: string;
  user: User;
}

export const RoleLabels: Record<UserRole, string> = {
  warehouse_keeper: '库管员',
  warehouse_supervisor: '仓储主管',
  operation_manager: '运营经理',
};
