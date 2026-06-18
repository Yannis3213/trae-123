import type { User } from '../types';

export class AuthStore {
  private static instance: AuthStore;
  private user: User | null = null;
  private token: string | null = null;
  private listeners: Set<() => void> = new Set();

  private constructor() {
    this.token = localStorage.getItem('access_token');
    const userStr = localStorage.getItem('current_user');
    if (userStr) {
      try {
        this.user = JSON.parse(userStr);
      } catch {
        this.user = null;
      }
    }
  }

  static getInstance(): AuthStore {
    if (!AuthStore.instance) {
      AuthStore.instance = new AuthStore();
    }
    return AuthStore.instance;
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private notify(): void {
    this.listeners.forEach((listener) => listener());
  }

  setAuth(token: string, user: User): void {
    this.token = token;
    this.user = user;
    localStorage.setItem('access_token', token);
    localStorage.setItem('current_user', JSON.stringify(user));
    this.notify();
  }

  logout(): void {
    this.token = null;
    this.user = null;
    localStorage.removeItem('access_token');
    localStorage.removeItem('current_user');
    this.notify();
  }

  isAuthenticated(): boolean {
    return !!this.token;
  }

  getUser(): User | null {
    return this.user;
  }

  getToken(): string | null {
    return this.token;
  }

  getRole(): string | null {
    return this.user?.role || null;
  }

  getBusinessLine(): string {
    const role = this.user?.role;
    switch (role) {
      case 'progress_registrar':
        return 'registration';
      case 'review_supervisor':
        return 'verification';
      case 'review_chief':
        return 'archiving';
      case 'chief_representative':
        return 'all';
      default:
        return 'registration';
    }
  }

  canCreateReport(): boolean {
    return this.user?.role === 'progress_registrar';
  }

  canEditReport(status: string): boolean {
    if (this.user?.role !== 'progress_registrar') return false;
    return status === 'pending_review' || status === 'correction_required';
  }

  canSubmitReport(status: string, businessLine: string): boolean {
    if (this.user?.role !== 'progress_registrar') return false;
    return status === 'pending_review' && businessLine === 'registration';
  }

  canReview(status: string, businessLine: string): boolean {
    if (this.user?.role !== 'review_supervisor') return false;
    return (status === 'pending_review' || status === 'correction_required') && businessLine === 'verification';
  }

  canReject(status: string, businessLine: string): boolean {
    if (this.user?.role === 'review_supervisor') {
      return status === 'pending_review' && businessLine === 'verification';
    }
    if (this.user?.role === 'review_chief') {
      return status === 'reviewed' && businessLine === 'archiving';
    }
    return false;
  }

  canArchive(status: string, businessLine: string, isOverdue: boolean): boolean {
    if (this.user?.role !== 'review_chief') return false;
    if (isOverdue) return false;
    return status === 'reviewed' && businessLine === 'archiving';
  }

  canSync(status: string): boolean {
    if (this.user?.role !== 'review_chief') return false;
    return status === 'archived';
  }

  canCreateCorrection(businessLine: string): boolean {
    if (this.user?.role === 'review_supervisor') {
      return businessLine === 'verification';
    }
    if (this.user?.role === 'review_chief') {
      return businessLine === 'archiving';
    }
    return false;
  }

  canResolveCorrection(): boolean {
    return this.user?.role === 'progress_registrar';
  }
}

export const authStore = AuthStore.getInstance();
