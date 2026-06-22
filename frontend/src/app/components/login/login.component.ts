import { Component, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { AuthService } from '../../services/auth.service';

@Component({
  selector: 'app-login',
  template: `
    <div class="login-wrap">
      <div class="login-card">
        <div class="login-brand">
          <div class="brand-logo">🚚</div>
          <h1 class="brand-title">货运物流公司</h1>
          <p class="brand-sub">历史记录追溯 · 运输订单系统</p>
        </div>
        <form class="login-form" [formGroup]="form" (ngSubmit)="onSubmit()">
          <div class="form-group">
            <label>账号</label>
            <input formControlName="username" placeholder="请输入账号" autocomplete="username"/>
          </div>
          <div class="form-group">
            <label>密码</label>
            <input type="password" formControlName="password" placeholder="请输入密码" autocomplete="current-password"/>
          </div>
          <div *ngIf="errorMsg" class="alert alert-error">{{ errorMsg }}</div>
          <button type="submit" class="btn btn-primary btn-lg w-100" [disabled]="loading">
            {{ loading ? '登录中...' : '登 录' }}
          </button>
        </form>
        <div class="demo-tips">
          <div class="demo-title">演示账号（点击快捷登录）</div>
          <div class="demo-list">
            <button type="button" class="demo-chip" (click)="fill('kefu01','kefu123')">
              <span class="demo-role">客服专员</span> kefu01 / kefu123
            </button>
            <button type="button" class="demo-chip" (click)="fill('diaodu01','diaodu123')">
              <span class="demo-role">调度主管</span> diaodu01 / diaodu123
            </button>
            <button type="button" class="demo-chip" (click)="fill('yunying01','yunying123')">
              <span class="demo-role">运营经理</span> yunying01 / yunying123
            </button>
          </div>
        </div>
      </div>
    </div>
  `,
  styles: [`
    .login-wrap {
      min-height: 100vh;
      display: flex; align-items: center; justify-content: center;
      background: linear-gradient(135deg, #1e3a8a 0%, #2563eb 50%, #0ea5e9 100%);
      padding: 20px;
    }
    .login-card {
      background: #fff;
      border-radius: 16px;
      box-shadow: 0 30px 60px -15px rgba(0,0,0,0.3);
      width: 100%;
      max-width: 440px;
      padding: 36px 32px 24px;
    }
    .login-brand { text-align: center; margin-bottom: 28px; }
    .brand-logo {
      font-size: 48px; line-height: 1;
      margin-bottom: 8px;
    }
    .brand-title {
      font-size: 22px; font-weight: 700; color: #1f2937;
      margin-bottom: 4px;
    }
    .brand-sub { color: #6b7280; font-size: 14px; }
    .login-form { margin-bottom: 20px; }
    .form-group { margin-bottom: 16px; }
    .w-100 { width: 100%; }
    .demo-tips {
      background: #f9fafb;
      border-radius: 8px;
      padding: 14px 16px;
      border: 1px solid #e5e7eb;
    }
    .demo-title {
      font-size: 12px;
      color: #6b7280;
      margin-bottom: 10px;
      font-weight: 500;
    }
    .demo-list { display: flex; flex-direction: column; gap: 8px; }
    .demo-chip {
      display: flex; align-items: center; gap: 8px;
      padding: 8px 12px;
      border: 1px solid #e5e7eb;
      border-radius: 6px;
      background: #fff;
      font-size: 13px;
      color: #374151;
      transition: all 0.2s;
      text-align: left;
    }
    .demo-chip:hover {
      border-color: #2563eb;
      background: #eff6ff;
      color: #2563eb;
    }
    .demo-role {
      background: #eff6ff;
      color: #1d4ed8;
      padding: 2px 8px;
      border-radius: 4px;
      font-size: 12px;
      font-weight: 500;
    }
  `]
})
export class LoginComponent implements OnInit {
  form: FormGroup;
  loading = false;
  errorMsg = '';

  constructor(
    private fb: FormBuilder,
    private auth: AuthService,
    private router: Router,
  ) {
    this.form = this.fb.group({
      username: ['', Validators.required],
      password: ['', Validators.required],
    });
  }

  ngOnInit() {
    if (this.auth.isAuthenticated()) {
      this.router.navigate(['/orders']);
    }
  }

  fill(u: string, p: string) {
    this.form.patchValue({ username: u, password: p });
  }

  onSubmit() {
    if (this.form.invalid || this.loading) return;
    this.loading = true;
    this.errorMsg = '';
    const { username, password } = this.form.value;
    this.auth.login(username, password).subscribe({
      next: () => this.router.navigate(['/orders']),
      error: (e) => {
        this.errorMsg = e.error?.error || '登录失败，请检查账号密码';
        this.loading = false;
      }
    });
  }
}
