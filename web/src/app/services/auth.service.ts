import { Injectable, signal } from '@angular/core';
import { User, LoginRequest, MeterReadingRecord } from '../models/interfaces';
import { ApiService } from './api.service';

@Injectable({ providedIn: 'root' })
export class AuthService {
  currentUser = signal<User | null>(null);
  isLoggedIn = signal<boolean>(false);

  constructor(private api: ApiService) {
    const saved = localStorage.getItem('user');
    if (saved) {
      try {
        const user = JSON.parse(saved);
        this.currentUser.set(user);
        this.isLoggedIn.set(true);
      } catch {}
    }
  }

  login(req: LoginRequest): Promise<User> {
    return new Promise((resolve, reject) => {
      this.api.login(req).subscribe({
        next: (res) => {
          localStorage.setItem('token', res.token);
          localStorage.setItem('user', JSON.stringify(res.user));
          this.currentUser.set(res.user);
          this.isLoggedIn.set(true);
          resolve(res.user);
        },
        error: (err) => reject(err.message || '登录失败')
      });
    });
  }

  logout(): void {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    this.currentUser.set(null);
    this.isLoggedIn.set(false);
  }

  switchRole(username: string, password: string): Promise<User> {
    return this.login({ username, password });
  }

  getUserId(): number {
    return this.currentUser()?.id || 0;
  }

  getUserName(): string {
    return this.currentUser()?.display_name || '';
  }

  getRole(): string {
    return this.currentUser()?.role || '';
  }

  getRoleLabel(): string {
    const role = this.getRole();
    switch (role) {
      case 'window_staff': return '窗口人员';
      case 'supervisor': return '抄表主管';
      case 'manager': return '营业经理';
      default: return '';
    }
  }

  isHandler(record: MeterReadingRecord): boolean {
    return record.handler_id === this.getUserId();
  }

  canCreate(): boolean {
    return this.getRole() === 'window_staff';
  }

  canProcessPending(): boolean {
    return this.getRole() === 'supervisor';
  }

  canProcessPassed(): boolean {
    return this.getRole() === 'manager';
  }

  canReturn(): boolean {
    return this.getRole() === 'supervisor' || this.getRole() === 'manager';
  }
}
