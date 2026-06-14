import { Role } from './release-application.model';

export interface RoleInfo {
  id: number;
  code: Role;
  name: string;
}

export interface User {
  id?: number;
  username: string;
  email: string;
  name?: string;
  avatar?: string;
  role?: Role;
  roles?: Role[];
  roleInfo?: RoleInfo;
  createdAt?: string;
  updatedAt?: string;
}

export interface LoginResponse {
  access_token: string;
  token_type: string;
  user: any;
}
