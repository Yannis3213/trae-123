import { Component } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { FormsModule } from '@angular/forms';
import { CommonModule } from '@angular/common';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="login-container">
      <div class="login-box">
        <h1>社区团购平台</h1>
        <h2>月底集中处理售后工单系统</h2>
        <form (ngSubmit)="onSubmit()">
          <div class="form-group">
            <label>用户名</label>
            <input type="text" [(ngModel)]="username" name="username" required />
          </div>
          <div class="form-group">
            <label>密码</label>
            <input type="password" [(ngModel)]="password" name="password" required />
          </div>
          <button type="submit" [disabled]="loading">
            {{ loading ? '登录中...' : '登 录' }}
          </button>
          <div class="error" *ngIf="error">{{ error }}</div>
        </form>
        <div class="demo-accounts">
          <h3>演示账号</h3>
          <ul>
            <li><strong>tuanzhang</strong> - 团长运营</li>
            <li><strong>lvyue</strong> - 履约专员</li>
            <li><strong>chengshi</strong> - 城市经理</li>
            <li><strong>dengji</strong> - 售后登记员</li>
            <li><strong>shenhe</strong> - 售后审核主管</li>
            <li><strong>fuhe</strong> - 平台复核负责人</li>
          </ul>
          <p class="tip">默认密码：123456</p>
        </div>
      </div>
    </div>
  `,
  styles: [
    `
    .login-container {
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
      margin: 0;
      padding: 0;
    }
    .login-box {
      background: white;
      padding: 40px;
      border-radius: 12px;
      box-shadow: 0 10px 40px rgba(0,0,0,0.2);
      width: 400px;
    }
    h1 { text-align: center; color: #333; margin: 0 0 8px; font-size: 22px; }
    h2 { text-align: center; color: #666; margin: 0 0 30px; font-size: 16px; font-weight: normal; }
    .form-group { margin-bottom: 20px; }
    label { display: block; margin-bottom: 8px; color: #555; font-size: 14px; }
    input {
      width: 100%;
      padding: 10px 12px;
      border: 1px solid #ddd;
      border-radius: 6px;
      font-size: 14px;
      box-sizing: border-box;
    }
    input:focus { outline: none; border-color: #667eea; }
    button {
      width: 100%;
      padding: 12px;
      background: #667eea;
      color: white;
      border: none;
      border-radius: 6px;
      font-size: 16px;
      cursor: pointer;
    }
    button:disabled { background: #ccc; cursor: not-allowed; }
    button:hover:not(:disabled) { background: #5568d3; }
    .error { color: #e74c3c; margin-top: 10px; font-size: 13px; text-align: center; }
    .demo-accounts { margin-top: 30px; padding-top: 20px; border-top: 1px solid #eee; }
    .demo-accounts h3 { font-size: 14px; color: #666; margin: 0 0 12px; }
    .demo-accounts ul { list-style: none; padding: 0; margin: 0; font-size: 13px; color: #888; }
    .demo-accounts li { padding: 4px 0; }
    .tip { margin-top: 10px; font-size: 12px; color: #999; text-align: center; }
    `,
  ],
})
export class LoginComponent {
  username = '';
  password = '';
  loading = false;
  error = '';

  constructor(private authService: AuthService, private router: Router) {}

  onSubmit(): void {
    if (!this.username || !this.password) return;
    this.loading = true;
    this.error = '';
    this.authService.login(this.username, this.password).subscribe({
      next: () => {
        this.loading = false;
        this.router.navigate(['/orders']);
      },
      error: (err) => {
        this.loading = false;
        this.error = err.error?.detail || '登录失败，请检查用户名和密码';
      },
    });
  }
}
