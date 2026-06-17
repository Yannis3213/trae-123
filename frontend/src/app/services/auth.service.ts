import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { BehaviorSubject, Observable, tap } from 'rxjs';
import { UserInfo } from '../models/order';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private userSubject = new BehaviorSubject<UserInfo | null>(null);
  user$ = this.userSubject.asObservable();

  constructor(private http: HttpClient) {
    const saved = localStorage.getItem('user');
    const token = localStorage.getItem('token');
    if (saved && token) {
      this.userSubject.next(JSON.parse(saved));
    }
  }

  getToken(): string {
    return localStorage.getItem('token') || '';
  }

  getCurrentUser(): UserInfo | null {
    return this.userSubject.value;
  }

  login(username: string, password: string): Observable<{ user: UserInfo; token: string }> {
    return this.http.post<{ user: UserInfo; token: string }>('/api/auth/login', { username, password }).pipe(
      tap((res) => {
        localStorage.setItem('user', JSON.stringify(res.user));
        localStorage.setItem('token', res.token);
        this.userSubject.next(res.user);
      })
    );
  }

  logout(): void {
    localStorage.removeItem('user');
    localStorage.removeItem('token');
    this.userSubject.next(null);
  }

  isLoggedIn(): boolean {
    return !!this.userSubject.value;
  }
}
