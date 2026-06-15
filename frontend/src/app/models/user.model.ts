export type UserRole = 'FEEDER' | 'CARER' | 'VET_MANAGER' | 'FARM_MANAGER';

export interface User {
  id: number;
  username: string;
  name: string;
  role: UserRole;
  roleName: string;
  avatar?: string;
}

export interface LoginRequest {
  username: string;
  password: string;
}

export interface LoginResponse {
  user: User;
  token: string;
}

export const roleNames: Record<UserRole, string> = {
  FEEDER: '饲养员',
  CARER: '批次管理员',
  VET_MANAGER: '兽医主管',
  FARM_MANAGER: '场长'
};

export const demoAccounts = [
  { username: 'feeder', password: '123456', role: 'FEEDER' as UserRole, name: '张饲养员' },
  { username: 'carer', password: '123456', role: 'CARER' as UserRole, name: '李管理员' },
  { username: 'vet', password: '123456', role: 'VET_MANAGER' as UserRole, name: '王兽医' },
  { username: 'manager', password: '123456', role: 'FARM_MANAGER' as UserRole, name: '赵场长' }
];
