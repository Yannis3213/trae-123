import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, ActivatedRoute } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { Role, RoleDisplay } from '../../models/types';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="login-page">
      <div class="login-card">
        <h1 class="login-title">派出所 · 批量导入后校验走访记录系统</h1>
        <p class="login-subtitle">请选择角色并登录</p>

        <div class="demo-accounts">
          <div
            *ngFor="let acc of demoAccounts"
            class="demo-acc"
            [class.active]="selectedAcc === acc.username"
            (click)="selectAccount(acc.username)"
          >
            <div class="acc-role">{{ RoleDisplay[acc.role] }}</div>
            <div class="acc-name">{{ acc.display_name }}</div>
            <div class="acc-user">{{ acc.username }}</div>
          </div>
        </div>

        <form class="login-form" (ngSubmit)="onSubmit()" #f="ngForm">
          <div class="form-group">
            <label>用户名</label>
            <input type="text" name="username" [(ngModel)]="username" required />
          </div>
          <div class="form-group">
            <label>密码</label>
            <input type="password" name="password" [(ngModel)]="password" required />
          </div>
          <button type="submit" class="submit-btn" [disabled]="loading">
            {{ loading ? '登录中...' : '登 录' }}
          </button>
          <div *ngIf="errorMsg" class="error-msg">{{ errorMsg }}</div>
        </form>

        <p class="tip">演示账号密码均为：123456</p>
      </div>
    </div>
  `,
  styles: [`
    .login-page {
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      background: linear-gradient(135deg, #1e3a8a 0%, #3b82f6 50%, #1e40af 100%);
    }
    .login-card {
      background: #fff;
      border-radius: 12px;
      padding: 40px;
      width: 520px;
      box-shadow: 0 20px 60px rgba(0,0,0,0.3);
    }
    .login-title {
      margin: 0 0 6px;
      font-size: 20px;
      color: #111827;
      text-align: center;
    }
    .login-subtitle {
      margin: 0 0 24px;
      text-align: center;
      color: #6b7280;
      font-size: 14px;
    }
    .demo-accounts {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 10px;
      margin-bottom: 24px;
    }
    .demo-acc {
      border: 2px solid #e5e7eb;
      border-radius: 8px;
      padding: 12px 8px;
      text-align: center;
      cursor: pointer;
      transition: all 0.2s;
    }
    .demo-acc:hover { border-color: #3b82f6; }
    .demo-acc.active {
      border-color: #1e40af;
      background: #eff6ff;
    }
    .acc-role { font-size: 13px; color: #1e40af; font-weight: 600; margin-bottom: 4px; }
    .acc-name { font-size: 14px; color: #111827; margin-bottom: 2px; }
    .acc-user { font-size: 12px; color: #6b7280; }
    .login-form .form-group {
      margin-bottom: 16px;
    }
    .login-form label {
      display: block;
      margin-bottom: 6px;
      font-size: 13px;
      color: #374151;
      font-weight: 500;
    }
    .login-form input {
      width: 100%;
      padding: 10px 12px;
      border: 1px solid #d1d5db;
      border-radius: 6px;
      font-size: 14px;
      outline: none;
    }
    .login-form input:focus { border-color: #3b82f6; }
    .submit-btn {
      width: 100%;
      padding: 12px;
      background: #1e40af;
      color: #fff;
      border: none;
      border-radius: 6px;
      font-size: 15px;
      font-weight: 600;
      margin-top: 8px;
    }
    .submit-btn:hover { background: #1e3a8a; }
    .submit-btn:disabled { background: #93c5fd; cursor: not-allowed; }
    .error-msg {
      color: #ef4444;
      font-size: 13px;
      text-align: center;
      margin-top: 12px;
    }
    .tip {
      text-align: center;
      color: #9ca3af;
      font-size: 12px;
      margin-top: 20px;
    }
  `],
})
export class LoginComponent {
  readonly RoleDisplay = RoleDisplay;

  demoAccounts = [
    { username: 'dispatcher001', display_name: '接警员小王', role: 'dispatcher' as Role, password: '123456' },
    { username: 'officer001', display_name: '民警老李', role: 'police_officer' as Role, password: '123456' },
    { username: 'chief001', display_name: '张所长', role: 'station_chief' as Role, password: '123456' },
  ];

  username = '';
  password = '';
  selectedAcc = '';
  loading = false;
  errorMsg = '';

  constructor(private auth: AuthService, private router: Router, private route: ActivatedRoute) {}

  selectAccount(username: string) {
    const acc = this.demoAccounts.find((a) => a.username === username);
    if (acc) {
      this.username = acc.username;
      this.password = acc.password;
      this.selectedAcc = username;
    }
  }

  onSubmit() {
    if (!this.username || !this.password) return;
    this.loading = true;
    this.errorMsg = '';
    this.auth.login({ username: this.username, password: this.password }).subscribe({
      next: () => {
        const returnUrl = this.route.snapshot.queryParams['returnUrl'] || '/';
        this.router.navigate([returnUrl]);
      },
      error: () => {
        this.errorMsg = '用户名或密码错误';
        this.loading = false;
      },
    });
  }
}
