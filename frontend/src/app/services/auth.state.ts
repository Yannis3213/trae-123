import { Injectable } from '@angular/core';
import { User } from '../types';

const STORAGE_KEY = 'current_user';

@Injectable({ providedIn: 'root' })
export class AuthState {
  private user: User | null = null;

  constructor() {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      try { this.user = JSON.parse(raw); } catch { this.user = null; }
    }
  }

  get(): User | null {
    return this.user;
  }

  set(user: User) {
    this.user = user;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(user));
  }

  clear() {
    this.user = null;
    localStorage.removeItem(STORAGE_KEY);
  }

  getUserId(): string {
    return this.user?.id || '';
  }

  isRole(roles: string[]): boolean {
    if (!this.user) return false;
    return roles.includes(this.user.role);
  }
}
