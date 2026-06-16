import { useState, useCallback } from 'preact/hooks';
import type { User, UserRole } from '@shared/types';

const TOKEN_KEY = 'calibration_token';
const USER_KEY = 'calibration_user';

function getStoredUser(): User | null {
  try {
    const raw = localStorage.getItem(USER_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function getStoredToken(): string {
  return localStorage.getItem(TOKEN_KEY) || '';
}

let currentUserState: User | null = getStoredUser();
let currentTokenState: string = getStoredToken();
const listeners: Set<() => void> = new Set();

function notify() {
  listeners.forEach((fn) => fn());
}

export function useAuth() {
  const [, forceUpdate] = useState(0);
  const subscribe = useCallback(() => {
    const handler = () => forceUpdate((n) => n + 1);
    listeners.add(handler);
    return () => listeners.delete(handler);
  }, []);

  useState(() => {
    subscribe();
  });

  return {
    currentUser: currentUserState,
    token: currentTokenState,
    isLoggedIn: !!currentTokenState && !!currentUserState,
    role: currentUserState?.role || null as UserRole | null,
  };
}

export async function login(username: string, password: string) {
  const res = await fetch('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }),
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({ message: '登录失败' }));
    throw new Error(err.message || '登录失败');
  }

  const data = await res.json();
  currentTokenState = data.token;
  currentUserState = {
    id: data.userId ?? 0,
    username,
    name: data.name,
    role: data.role,
  };

  localStorage.setItem(TOKEN_KEY, data.token);
  localStorage.setItem(USER_KEY, JSON.stringify(currentUserState));
  notify();
}

export function logout() {
  currentTokenState = '';
  currentUserState = null;
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
  notify();
}

export function getToken(): string {
  return currentTokenState;
}
