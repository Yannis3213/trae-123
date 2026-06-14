import request from './request';
import type { UserInfo, UserRole } from '@/types';

export interface LoginResult {
  token: string;
  user: UserInfo;
}

export const login = (username: string, password: string) => {
  return request.post<LoginResult, LoginResult>('/auth/login', {
    username,
    password,
  });
};

export const getCurrentUser = () => {
  return request.get<UserInfo, UserInfo>('/auth/me');
};

export const getRoles = () => {
  return request.get<UserRole[], UserRole[]>('/auth/roles');
};
