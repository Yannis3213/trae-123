import type { User, UserRole } from './types';

const STORAGE_KEY = 'medical_event_auth';
const TOKEN_KEY = 'medical_event_token';

const API_BASE = '/api';

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function getCurrentUser(): User | null {
  const stored = localStorage.getItem(STORAGE_KEY);
  if (!stored) return null;
  try {
    return JSON.parse(stored);
  } catch {
    return null;
  }
}

export async function login(username: string, password: string): Promise<User | null> {
  try {
    const response = await fetch(`${API_BASE}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password }),
    });
    if (!response.ok) return null;
    const data = await response.json();
    if (!data.access_token) return null;
    localStorage.setItem(TOKEN_KEY, data.access_token);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data.user));
    return data.user as User;
  } catch {
    return null;
  }
}

export function logout(): void {
  localStorage.removeItem(STORAGE_KEY);
  localStorage.removeItem(TOKEN_KEY);
}

export function isAuthenticated(): boolean {
  return getCurrentUser() !== null;
}

export function hasRole(...roles: UserRole[]): boolean {
  const user = getCurrentUser();
  if (!user) return false;
  return roles.includes(user.role);
}

export function getRoleName(role: UserRole): string {
  return role;
}
