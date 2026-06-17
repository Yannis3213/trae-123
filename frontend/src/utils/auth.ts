import { createContextId, useContext, type Signal, useSignal, useTask$ } from '@builder.io/qwik';
import type { User } from '../types';
import { apiFetch } from './api';

export interface AuthState {
  user: Signal<User | null>;
  token: Signal<string | null>;
  initialized: Signal<boolean>;
}

export const AuthContextId = createContextId<AuthState>('auth-context');

export function useAuthProvider(): AuthState {
  const user = useSignal<User | null>(null);
  const token = useSignal<string | null>(null);
  const initialized = useSignal(false);

  useTask$(async () => {
    if (typeof window === 'undefined') return;
    const savedToken = localStorage.getItem('token');
    const savedUser = localStorage.getItem('user');
    if (savedToken && savedUser) {
      token.value = savedToken;
      try {
        const currentUser = await apiFetch<User>('/auth/me');
        user.value = currentUser;
      } catch {
        localStorage.removeItem('token');
        localStorage.removeItem('user');
        token.value = null;
      }
    }
    initialized.value = true;
  });

  return { user, token, initialized };
}

export function useAuth() {
  return useContext(AuthContextId);
}

export async function doLogin(username: string, password: string) {
  return apiFetch<{ user: User; token: string }>('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ username, password }),
  });
}

export function doLogout() {
  if (typeof window !== 'undefined') {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    window.location.href = '/login';
  }
}

export function roleName(role: string): string {
  const map: Record<string, string> = {
    site_duty_officer: '值班员',
    ops_engineer: '运维工程师',
    ops_manager: '运营经理',
  };
  return map[role] || role;
}
