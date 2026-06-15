import { Component } from '@angular/core';
import { Router, ActivatedRoute } from '@angular/router';
import { AuthService } from '../services/auth.service';

@Component({
  selector: 'app-login',
  template: `
    <div class="login-container">
      <div class="login-box">
        <div class="login-header">
          <h1>体育场馆-批量导入后校验器材借用单系统</h1>
          <p class="subtitle">Sports Stadium Equipment Borrowing System</p>
        </div>
        
        <form class="login-form" (ngSubmit)="onSubmit()">
          <div class="form-group">
            <label>用户名</label>
            <input type="text" [(ngModel)]="username" name="username" placeholder="请输入用户名" required>
          </div>
          
          <div class="form-group">
            <label>密码</label>
            <input type="password" [(ngModel)]="password" name="password" placeholder="请输入密码" required>
          </div>
          
          <div *ngIf="errorMessage" class="error-message">{{ errorMessage }}</div>
          
          <button type="submit" class="login-btn" [disabled]="loading">
            {{ loading ? '登录中...' : '登 录' }}
          </button>
        </form>
        
        <div class="demo-accounts">
          <h3>演示账号</h3>
          <div class="account-list">
            <div class="account-item" (click)="quickLogin('qiantai01', '123456')">
              <span class="role">场馆前台</span>
              <span class="account">qiantai01 / 123456</span>
            </div>
            <div class="account-item" (click)="quickLogin('zhuguan01', '123456')">
              <span class="role">运营主管</span>
              <span class="account">zhuguan01 / 123456</span>
            </div>
            <div class="account-item" (click)="quickLogin('jingli01', '123456')">
              <span class="role">场馆经理</span>
              <span class="account">jingli01 / 123456</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  `,
  styles: [`
    .login-container {
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      background: linear-gradient(135deg, #1890ff 0%, #096dd9 100%);
      padding: 20px;
    }
    .login-box {
      width: 100%;
      max-width: 420px;
      background: #fff;
      border-radius: 12px;
      padding: 40px;
      box-shadow: 0 10px 40px rgba(0,0,0,0.15);
    }
    .login-header {
      text-align: center;
      margin-bottom: 32px;
    }
    .login-header h1 {
      font-size: 20px;
      color: #1a1a1a;
      margin: 0 0 8px 0;
      font-weight: 600;
    }
    .subtitle {
      color: #999;
      font-size: 12px;
      margin: 0;
    }
    .login-form {
      display: flex;
      flex-direction: column;
      gap: 20px;
    }
    .form-group {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .form-group label {
      font-size: 14px;
      color: #333;
      font-weight: 500;
    }
    .form-group input {
      padding: 12px 16px;
      border: 1px solid #d9d9d9;
      border-radius: 6px;
      font-size: 14px;
      transition: all 0.3s;
    }
    .form-group input:focus {
      outline: none;
      border-color: #1890ff;
      box-shadow: 0 0 0 2px rgba(24,144,255,0.2);
    }
    .error-message {
      color: #ff4d4f;
      font-size: 13px;
      padding: 8px 12px;
      background: #fff1f0;
      border-radius: 4px;
      border: 1px solid #ffa39e;
    }
    .login-btn {
      padding: 12px;
      background: #1890ff;
      color: #fff;
      border: none;
      border-radius: 6px;
      font-size: 16px;
      cursor: pointer;
      transition: background 0.3s;
    }
    .login-btn:hover:not(:disabled) {
      background: #40a9ff;
    }
    .login-btn:disabled {
      background: #bfbfbf;
      cursor: not-allowed;
    }
    .demo-accounts {
      margin-top: 32px;
      padding-top: 24px;
      border-top: 1px solid #f0f0f0;
    }
    .demo-accounts h3 {
      font-size: 14px;
      color: #666;
      margin: 0 0 16px 0;
      text-align: center;
      font-weight: 500;
    }
    .account-list {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .account-item {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 10px 14px;
      background: #f6ffed;
      border: 1px solid #b7eb8f;
      border-radius: 6px;
      cursor: pointer;
      transition: all 0.2s;
    }
    .account-item:hover {
      background: #d9f7be;
      transform: translateY(-1px);
    }
    .account-item .role {
      font-size: 13px;
      color: #389e0d;
      font-weight: 500;
    }
    .account-item .account {
      font-size: 12px;
      color: #52c41a;
    }
  `]
})
export class LoginComponent {
  username = '';
  password = '';
  loading = false;
  errorMessage = '';

  constructor(
    private authService: AuthService,
    private router: Router,
    private route: ActivatedRoute
  ) {}

  onSubmit() {
    if (!this.username || !this.password) {
      this.errorMessage = '请输入用户名和密码';
      return;
    }
    this.doLogin(this.username, this.password);
  }

  quickLogin(username: string, password: string) {
    this.username = username;
    this.password = password;
    this.doLogin(username, password);
  }

  private doLogin(username: string, password: string) {
    this.loading = true;
    this.errorMessage = '';

    this.authService.login(username, password).subscribe({
      next: (res) => {
        this.loading = false;
        if (res.code === 200) {
          const returnUrl = this.route.snapshot.queryParams['returnUrl'] || '/';
          this.router.navigate([returnUrl]);
        } else {
          this.errorMessage = res.message;
        }
      },
      error: (err) => {
        this.loading = false;
        this.errorMessage = err.error?.message || '登录失败，请重试';
      }
    });
  }
}
