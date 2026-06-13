'use client';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { UserInfo, Role, OrderStatus } from '@/types';
import { apiLogin, apiGetMe } from '@/lib/api';

interface AuthState {
  token: string | null;
  user: UserInfo | null;
  isLoading: boolean;
  dataVersion: number;
  login: (username: string, password: string) => Promise<void>;
  logout: () => void;
  refreshMe: () => Promise<void>;
  setUser: (user: UserInfo) => void;
  bumpDataVersion: () => void;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      token: null,
      user: null,
      isLoading: false,
      dataVersion: 0,

      login: async (username, password) => {
        set({ isLoading: true });
        try {
          const resp = await apiLogin(username, password);
          if (typeof window !== 'undefined') {
            localStorage.setItem('token', resp.access_token);
          }
          set({ token: resp.access_token, user: resp.user });
        } finally {
          set({ isLoading: false });
        }
      },

      logout: () => {
        if (typeof window !== 'undefined') {
          localStorage.removeItem('token');
          localStorage.removeItem('user');
        }
        set({ token: null, user: null });
      },

      refreshMe: async () => {
        try {
          const user = await apiGetMe();
          set({ user });
        } catch (_) {
          get().logout();
        }
      },

      setUser: (user) => set({ user }),
      bumpDataVersion: () => set((s) => ({ dataVersion: s.dataVersion + 1 })),
    }),
    {
      name: 'auth-storage',
      partialize: (s) => ({ token: s.token, user: s.user }),
    },
  ),
);

export const roleActionMap: Record<
  Role,
  Partial<Record<OrderStatus, { action: string; label: string }[]>>
> = {
  招生顾问: {
    待接单: [
      { action: 'cancel', label: '撤销申请' },
    ],
    已退回: [
      { action: 'resubmit', label: '补正重提' },
    ],
  },
  教务主管: {
    待接单: [
      { action: 'accept', label: '接单通过' },
      { action: 'return_rectify', label: '退回补正' },
      { action: 'reject', label: '拒绝申请' },
    ],
    已接单: [
      { action: 'confirm_use', label: '确认取用' },
    ],
    使用中: [
      { action: 'register_return', label: '归还登记' },
    ],
  },
  校务负责人: {
    待验收: [
      { action: 'acceptance_pass', label: '验收通过' },
      { action: 'acceptance_return', label: '验收退回补正' },
    ],
  },
};
