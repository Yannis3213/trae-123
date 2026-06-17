import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { User, UserRole } from '@/types';
import * as authApi from '@/api/modules/auth';
import { setToken, removeToken } from '@/api/client';

interface UserState {
  token: string | null;
  userInfo: User | null;
  activeRole: UserRole | null;
  availableRoles: User[];
  refreshVersion: number;
  login: (username: string, password: string) => Promise<void>;
  logout: () => void;
  setActiveRole: (role: UserRole) => void;
  switchActiveRole: (targetRole: UserRole) => Promise<void>;
  setUserInfo: (user: User | null) => void;
  incrementRefresh: () => void;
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
    (set, get) => ({
      token: null,
      userInfo: null,
      activeRole: null,
      availableRoles: [],
      refreshVersion: 0,

      incrementRefresh: () => {
        set((state) => ({ refreshVersion: state.refreshVersion + 1 }));
      },

      login: async (username: string, password: string) => {
        const response = await authApi.login({ username, password });
        const token = response.accessToken;
        const user = response.user;

        setToken(token);

        let availableRoles: User[] = [];
        try {
          availableRoles = await authApi.listAvailableRoles();
        } catch {
          availableRoles = [
            { id: 1, username, realName: user?.realName || username, role: 'agent' },
            { id: 2, username, realName: user?.realName || username, role: 'supervisor' },
            { id: 3, username, realName: user?.realName || username, role: 'manager' },
          ];
        }

        set({
          token,
          userInfo: user || null,
          activeRole: user?.role || null,
          availableRoles,
          refreshVersion: get().refreshVersion + 1,
        });
      },

      logout: () => {
        removeToken();
        set({
          token: null,
          userInfo: null,
          activeRole: null,
          availableRoles: [],
          refreshVersion: get().refreshVersion + 1,
        });
      },

      setActiveRole: (role: UserRole) => {
        set({ activeRole: role });
      },

      switchActiveRole: async (targetRole: UserRole) => {
        const response = await authApi.switchRole(targetRole);
        const newToken = response.accessToken;
        const newUser = response.user;

        setToken(newToken);

        set({
          token: newToken,
          userInfo: newUser || get().userInfo,
          activeRole: targetRole,
          refreshVersion: get().refreshVersion + 1,
        });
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
        availableRoles: state.availableRoles,
        refreshVersion: state.refreshVersion,
      }),
    },
  ),
);
