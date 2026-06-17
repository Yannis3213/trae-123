import { request } from '@/api/client';
import { removeToken } from '@/api/client';
import { LoginRequest, Token, User, UserRole } from '@/types';

export const login = (data: LoginRequest): Promise<Token> => {
  return request<Token>({
    url: '/auth/login',
    method: 'POST',
    data,
  });
};

export const logout = (): void => {
  removeToken();
};

export const getMe = (): Promise<User> => {
  return request<User>({
    url: '/auth/me',
    method: 'GET',
  });
};

export const switchRole = (targetRole: UserRole): Promise<Token> => {
  return request<Token>({
    url: '/auth/switch-role',
    method: 'POST',
    data: { targetRole },
  });
};

export const listAvailableRoles = (): Promise<User[]> => {
  return request<User[]>({
    url: '/auth/available-roles',
    method: 'GET',
  });
};
