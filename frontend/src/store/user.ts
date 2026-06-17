import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { User, UserRole } from '@/types';
import * as authApi from '@/api/modules/auth';
import { setToken, removeToken } from '@/api/client';

interface UserState {
  token: string | null;
  userInfo: User | null;
  activeRole: UserRole | null;
  login: (username: string, password: string) => Promise<void>;
  logout: () => void;
  setActiveRole: (role: UserRole) => void;
  setUserInfo: (user: User | null) => void;
}

const ROLE_NAMES: Record<UserRole, string> = {
  agent: '客服坐席',
  supervisor: '质检主管',
  manager: '客服经理',
};

export const getRoleName = (role: UserRole): string => {
  return ROLE_NAMES[role] || role;
};

export const getAllRoles = (): UserRole[] => {
  return ['agent', 'supervisor', 'manager'];
};

export const getRoleOptions = (roles: UserRole[]) => {
  return roles.map((role) => ({
    value: role,
    label: getRoleName(role),
  }));
};

export const useUserStore = create<UserState>()(
  persist(
    (set) => ({
      token: null,
      userInfo: null,
      activeRole: null,

      login: async (username: string, password: string) => {
        const response = await authApi.login({ username, password });
        const token = response.accessToken;
        const user = response.user;

        setToken(token);

        set({
          token,
          userInfo: user || null,
          activeRole: user?.role || null,
        });
      },

      logout: () => {
        removeToken();
        set({
          token: null,
          userInfo: null,
          activeRole: null,
        });
      },

      setActiveRole: (role: UserRole) => {
        set({ activeRole: role });
      },

      setUserInfo: (user: User | null) => {
        set({ userInfo: user });
        if (user && user.role) {
          set((state) => ({
            activeRole: state.activeRole || user.role,
          }));
        }
      },
    }),
    {
      name: 'complaint-management-user',
      partialize: (state) => ({
        token: state.token,
        userInfo: state.userInfo,
        activeRole: state.activeRole,
      }),
    },
  ),
);
