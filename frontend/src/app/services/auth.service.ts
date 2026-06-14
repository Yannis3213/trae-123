import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, tap, map } from 'rxjs';
import { ApiResponse, LoginResponse, User, UserRole } from '../interfaces/task.interface';

const TOKEN_KEY = 'auth_token';
const USER_KEY = 'auth_user';

@Injectable({
  providedIn: 'root',
})
export class AuthService {
  constructor(private http: HttpClient) {}

  login(username: string, password: string): Observable<LoginResponse> {
    return this.http
      .post<ApiResponse<LoginResponse>>('/api/auth/login', { username, password })
      .pipe(
        map((resp) => (resp as ApiResponse<LoginResponse>).data),
        tap((data) => {
          localStorage.setItem(TOKEN_KEY, data.token);
          localStorage.setItem(USER_KEY, JSON.stringify(data.user));
        })
      );
  }

  logout(): void {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
  }

  getToken(): string | null {
    return localStorage.getItem(TOKEN_KEY);
  }

  getUser(): User | null {
    const userStr = localStorage.getItem(USER_KEY);
    if (userStr) {
      try {
        return JSON.parse(userStr) as User;
      } catch {
        return null;
      }
    }
    return null;
  }

  getRole(): UserRole | null {
    const user = this.getUser();
    return user ? user.role : null;
  }

  getCurrentUserId(): number | null {
    const user = this.getUser();
    return user ? user.id : null;
  }

  isLoggedIn(): boolean {
    return !!this.getToken();
  }
}
