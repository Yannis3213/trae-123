import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import { User } from '../models/user.model';
import { ApiResponse } from '../models/api-response.model';

@Injectable({
  providedIn: 'root'
})
export class UserService {
  private apiUrl = environment.apiUrl;
  private currentUserCache: User | null = null;

  constructor(private http: HttpClient) {}

  getCurrentUser(): User | null {
    if (this.currentUserCache) {
      return this.currentUserCache;
    }
    const stored = localStorage.getItem('currentUser');
    if (stored) {
      try {
        this.currentUserCache = JSON.parse(stored);
      } catch (e) {
        this.currentUserCache = null;
      }
    }
    if (!this.currentUserCache) {
      this.currentUserCache = {
        id: 1,
        username: 'default_user',
        email: 'user@example.com',
        name: '默认用户',
        role: 'registrar'
      };
    }
    return this.currentUserCache;
  }

  setCurrentUser(user: User): void {
    this.currentUserCache = user;
    localStorage.setItem('currentUser', JSON.stringify(user));
  }

  clearCurrentUser(): void {
    this.currentUserCache = null;
    localStorage.removeItem('currentUser');
  }

  getUsers(): Observable<ApiResponse<User[]>> {
    return this.http.get<ApiResponse<User[]>>(`${this.apiUrl}/users`);
  }

  getUser(id: number): Observable<ApiResponse<User>> {
    return this.http.get<ApiResponse<User>>(`${this.apiUrl}/users/${id}`);
  }

  createUser(user: User): Observable<ApiResponse<User>> {
    return this.http.post<ApiResponse<User>>(`${this.apiUrl}/users`, user);
  }

  updateUser(id: number, user: User): Observable<ApiResponse<User>> {
    return this.http.put<ApiResponse<User>>(`${this.apiUrl}/users/${id}`, user);
  }

  deleteUser(id: number): Observable<ApiResponse<void>> {
    return this.http.delete<ApiResponse<void>>(`${this.apiUrl}/users/${id}`);
  }
}
