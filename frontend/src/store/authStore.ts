import { create } from 'zustand';
import { User, UserRole } from '../types';

interface AuthState {
  user: User | null;
  login: (user: User) => void;
  logout: () => void;
  switchRole: (role: UserRole) => void;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,

  login: (user: User) => {
    localStorage.setItem('user', JSON.stringify(user));
    set({ user });
  },

  logout: () => {
    localStorage.removeItem('user');
    set({ user: null });
  },

  switchRole: (role: UserRole) => {
    const { user } = get();
    if (!user) return;

    const roleMap: Record<UserRole, Partial<User>> = {
      advisor: { userId: 'u1', username: 'advisor', name: '张服务顾问', role: 'advisor' },
      technician: { userId: 'u2', username: 'technician', name: '李维修技师', role: 'technician' },
      manager: { userId: 'u3', username: 'manager', name: '王售后经理', role: 'manager' },
    };

    const newUser = { ...user, ...roleMap[role] };
    localStorage.setItem('user', JSON.stringify(newUser));
    set({ user: newUser });
  },
}));
