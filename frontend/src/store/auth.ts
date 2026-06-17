import { create } from 'zustand';
import type { User, UserRole } from '../types';
import { roleLabels } from '../types';

interface AuthState {
  user: User | null;
  role: UserRole;
  setUser: (user: User) => void;
  setRole: (role: UserRole) => void;
  logout: () => void;
  switchRole: (role: UserRole) => void;
}

const demoUsers: Record<UserRole, User> = {
  data_officer: {
    id: 'u1',
    username: 'ziliao',
    role: 'data_officer',
    name: '张资料员',
  },
  construction_manager: {
    id: 'u2',
    username: 'shigong',
    role: 'construction_manager',
    name: '李施工负责人',
  },
  project_manager: {
    id: 'u3',
    username: 'xiangmu',
    role: 'project_manager',
    name: '王项目经理',
  },
};

const safeLocalStorage = {
  getItem: (key: string) => {
    if (typeof localStorage !== 'undefined') return localStorage.getItem(key);
    return null;
  },
  setItem: (key: string, value: string) => {
    if (typeof localStorage !== 'undefined') localStorage.setItem(key, value);
  },
  removeItem: (key: string) => {
    if (typeof localStorage !== 'undefined') localStorage.removeItem(key);
  },
};

export const useAuthStore = create<AuthState>((set) => {
  const savedRole = (safeLocalStorage.getItem('currentRole') as UserRole) || 'data_officer';
  const savedUser = safeLocalStorage.getItem('currentUser');
  
  const initialUser = savedUser ? JSON.parse(savedUser) : demoUsers[savedRole];
  if (!savedUser) {
    safeLocalStorage.setItem('currentUser', JSON.stringify(initialUser));
    safeLocalStorage.setItem('currentRole', savedRole);
  }

  return {
    user: initialUser,
    role: savedRole,
    setUser: (user) => {
      set({ user });
      safeLocalStorage.setItem('currentUser', JSON.stringify(user));
      safeLocalStorage.setItem('currentRole', user.role);
    },
    setRole: (role) => set({ role }),
    logout: () => {
      set({ user: null });
      safeLocalStorage.removeItem('currentUser');
    },
    switchRole: (role) => {
      const user = demoUsers[role];
      set({ user, role });
      safeLocalStorage.setItem('currentUser', JSON.stringify(user));
      safeLocalStorage.setItem('currentRole', role);
    },
  };
});

export const getRoleLabel = (role: UserRole) => roleLabels[role];
