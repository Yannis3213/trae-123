import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import { ApiService } from '../../api.service';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  template: `
    <div class="login-wrap">
      <div class="login-box">
        <div class="login-title">企业人事共享中心</div>
        <div class="login-subtitle">批量导入后校验离职办理单系统</div>
        <div class="form-row">
          <label>用户名</label>
          <input type="text" [(ngModel)]="username" placeholder="请输入用户名" />
        </div>
        <div class="form-row">
          <label>密码</label>
          <input type="password" [(ngModel)]="password" placeholder="请输入密码" (keydown.enter)="doLogin()" />
        </div>
        <div *ngIf="error" class="alert alert-danger" style="margin-bottom: 14px;">{{ error }}</div>
        <button class="primary" style="width: 100%; padding: 10px;" (click)="doLogin()" [disabled]="loading">
          {{ loading ? '登录中...' : '登 录' }}
        </button>

        <div class="demo-accounts">
          <div class="demo-title">演示账号（点击快速填充）：</div>
          <div class="demo-buttons">
            <div class="demo-btn" (click)="fillDemo('hr_spec01', '123456')">
              <div class="demo-btn-role">人事专员</div>
              <div class="demo-btn-user">hr_spec01 / 123456</div>
            </div>
            <div class="demo-btn" (click)="fillDemo('salary_sup01', '123456')">
              <div class="demo-btn-role">薪酬主管</div>
              <div class="demo-btn-user">salary_sup01 / 123456</div>
            </div>
            <div class="demo-btn" (click)="fillDemo('hrbp_lead01', '123456')">
              <div class="demo-btn-role">HRBP负责人</div>
              <div class="demo-btn-user">hrbp_lead01 / 123456</div>
            </div>
            <div class="demo-btn" (click)="fillDemo('hr_submitter', '123456')">
              <div class="demo-btn-role">人事提交岗</div>
              <div class="demo-btn-user">hr_submitter / 123456</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  `,
})
export class LoginComponent {
  username = '';
  password = '';
  loading = false;
  error = '';

  constructor(private api: ApiService, private router: Router) {}

  fillDemo(u: string, p: string) {
    this.username = u;
    this.password = p;
    this.error = '';
  }

  doLogin() {
    if (!this.username || !this.password) {
      this.error = '请输入用户名和密码';
      return;
    }
    this.loading = true;
    this.error = '';
    this.api.login(this.username, this.password).subscribe({
      next: () => {
        this.loading = false;
        this.router.navigate(['/forms']);
      },
      error: (err) => {
        this.loading = false;
        this.error = err.error?.error || '登录失败，请检查用户名和密码';
      },
    });
  }
}
