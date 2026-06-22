import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { map, tap } from 'rxjs/operators';
import {
  User, LoginResponse, ShippingOrder, OrderDetailResponse,
  AuditLog, BatchResult, BatchDetailResponse, Statistics, PageResult
} from '../models';

export const API_BASE = '/api';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private tokenKey = 'freight_token';
  private userKey = 'freight_user';

  constructor(private http: HttpClient) {}

  login(username: string, password: string): Observable<LoginResponse> {
    return this.http.post<LoginResponse>(`${API_BASE}/auth/login`, { username, password }).pipe(
      tap(res => {
        localStorage.setItem(this.tokenKey, res.token);
        localStorage.setItem(this.userKey, JSON.stringify(res.userInfo));
      })
    );
  }

  logout(): void {
    localStorage.removeItem(this.tokenKey);
    localStorage.removeItem(this.userKey);
  }

  getToken(): string | null {
    return localStorage.getItem(this.tokenKey);
  }

  getUser(): User | null {
    const s = localStorage.getItem(this.userKey);
    return s ? JSON.parse(s) : null;
  }

  isAuthenticated(): boolean {
    return !!this.getToken();
  }

  getRole(): string {
    return this.getUser()?.role || '';
  }

  me(): Observable<User> {
    return this.http.get<User>(`${API_BASE}/auth/me`);
  }
}
