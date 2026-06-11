import { authApi } from '../utils/api';
import type { User, UserRole, LoginRequest, LoginResponse } from '../types';
import type { LoginParams, UserInfo } from '../types/inspection';

const TOKEN_KEY = 'auth_token';
const USER_KEY = 'current_user';

interface AuthState {
  user: User | null;
  isAuthenticated: boolean;
}

class AuthStore {
  private state: AuthState;
  private listeners: Set<() => void> = new Set();

  constructor() {
    this.state = this.loadFromStorage();
  }

  private loadFromStorage(): AuthState {
    try {
      const userStr = localStorage.getItem(USER_KEY);
      const token = localStorage.getItem(TOKEN_KEY);
      if (userStr && token) {
        const user = JSON.parse(userStr) as User;
        return {
          user,
          isAuthenticated: true,
        };
      }
    } catch (e) {
      console.error('Failed to load auth state:', e);
    }
    return {
      user: null,
      isAuthenticated: false,
    };
  }

  private saveToStorage(user: User): void {
    localStorage.setItem(TOKEN_KEY, user.token);
    localStorage.setItem(USER_KEY, JSON.stringify(user));
  }

  private clearStorage(): void {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
  }

  private notify(): void {
    this.listeners.forEach((listener) => listener());
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  getState(): AuthState {
    return { ...this.state };
  }

  getCurrentUser(): User | null {
    return this.state.user;
  }

  isLoggedIn(): boolean {
    return this.state.isAuthenticated && this.state.user !== null;
  }

  getUserRole(): UserRole | null {
    return this.state.user?.role || null;
  }

  async login(username: string, password: string): Promise<UserInfo> {
    const user = await authApi.login({
      username,
      password,
    } as LoginParams);
    const mappedUser: User = {
      id: Number(user.id),
      username: user.username,
      role: user.role,
      realName: user.name,
      token: user.token,
    };
    this.state = {
      user: mappedUser,
      isAuthenticated: true,
    };
    this.saveToStorage(mappedUser);
    this.notify();
    return user;
  }

  logout(): void {
    this.state = {
      user: null,
      isAuthenticated: false,
    };
    this.clearStorage();
    this.notify();
  }

  getMenuByRole(): { key: string; label: string; icon: string }[] {
    const role = this.getUserRole();
    const allMenus = [
      { key: 'register', label: '养殖巡检单登记', icon: '📝' },
      { key: 'verify', label: '过程核验', icon: '🔍' },
      { key: 'review', label: '复核归档', icon: '📁' },
    ];

    switch (role) {
      case '饲养员':
        return [allMenus[0]];
      case '兽医主管':
        return [allMenus[0], allMenus[1]];
      case '场长':
        return allMenus;
      default:
        return [];
    }
  }
}

export const authStore = new AuthStore();
export default authStore;
