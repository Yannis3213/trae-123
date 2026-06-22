import { request } from './request';
import { LoginResponse } from '@/types';

export interface LoginParams {
  username: string;
  password: string;
}

export const login = (params: LoginParams) => {
  return request.post<LoginResponse>('/auth/login', params);
};
