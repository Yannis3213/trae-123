import { Injectable } from '@angular/core';
import { Router } from '@angular/router';
import { NzMessageService } from 'ng-zorro-antd/message';
import { BehaviorSubject, Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import { Role, RoleDisplayNames } from '../models/release-application.model';
import { ApiResponse } from '../models/api-response.model';
import { User, LoginResponse, RoleInfo } from '../models/user.model';
import axios from 'axios';

export const DEMO_ACCOUNTS: { username: string; password: string; role: Role; name: string }[] = [
  { username: 'registrar01', password: '123456', role: Role.REGISTRAR, name: '发布登记员王芳' },
  { username: 'auditor01', password: '123456', role: Role.AUDITOR, name: '发布审核主管李强' },
  { username: 'reviewer01', password: '123456', role: Role.REVIEWER, name: '项目组复核赵敏' },
  { username: 'pmassist01', password: '123456', role: Role.PM_ASSISTANT, name: '项目助理陈静' },
  { username: 'devlead01', password: '123456', role: Role.DEV_LEAD, name: '开发负责人周杰' },
  { username: 'delivery01', password: '123456', role: Role.DELIVERY_MGR, name: '交付经理吴涛' }
];

function mapRoleToRoleInfo(role: Role, index: number): RoleInfo {
  return {
    id: index + 1,
    code: role,
    name: RoleDisplayNames[role]
  };
}

function mapApiUserToUser(apiUser: any, index: number = 0): User {
  const roleStr = apiUser.role as Role;
  const role = Object.values(Role).includes(roleStr) ? roleStr : Role.REGISTRAR;
  return {
    id: apiUser.id,
    username: apiUser.username,
    name: apiUser.full_name || apiUser.name,
    email: apiUser.email || `${apiUser.username}@example.com`,
    role: role,
    roles: [role],
    roleInfo: mapRoleToRoleInfo(role, index),
    createdAt: apiUser.created_at || new Date().toISOString(),
    updatedAt: apiUser.updated_at || new Date().toISOString()
  };
}

@Injectable({
  providedIn: 'root'
})
export class AuthService {
  private readonly TOKEN_KEY = 'token';
  private readonly USER_KEY = 'user_info';

  private currentUserSubject: BehaviorSubject<User | null>;
  public currentUser$: Observable<User | null>;

  constructor(
    private router: Router,
    private message: NzMessageService
  ) {
    const stored = localStorage.getItem(this.USER_KEY);
    const user = stored ? JSON.parse(stored) : null;
    this.currentUserSubject = new BehaviorSubject<User | null>(user);
    this.currentUser$ = this.currentUserSubject.asObservable();
  }

  async login(username: string, password: string): Promise<User> {
    try {
      let response;
      try {
        const fd = new FormData();
        fd.append('username', username);
        fd.append('password', password);
        response = await axios.post<ApiResponse<LoginResponse>>(
          `${environment.apiUrl}/auth/login`,
          fd
        );
      } catch (formDataError: any) {
        response = await axios.post<ApiResponse<LoginResponse>>(
          `${environment.apiUrl}/auth/login`,
          { username, password },
          { headers: { 'Content-Type': 'application/json' } }
        );
      }

      const { code, data, message } = response.data;

      if (code !== 0) {
        throw new Error(message || '登录失败');
      }

      const token = data.access_token;
      const acctIdx = DEMO_ACCOUNTS.findIndex(a => a.username === username);
      const user = mapApiUserToUser(data.user, acctIdx >= 0 ? acctIdx : 0);
      this.saveAuth(token, user);
      this.message.success('登录成功');
      return user;
    } catch (error: any) {
      if (error.response) {
        const msg = error.response?.data?.message || error.message;
        this.message.error(msg);
        throw new Error(msg);
      }
      return this.mockLogin(username, password);
    }
  }

  private mockLogin(username: string, password: string): User {
    const acctIdx = DEMO_ACCOUNTS.findIndex(a => a.username === username);
    const account = acctIdx >= 0 ? DEMO_ACCOUNTS[acctIdx] : null;
    if (!account) {
      this.message.error('用户不存在');
      throw new Error('用户不存在');
    }
    if (account.password !== password) {
      this.message.error('密码错误');
      throw new Error('密码错误');
    }

    const mockUser: User = {
      id: acctIdx + 1,
      username: account.username,
      name: account.name,
      email: `${account.username}@example.com`,
      role: account.role,
      roles: [account.role],
      roleInfo: {
        id: acctIdx + 1,
        code: account.role,
        name: RoleDisplayNames[account.role]
      },
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    const mockToken = 'mock_token_' + Date.now();
    this.saveAuth(mockToken, mockUser);
    this.message.success('登录成功（演示模式）');
    return mockUser;
  }

  private saveAuth(token: string, user: User): void {
    localStorage.setItem(this.TOKEN_KEY, token);
    localStorage.setItem(this.USER_KEY, JSON.stringify(user));
    this.currentUserSubject.next(user);
  }

  logout(): void {
    localStorage.removeItem(this.TOKEN_KEY);
    localStorage.removeItem(this.USER_KEY);
    this.currentUserSubject.next(null);
    this.message.info('已退出登录');
    this.router.navigate(['/login']);
  }

  getCurrentUser(): User | null {
    const stored = localStorage.getItem(this.USER_KEY);
    return stored ? JSON.parse(stored) : null;
  }

  getToken(): string | null {
    return localStorage.getItem(this.TOKEN_KEY);
  }

  getUserRole(): Role | null {
    const user = this.getCurrentUser();
    return (user?.role as Role) || null;
  }

  hasRole(roles: Role[]): boolean {
    const userRole = this.getUserRole();
    if (!userRole) return false;
    return roles.includes(userRole);
  }

  isLoggedIn(): boolean {
    return !!this.getToken();
  }

  switchRole(userId: number): void {
    const idx = userId % DEMO_ACCOUNTS.length;
    const account = DEMO_ACCOUNTS[idx];
    if (account) {
      const currentUser = this.getCurrentUser();
      if (currentUser) {
        const updatedUser: User = {
          ...currentUser,
          id: idx + 1,
          username: account.username,
          name: account.name,
          role: account.role,
          roles: [account.role],
          roleInfo: {
            id: idx + 1,
            code: account.role,
            name: RoleDisplayNames[account.role]
          }
        };
        localStorage.setItem(this.USER_KEY, JSON.stringify(updatedUser));
        this.currentUserSubject.next(updatedUser);
        this.message.success(`已切换角色为：${RoleDisplayNames[account.role]}`);
        this.router.navigate(['/dashboard']);
      }
    }
  }

  getRoleDisplayName(role: Role): string {
    return RoleDisplayNames[role] || role;
  }

  getAvailableRoles(): { role: Role; name: string; username: string }[] {
    return DEMO_ACCOUNTS.map(a => ({
      role: a.role,
      name: a.name,
      username: a.username
    }));
  }
}
