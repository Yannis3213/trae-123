import { create } from 'zustand';
import type { UserInfo, UserRole } from '@/types';
import { login } from '@/api/auth';

interface UserState {
  user: UserInfo | null;
  token: string | null;
  loading: boolean;
  setUser: (user: UserInfo) => void;
  setToken: (token: string) => void;
  loginWithRole: (role: UserRole) => Promise<void>;
  clearUser: () => void;
}

const roleCredentials: Record<UserRole, { username: string; password: string }> = {
  FIELD_ADMIN: { username: 'field_admin', password: '123456' },
  AGRONOMIST: { username: 'agronomist', password: '123456' },
  DIRECTOR: { username: 'director', password: '123456' },
};

export const useUserStore = create<UserState>((set) => ({
  user: null,
  token: null,
  loading: false,
  setUser: (user) => set({ user }),
  setToken: (token) => {
    localStorage.setItem('token', token);
    set({ token });
  },
  loginWithRole: async (role: UserRole) => {
    set({ loading: true });
    try {
      const creds = roleCredentials[role];
      const result = await login(creds.username, creds.password);
      set({ user: result.user, token: result.token, loading: false });
      localStorage.setItem('token', result.token);
    } catch (error) {
      set({ loading: false });
      throw error;
    }
  },
  clearUser: () => {
    localStorage.removeItem('token');
    set({ user: null, token: null });
  },
}));
