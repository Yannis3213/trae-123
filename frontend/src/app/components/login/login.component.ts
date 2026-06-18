import { Component } from '@angular/core';
import { Router, ActivatedRoute } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { HttpErrorResponse } from '@angular/common/http';

@Component({
  selector: 'app-login',
  template: `
    <div style="min-height: 100vh; display: flex; align-items: center; justify-content: center; background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);">
      <div class="card" style="width: 400px;">
        <h2 style="text-align: center; margin-bottom: 24px; color: #1f2937;">中央厨房配送出库单校验系统</h2>
        <p style="text-align: center; color: #6b7280; margin-bottom: 24px;">生产经理复核视角</p>
        
        <div *ngIf="error" class="alert alert-error">{{ error }}</div>
        
        <form (ngSubmit)="onSubmit()">
          <div class="form-group">
            <label class="form-label">用户名</label>
            <input type="text" [(ngModel)]="username" name="username" required style="width: 100%;" placeholder="请输入用户名">
          </div>
          <div class="form-group">
            <label class="form-label">密码</label>
            <input type="password" [(ngModel)]="password" name="password" required style="width: 100%;" placeholder="请输入密码">
          </div>
          <button type="submit" class="btn-primary" style="width: 100%; padding: 12px;" [disabled]="loading">
            {{ loading ? '登录中...' : '登录' }}
          </button>
        </form>

        <div style="margin-top: 24px; padding-top: 16px; border-top: 1px solid #e5e7eb;">
          <p style="font-size: 12px; color: #6b7280; margin-bottom: 8px;">演示账号（密码均为 123456）：</p>
          <ul style="font-size: 12px; color: #374151; padding-left: 16px;">
            <li><strong>prodmanager</strong> - 张伟（生产经理）</li>
            <li><strong>qualitysup</strong> - 李娜（品控主管）</li>
            <li><strong>scheduler</strong> - 王强（排产文员）</li>
          </ul>
        </div>
      </div>
    </div>
  `
})
export class LoginComponent {
  username = '';
  password = '';
  loading = false;
  error = '';

  constructor(
    private authService: AuthService,
    private router: Router,
    private route: ActivatedRoute
  ) {}

  onSubmit(): void {
    this.loading = true;
    this.error = '';
    this.authService.login({ username: this.username, password: this.password }).subscribe({
      next: () => {
        const returnUrl = this.route.snapshot.queryParams['returnUrl'] || '/';
        this.router.navigate([returnUrl]);
      },
      error: (err: HttpErrorResponse) => {
        this.error = err.error?.error || '登录失败，请检查用户名和密码';
        this.loading = false;
      }
    });
  }
}
