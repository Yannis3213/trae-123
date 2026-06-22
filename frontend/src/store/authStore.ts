import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { User } from '@/types';

interface AuthState {
  token: string | null;
  userInfo: User | null;
  setAuth: (token: string, userInfo: User) => void;
  clearAuth: () => void;
  isAuthenticated: () => boolean;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      token: null,
      userInfo: null,
      setAuth: (token, userInfo) => set({ token, userInfo }),
      clearAuth: () => set({ token: null, userInfo: null }),
      isAuthenticated: () => !!get().token,
    }),
    {
      name: 'lease-auth-storage',
      partialize: (state) => ({ token: state.token, userInfo: state.userInfo }),
    },
  ),
);
