import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, ActivatedRoute } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { UserRole, demoAccounts, roleNames } from '../../models/user.model';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="login-page">
      <div class="login-container">
        <div class="login-left">
          <div class="brand">
            <span class="brand-icon">🐄</span>
            <h1 class="brand-title">畜牧养殖场管理系统</h1>
            <p class="brand-subtitle">月底集中处理饲料领用单系统</p>
          </div>
          <div class="features">
            <div class="feature-item">
              <span class="feature-icon">📋</span>
              <span class="feature-text">领用单统一管理</span>
            </div>
            <div class="feature-item">
              <span class="feature-icon">✅</span>
              <span class="feature-text">多角色审批流程</span>
            </div>
            <div class="feature-item">
              <span class="feature-icon">📊</span>
              <span class="feature-text">证据链完整追溯</span>
            </div>
          </div>
        </div>
        <div class="login-right">
          <div class="login-form-container">
            <h2 class="login-title">账号登录</h2>
            <p class="login-desc">请输入您的账号密码登录系统</p>
            
            <form class="login-form" (ngSubmit)="onLogin()">
              <div class="form-group">
                <label class="form-label">用户名</label>
                <input
                  type="text"
                  class="form-input"
                  [(ngModel)]="username"
                  name="username"
                  placeholder="请输入用户名"
                  required
                />
              </div>
              <div class="form-group">
                <label class="form-label">密码</label>
                <input
                  type="password"
                  class="form-input"
                  [(ngModel)]="password"
                  name="password"
                  placeholder="请输入密码"
                  required
                />
              </div>
              <div class="form-error" *ngIf="errorMsg">
                {{ errorMsg }}
              </div>
              <button type="submit" class="btn-login" [disabled]="loading">
                {{ loading ? '登录中...' : '登 录' }}
              </button>
            </form>

            <div class="demo-section">
              <div class="demo-title">演示账号快速登录</div>
              <div class="demo-users">
                <button
                  *ngFor="let account of demoAccounts"
                  class="demo-user-btn"
                  [class.active]="selectedRole === account.role"
                  (click)="quickLogin(account.role)"
                >
                  <span class="demo-avatar">{{ account.name.charAt(0) }}</span>
                  <span class="demo-name">{{ account.name }}</span>
                  <span class="demo-role">{{ roleNames[account.role] }}</span>
                </button>
              </div>
              <p class="demo-tip">默认密码：123456</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  `,
  styles: [`
    .login-page {
      min-height: 100vh;
      background: linear-gradient(135deg, #1890ff 0%, #096dd9 100%);
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 20px;
    }
    .login-container {
      width: 100%;
      max-width: 960px;
      background: #fff;
      border-radius: 12px;
      overflow: hidden;
      display: flex;
      box-shadow: 0 20px 60px rgba(0, 0, 0, 0.3);
    }
    .login-left {
      width: 45%;
      background: linear-gradient(135deg, #001529 0%, #002140 100%);
      padding: 48px 40px;
      color: #fff;
      display: flex;
      flex-direction: column;
    }
    .brand {
      margin-bottom: 48px;
    }
    .brand-icon {
      font-size: 48px;
      display: block;
      margin-bottom: 16px;
    }
    .brand-title {
      font-size: 24px;
      font-weight: 600;
      margin: 0 0 8px 0;
    }
    .brand-subtitle {
      font-size: 14px;
      color: rgba(255, 255, 255, 0.65);
      margin: 0;
    }
    .features {
      flex: 1;
    }
    .feature-item {
      display: flex;
      align-items: center;
      gap: 12px;
      margin-bottom: 20px;
    }
    .feature-icon {
      font-size: 20px;
      width: 36px;
      height: 36px;
      background: rgba(255, 255, 255, 0.1);
      border-radius: 8px;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .feature-text {
      font-size: 14px;
      color: rgba(255, 255, 255, 0.85);
    }
    .login-right {
      width: 55%;
      padding: 48px;
      display: flex;
      align-items: center;
    }
    .login-form-container {
      width: 100%;
    }
    .login-title {
      font-size: 24px;
      font-weight: 600;
      color: #262626;
      margin: 0 0 8px 0;
    }
    .login-desc {
      font-size: 14px;
      color: #8c8c8c;
      margin: 0 0 32px 0;
    }
    .login-form {
      margin-bottom: 32px;
    }
    .form-group {
      margin-bottom: 20px;
    }
    .form-label {
      display: block;
      font-size: 14px;
      color: #262626;
      margin-bottom: 8px;
      font-weight: 500;
    }
    .form-input {
      width: 100%;
      padding: 10px 12px;
      border: 1px solid #d9d9d9;
      border-radius: 6px;
      font-size: 14px;
      transition: all 0.3s;
      box-sizing: border-box;
    }
    .form-input:focus {
      outline: none;
      border-color: #1890ff;
      box-shadow: 0 0 0 2px rgba(24, 144, 255, 0.2);
    }
    .form-error {
      color: #ff4d4f;
      font-size: 13px;
      margin-bottom: 16px;
      padding: 8px 12px;
      background: #fff1f0;
      border-radius: 4px;
      border: 1px solid #ffa39e;
    }
    .btn-login {
      width: 100%;
      padding: 12px;
      background: #1890ff;
      border: none;
      border-radius: 6px;
      color: #fff;
      font-size: 16px;
      font-weight: 500;
      cursor: pointer;
      transition: background 0.3s;
    }
    .btn-login:hover:not([disabled]) {
      background: #40a9ff;
    }
    .btn-login[disabled] {
      background: #d9d9d9;
      cursor: not-allowed;
    }
    .demo-section {
      border-top: 1px solid #f0f0f0;
      padding-top: 24px;
    }
    .demo-title {
      font-size: 13px;
      color: #8c8c8c;
      margin-bottom: 16px;
      text-align: center;
    }
    .demo-users {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 12px;
    }
    .demo-user-btn {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 12px;
      border: 1px solid #d9d9d9;
      background: #fff;
      border-radius: 8px;
      cursor: pointer;
      transition: all 0.3s;
      text-align: left;
    }
    .demo-user-btn:hover {
      border-color: #1890ff;
      background: #e6f7ff;
    }
    .demo-user-btn.active {
      border-color: #1890ff;
      background: #e6f7ff;
    }
    .demo-avatar {
      width: 32px;
      height: 32px;
      border-radius: 50%;
      background: linear-gradient(135deg, #1890ff, #096dd9);
      color: #fff;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 12px;
      font-weight: 600;
      flex-shrink: 0;
    }
    .demo-name {
      font-size: 13px;
      font-weight: 500;
      color: #262626;
      flex: 1;
    }
    .demo-role {
      font-size: 11px;
      padding: 2px 6px;
      background: #f0f0f0;
      color: #595959;
      border-radius: 4px;
    }
    .demo-tip {
      text-align: center;
      font-size: 12px;
      color: #bfbfbf;
      margin: 16px 0 0 0;
    }
    @media (max-width: 768px) {
      .login-container {
        flex-direction: column;
      }
      .login-left,
      .login-right {
        width: 100%;
      }
      .login-left {
        padding: 32px 24px;
      }
      .login-right {
        padding: 32px 24px;
      }
      .demo-users {
        grid-template-columns: 1fr;
      }
    }
  `]
})
export class LoginComponent implements OnInit {
  username = '';
  password = '';
  loading = false;
  errorMsg = '';
  selectedRole: UserRole | null = null;
  demoAccounts = demoAccounts;
  roleNames = roleNames;

  constructor(
    private authService: AuthService,
    private router: Router,
    private route: ActivatedRoute
  ) {}

  ngOnInit(): void {
    if (this.authService.isAuthenticated()) {
      this.router.navigate(['/requisitions']);
    }
  }

  onLogin(): void {
    if (!this.username || !this.password) {
      this.errorMsg = '请输入用户名和密码';
      return;
    }

    this.loading = true;
    this.errorMsg = '';

    this.authService.login({ username: this.username, password: this.password })
      .subscribe({
        next: () => {
          this.loading = false;
          const returnUrl = this.route.snapshot.queryParams['returnUrl'] || '/requisitions';
          this.router.navigate([returnUrl]);
        },
        error: (err: any) => {
          this.loading = false;
          this.errorMsg = err?.error?.message || err?.message || '登录失败，请检查用户名和密码';
        }
      });
  }

  quickLogin(role: UserRole): void {
    this.selectedRole = role;
    this.loading = true;
    this.errorMsg = '';

    this.authService.loginByRole(role).subscribe({
      next: () => {
        this.loading = false;
        this.router.navigate(['/requisitions']);
      },
      error: (err: any) => {
        this.loading = false;
        this.errorMsg = err?.error?.message || err?.message || '登录失败';
      }
    });
  }
}
