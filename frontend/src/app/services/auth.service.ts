import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { BehaviorSubject, Observable, tap, catchError, of, map } from 'rxjs';
import { User, LoginRequest, LoginResponse, UserRole, roleNames, demoAccounts } from '../models/user.model';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private currentUserSubject = new BehaviorSubject<User | null>(null);
  public currentUser$ = this.currentUserSubject.asObservable();

  private tokenKey = 'auth_token';
  private userKey = 'current_user';
  private apiBase = '/api/auth';

  constructor(private http: HttpClient) {
    const savedUser = localStorage.getItem(this.userKey);
    const savedToken = localStorage.getItem(this.tokenKey);
    if (savedUser && savedToken) {
      try {
        this.currentUserSubject.next(JSON.parse(savedUser));
      } catch {
        this.logout();
      }
    }
  }

  get currentUser(): User | null {
    return this.currentUserSubject.value;
  }

  get token(): string | null {
    return localStorage.getItem(this.tokenKey);
  }

  login(request: LoginRequest): Observable<LoginResponse> {
    return this.http.post<{ code: number; message: string; data: LoginResponse }>(`${this.apiBase}/login`, request).pipe(
      map(res => res.data),
      tap(response => {
        localStorage.setItem(this.tokenKey, response.token);
        localStorage.setItem(this.userKey, JSON.stringify(response.user));
        this.currentUserSubject.next(response.user);
      })
    );
  }

  loginByRole(role: UserRole): Observable<LoginResponse> {
    const account = demoAccounts.find(a => a.role === role);
    if (!account) {
      throw new Error('角色不存在');
    }
    return this.login({ username: account.username, password: account.password });
  }

  logout(): void {
    localStorage.removeItem(this.tokenKey);
    localStorage.removeItem(this.userKey);
    this.currentUserSubject.next(null);
  }

  hasRole(role: UserRole | UserRole[]): boolean {
    const user = this.currentUser;
    if (!user) return false;
    if (Array.isArray(role)) {
      return role.includes(user.role);
    }
    return user.role === role;
  }

  isAuthenticated(): boolean {
    return !!this.currentUser && !!this.token;
  }

  getRoleName(role: UserRole): string {
    return roleNames[role] || role;
  }
}
