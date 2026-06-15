import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type UserRole =
  | 'account_manager'
  | 'invitation_registrar'
  | 'invitation_supervisor'
  | 'review_leader';

export interface UserInfo {
  id: string;
  username: string;
  displayName: string;
  role: UserRole;
}

interface AuthState {
  token: string | null;
  user: UserInfo | null;
  setAuth: (token: string, user: UserInfo) => void;
  logout: () => void;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      token: null,
      user: null,
      setAuth: (token, user) => set({ token, user }),
      logout: () => set({ token: null, user: null }),
    }),
    { name: 'media-invitation-auth' }
  )
);

export const ROLE_NAMES: Record<UserRole, string> = {
  account_manager: '客户经理',
  invitation_registrar: '媒体邀约登记员',
  invitation_supervisor: '媒体邀约审核主管',
  review_leader: '公关传播团队复核负责人',
};

export const ROLE_COLORS: Record<UserRole, string> = {
  account_manager: 'blue',
  invitation_registrar: 'green',
  invitation_supervisor: 'orange',
  review_leader: 'purple',
};
