import { create } from 'zustand';
import type { AuthToken, UserRole } from '../types';
import { apiClient } from '../api/client';

interface AuthState {
  user: AuthToken | null;
  token: string | null;
  isLoading: boolean;
  error: string | null;
  
  login: (username: string, password: string) => Promise<boolean>;
  logout: () => void;
  checkAuth: () => Promise<boolean>;
  setUser: (user: AuthToken | null) => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  token: null,
  isLoading: false,
  error: null,

  login: async (username: string, password: string) => {
    set({ isLoading: true, error: null });
    
    try {
      const response = await apiClient.login(username, password);
      
      if (response.success && response.data) {
        apiClient.setToken(response.data.token);
        set({
          user: response.data.user,
          token: response.data.token,
          isLoading: false,
        });
        return true;
      } else {
        set({
          error: response.error?.message || '登录失败',
          isLoading: false,
        });
        return false;
      }
    } catch (error: any) {
      set({
        error: error.message || '登录失败',
        isLoading: false,
      });
      return false;
    }
  },

  logout: () => {
    apiClient.clearToken();
    set({ user: null, token: null, error: null });
  },

  checkAuth: async () => {
    const token = apiClient.getToken();
    if (!token) {
      set({ user: null });
      return false;
    }

    try {
      const response = await apiClient.getCurrentUser();
      if (response.success && response.data) {
        set({ user: response.data, token });
        return true;
      } else {
        apiClient.clearToken();
        set({ user: null, token: null });
        return false;
      }
    } catch {
      apiClient.clearToken();
      set({ user: null, token: null });
      return false;
    }
  },

  setUser: (user: AuthToken | null) => {
    set({ user });
  },
}));

export const hasPermission = (userRole: UserRole | null | undefined, allowedRoles: UserRole[]): boolean => {
  if (!userRole) return false;
  return allowedRoles.includes(userRole);
};

export const canSubmit = (userRole: UserRole | null | undefined): boolean => {
  return hasPermission(userRole, ['STORE_MANAGER']);
};

export const canVerify = (userRole: UserRole | null | undefined): boolean => {
  return hasPermission(userRole, ['QC_SPECIALIST']);
};

export const canReview = (userRole: UserRole | null | undefined): boolean => {
  return hasPermission(userRole, ['OPERATIONS_MANAGER']);
};

export const canReject = (userRole: UserRole | null | undefined): boolean => {
  return hasPermission(userRole, ['QC_SPECIALIST', 'OPERATIONS_MANAGER']);
};
