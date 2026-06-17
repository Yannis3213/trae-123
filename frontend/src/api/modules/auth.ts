import { request } from '@/api/client';
import { removeToken } from '@/api/client';
import { LoginRequest, Token, User } from '@/types';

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
