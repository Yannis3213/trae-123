import { createSignal, createEffect } from 'solid-js';
import type { UserInfo, UserRole } from '../types';
import { ROLE_LABEL } from '../types';

const STORAGE_KEY = 'kindergarten_current_user';

export const demoAccounts: { username: string; password: string; label: string }[] = [
  { username: 'registrar01', password: '123456', label: '王小芳 · 接送登记员' },
  { username: 'registrar02', password: '123456', label: '李小梅 · 接送登记员' },
  { username: 'auditor01',   password: '123456', label: '张丽华 · 接送审核主管' },
  { username: 'auditor02',   password: '123456', label: '陈大伟 · 接送审核主管' },
  { username: 'principal01', password: '123456', label: '赵园长 · 幼儿园复核负责人' },
];

function loadCurrentUser(): UserInfo | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw) as UserInfo;
  } catch {}
  return null;
}

export const [currentUser, setCurrentUser] = createSignal<UserInfo | null>(loadCurrentUser());

createEffect(() => {
  const user = currentUser();
  if (user) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(user));
  } else {
    localStorage.removeItem(STORAGE_KEY);
  }
});

export function normalizeUser(raw: any): UserInfo {
  return {
    id: raw.id,
    username: raw.username,
    realName: raw.real_name || raw.realName,
    role: raw.role,
    roleName: raw.role_name || raw.roleName || ROLE_LABEL[raw.role as UserRole] || raw.role,
    kindergartenId: raw.kindergarten_id || raw.kindergartenId,
    kindergartenName: raw.kindergarten_name || raw.kindergartenName,
  };
}

export function logout(): void {
  setCurrentUser(null);
}

export const [selectedRecords, setSelectedRecords] = createSignal<Set<string>>(new Set());

export function toggleRecordSelection(id: string): void {
  const next = new Set(selectedRecords());
  if (next.has(id)) {
    next.delete(id);
  } else {
    next.add(id);
  }
  setSelectedRecords(next);
}

export function clearSelection(): void {
  setSelectedRecords(new Set<string>());
}

export function selectAll(ids: string[]): void {
  setSelectedRecords(new Set(ids));
}
