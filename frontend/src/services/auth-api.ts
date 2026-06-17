import { apiClient } from './api-client';
import type { User, UserRole } from '../types';

export interface LoginResponse {
  token: string;
  user: User;
}

export const authApi = {
  login(username: string, password: string, role: UserRole): Promise<LoginResponse> {
    return apiClient.post<LoginResponse>('/auth/login', { username, password, role });
  },

  logout(): Promise<{ success: boolean }> {
    return apiClient.post<{ success: boolean }>('/auth/logout');
  },
};
