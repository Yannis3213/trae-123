import { writable } from 'svelte/store';
import type { User } from './types';

export const API_BASE = '/api';

export const currentUser = writable<User | null>(null);

export function setCurrentUser(user: User | null) {
  currentUser.set(user);
  if (user) {
    localStorage.setItem('current_user', JSON.stringify(user));
  } else {
    localStorage.removeItem('current_user');
  }
}

export function loadCurrentUser(): User | null {
  const raw = localStorage.getItem('current_user');
  if (raw) {
    try {
      return JSON.parse(raw);
    } catch {
      return null;
    }
  }
  return null;
}
