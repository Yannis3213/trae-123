import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, ActivatedRoute } from '@angular/router';
import { AuthService } from '../../core/auth.service';
import { LoginRequest } from '../../core/models';
import { environment } from '@environments/environment';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="login-container">
      <div class="login-box">
        <div class="login-header">
          <div class="logo">🚗</div>
          <h1 class="title">{{ title }}</h1>
          <p class="subtitle">登录系统开始工单管理</p>
        </div>
        <form class="login-form" (ngSubmit)="onSubmit()" #loginForm="ngForm">
          <div class="form-group">
            <label for="username">用户名</label>
            <input
              type="text"
              id="username"
              name="username"
              [(ngModel)]="credentials.username"
              required
              placeholder="请输入用户名"
            />
          </div>
          <div class="form-group">
            <label for="password">密码</label>
            <input
              type="password"
              id="password"
              name="password"
              [(ngModel)]="credentials.password"
              required
              placeholder="请输入密码"
            />
          </div>
          <div *ngIf="errorMessage" class="error-message">{{ errorMessage }}</div>
          <button type="submit" class="submit-btn" [disabled]="loading">
            {{ loading ? '登录中...' : '登录' }}
          </button>
        </form>
        <div class="demo-accounts">
          <h4>演示账号</h4>
          <div class="account-list">
            <div class="account-item"><span class="account-role">服务顾问</span> advisor / advisor123</div>
            <div class="account-item"><span class="account-role">维修技师</span> tech / tech123</div>
            <div class="account-item"><span class="account-role">维修技师</span> tech2 / tech2123</div>
            <div class="account-item"><span class="account-role">售后经理</span> manager / manager123</div>
          </div>
        </div>
      </div>
    </div>
  `,
  styles: [`
    .login-container { min-height: 100vh; display: flex; align-items: center; justify-content: center; background: linear-gradient(135deg, #1e3a8a 0%, #3b82f6 100%); padding: 20px; }
    .login-box { background: white; border-radius: 16px; padding: 40px; width: 100%; max-width: 440px; box-shadow: 0 20px 60px rgba(0,0,0,0.3); }
    .login-header { text-align: center; margin-bottom: 32px; }
    .logo { font-size: 56px; margin-bottom: 12px; }
    .title { font-size: 22px; color: #1e293b; margin: 0 0 8px 0; font-weight: 600; }
    .subtitle { color: #64748b; margin: 0; font-size: 14px; }
    .login-form { display: flex; flex-direction: column; gap: 20px; }
    .form-group { display: flex; flex-direction: column; gap: 8px; }
    label { font-size: 13px; color: #334155; font-weight: 500; }
    input { padding: 12px 16px; border: 1px solid #cbd5e1; border-radius: 8px; font-size: 14px; transition: all 0.2s; }
    input:focus { outline: none; border-color: #3b82f6; box-shadow: 0 0 0 3px rgba(59,130,246,0.1); }
    input::placeholder { color: #94a3b8; }
    .error-message { background: #fef2f2; color: #dc2626; padding: 10px 14px; border-radius: 8px; font-size: 13px; }
    .submit-btn { background: linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%); color: white; border: none; padding: 12px; border-radius: 8px; font-size: 15px; font-weight: 500; cursor: pointer; transition: all 0.2s; }
    .submit-btn:hover:not(:disabled) { transform: translateY(-1px); box-shadow: 0 4px 12px rgba(37,99,235,0.4); }
    .submit-btn:disabled { opacity: 0.6; cursor: not-allowed; }
    .demo-accounts { margin-top: 28px; padding-top: 24px; border-top: 1px solid #e2e8f0; }
    .demo-accounts h4 { font-size: 13px; color: #64748b; margin: 0 0 12px 0; font-weight: 500; }
    .account-list { display: flex; flex-direction: column; gap: 8px; }
    .account-item { font-size: 13px; color: #475569; padding: 8px 12px; background: #f8fafc; border-radius: 6px; font-family: 'SF Mono', Monaco, monospace; }
    .account-role { color: #3b82f6; font-weight: 600; margin-right: 8px; }
  `]
})
export class LoginComponent {
  title = environment.title;
  credentials: LoginRequest = { username: '', password: '' };
  loading = false;
  errorMessage = '';

  constructor(
    private authService: AuthService,
    private router: Router,
    private route: ActivatedRoute
  ) {}

  onSubmit() {
    if (!this.credentials.username || !this.credentials.password) {
      this.errorMessage = '请输入用户名和密码';
      return;
    }

    this.loading = true;
    this.errorMessage = '';

    this.authService.login(this.credentials).subscribe({
      next: () => {
        const returnUrl = this.route.snapshot.queryParams['returnUrl'] || '/dashboard';
        this.router.navigate([returnUrl]);
      },
      error: (err) => {
        this.errorMessage = err.message || '登录失败，请检查用户名和密码';
        this.loading = false;
      }
    });
  }
}
