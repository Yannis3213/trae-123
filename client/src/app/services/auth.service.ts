import { Injectable, signal, computed } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { Observable, tap, of, catchError } from 'rxjs';
import { User, ApiResponse } from '../models';

const TOKEN_KEY = 'zqzl_token';
const USER_KEY = 'zqzl_user';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private _token = signal<string>(sessionStorage.getItem(TOKEN_KEY) || '');
  private _user = signal<User | null>(null);

  token = this._token.asReadonly();
  user = this._user.asReadonly();
  isLoggedIn = computed(() => !!this._token());
  role = computed(() => this._user()?.role || '');

  constructor(private http: HttpClient, private router: Router) {
    const stored = sessionStorage.getItem(USER_KEY);
    if (stored) {
      try { this._user.set(JSON.parse(stored)); } catch {}
    }
  }

  login(username: string, password: string): Observable<ApiResponse<{ token: string; user: User }>> {
    return this.http.post<ApiResponse<{ token: string; user: User }>>(
      '/api/auth/login', { username, password }
    ).pipe(
      tap(res => {
        if (res.code === 0 && res.data) {
          this._token.set(res.data.token);
          this._user.set(res.data.user);
          sessionStorage.setItem(TOKEN_KEY, res.data.token);
          sessionStorage.setItem(USER_KEY, JSON.stringify(res.data.user));
        }
      })
    );
  }

  logout(): void {
    this._token.set('');
    this._user.set(null);
    sessionStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(USER_KEY);
    this.router.navigate(['/login']);
  }

  hasRole(...roles: string[]): boolean {
    const r = this.role();
    return roles.includes(r);
  }
}
