import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Role, User } from '@/lib/types';

interface AuthState {
  token: string | null;
  role: Role | null;
  username: string | null;
  user: User | null;
  login: (token: string, user: User) => void;
  logout: () => void;
}

export const authStore = create<AuthState>()(
  persist(
    (set) => ({
      token: null,
      role: null,
      username: null,
      user: null,
      login: (token, user) =>
        set({ token, role: user.role, username: user.username, user }),
      logout: () =>
        set({ token: null, role: null, username: null, user: null }),
    }),
    {
      name: 'auth-storage',
    }
  )
);
