import { Injectable } from '@angular/core';
import { BehaviorSubject, Observable, tap } from 'rxjs';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { AuthContext, LoginRequest, LoginResponse, User, Role } from '../models/types';

const STORAGE_KEY = 'visit_record_auth';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private authSubject = new BehaviorSubject<AuthContext | null>(this.loadFromStorage());
  auth$ = this.authSubject.asObservable();

  constructor(private http: HttpClient, private router: Router) {}

  private loadFromStorage(): AuthContext | null {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) return JSON.parse(raw);
    } catch {}
    return null;
  }

  private saveToStorage(ctx: AuthContext) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(ctx));
  }

  private clearStorage() {
    localStorage.removeItem(STORAGE_KEY);
  }

  get currentUser(): User | null {
    return this.authSubject.value?.user ?? null;
  }

  get token(): string | null {
    return this.authSubject.value?.token ?? null;
  }

  get currentRole(): Role | null {
    return this.authSubject.value?.user.role ?? null;
  }

  isLoggedIn(): boolean {
    return this.authSubject.value !== null;
  }

  hasRole(roles: Role[]): boolean {
    const r = this.currentRole;
    return r !== null && roles.includes(r);
  }

  login(req: LoginRequest): Observable<LoginResponse> {
    return this.http.post<LoginResponse>('/api/auth/login', req).pipe(
      tap((resp) => {
        const ctx: AuthContext = { user: resp.user, token: resp.token };
        this.authSubject.next(ctx);
        this.saveToStorage(ctx);
      })
    );
  }

  logout(): void {
    this.authSubject.next(null);
    this.clearStorage();
    this.router.navigate(['/login']);
  }
}
