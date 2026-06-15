import type { User, UserRole } from './types';

const STORAGE_KEY = 'medical_event_auth';

const demoUsers: User[] = [
  {
    id: '1',
    username: 'secretary',
    name: '张秘书',
    role: 'dept_secretary',
    department: '内科',
  },
  {
    id: '2',
    username: 'doctor',
    name: '李医生',
    role: 'quality_doctor',
  },
  {
    id: '3',
    username: 'director',
    name: '王主任',
    role: 'director',
  },
];

export function getCurrentUser(): User | null {
  const stored = localStorage.getItem(STORAGE_KEY);
  if (!stored) return null;
  try {
    return JSON.parse(stored);
  } catch {
    return null;
  }
}

export function login(username: string, password: string): User | null {
  const user = demoUsers.find((u) => u.username === username);
  if (user && password === '123456') {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(user));
    return user;
  }
  return null;
}

export function logout(): void {
  localStorage.removeItem(STORAGE_KEY);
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
  const names: Record<UserRole, string> = {
    dept_secretary: '科室秘书',
    quality_doctor: '质控医生',
    director: '医务部主任',
  };
  return names[role] || role;
}
