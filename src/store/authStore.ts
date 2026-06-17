import { create } from 'zustand';
import { User, UserRole } from '@/types';
import { api } from '@/utils/api';

interface AuthState {
  token: string | null;
  user: User | null;
  login: (token: string, user: User) => void;
  logout: () => void;
  switchRole: (role: UserRole) => Promise<void>;
}

const ROLE_USERNAME_MAP: Record<UserRole, string> = {
  front_desk: 'frontdesk',
  dentist: 'dentist',
  director: 'director',
};

export const useAuthStore = create<AuthState>((set) => ({
  token: localStorage.getItem('token'),
  user: localStorage.getItem('user') ? JSON.parse(localStorage.getItem('user')!) : null,
  login: (token, user) => {
    localStorage.setItem('token', token);
    localStorage.setItem('user', JSON.stringify(user));
    set({ token, user });
  },
  logout: () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    set({ token: null, user: null });
  },
  switchRole: async (role) => {
    const username = ROLE_USERNAME_MAP[role];
    try {
      const data = await api.login(username, '123456') as any;
      localStorage.setItem('token', data.token);
      localStorage.setItem('user', JSON.stringify(data.user));
      set({ token: data.token, user: data.user });
    } catch (e) {
      console.error('Role switch failed:', e);
    }
  },
}));
