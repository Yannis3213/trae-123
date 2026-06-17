import type { User, UserRole } from '../types';

interface AuthState {
  user: User | null;
  isLoggedIn: boolean;
}

type Listener = (state: AuthState) => void;

class AuthStore {
  private state: AuthState = {
    user: null,
    isLoggedIn: false,
  };
  private listeners: Listener[] = [];

  constructor() {
    this.restoreFromStorage();
  }

  private restoreFromStorage() {
    const token = localStorage.getItem('auth_token');
    const userStr = localStorage.getItem('auth_user');
    if (token && userStr) {
      try {
        const user = JSON.parse(userStr) as User;
        this.state = { user, isLoggedIn: true };
      } catch {
        localStorage.removeItem('auth_token');
        localStorage.removeItem('auth_user');
      }
    }
  }

  getState(): AuthState {
    return { ...this.state };
  }

  getUser(): User | null {
    return this.state.user;
  }

  isLoggedIn(): boolean {
    return this.state.isLoggedIn;
  }

  login(user: User, token: string) {
    this.state = { user, isLoggedIn: true };
    localStorage.setItem('auth_token', token);
    localStorage.setItem('auth_user', JSON.stringify(user));
    this.notify();
  }

  logout() {
    this.state = { user: null, isLoggedIn: false };
    localStorage.removeItem('auth_token');
    localStorage.removeItem('auth_user');
    this.notify();
    window.location.hash = '#/login';
  }

  switchRole(role: UserRole) {
    if (this.state.user) {
      this.state.user = { ...this.state.user, role };
      localStorage.setItem('auth_user', JSON.stringify(this.state.user));
      this.notify();
    }
  }

  subscribe(listener: Listener): () => void {
    this.listeners.push(listener);
    return () => {
      this.listeners = this.listeners.filter((l) => l !== listener);
    };
  }

  private notify() {
    const state = { ...this.state };
    this.listeners.forEach((listener) => listener(state));
  }
}

export const authStore = new AuthStore();

export function getToken(): string | null {
  return localStorage.getItem('auth_token');
}
