import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, ActivatedRoute } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { LoginRequest } from '../../models';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="login-container">
      <div class="login-card">
        <h2>养老护理院</h2>
        <p class="subtitle">月底集中处理探视申请系统</p>
        
        <div *ngIf="errorMessage" class="error-message">
          {{ errorMessage }}
        </div>

        <form (ngSubmit)="onSubmit()" #loginForm="ngForm">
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

          <button type="submit" class="btn btn-primary" [disabled]="loading">
            {{ loading ? '登录中...' : '登录' }}
          </button>
        </form>

        <div style="margin-top: 24px; padding-top: 16px; border-top: 1px solid #f0f0f0;">
          <p style="font-size: 12px; color: #888; margin-bottom: 8px;">演示账号：</p>
          <ul style="font-size: 12px; color: #666; padding-left: 16px;">
            <li>探视登记员：registrar1 / 123456</li>
            <li>探视审核主管：auditor1 / 123456</li>
            <li>养老护理院复核负责人：reviewer1 / 123456</li>
          </ul>
        </div>
      </div>
    </div>
  `
})
export class LoginComponent {
  credentials: LoginRequest = { username: '', password: '' };
  loading = false;
  errorMessage = '';

  constructor(
    private authService: AuthService,
    private router: Router,
    private route: ActivatedRoute
  ) {}

  onSubmit(): void {
    this.loading = true;
    this.errorMessage = '';

    this.authService.login(this.credentials).subscribe({
      next: () => {
        const returnUrl = this.route.snapshot.queryParams['returnUrl'] || '/';
        this.router.navigate([returnUrl]);
      },
      error: (err) => {
        this.errorMessage = err.error?.message || '用户名或密码错误';
        this.loading = false;
      }
    });
  }
}
