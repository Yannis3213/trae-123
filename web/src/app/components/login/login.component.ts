import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../../services/auth.service';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="login-container">
      <div class="login-card">
        <div class="login-header">
          <h1>水务营业厅</h1>
          <p>月底集中处理抄表记录系统</p>
        </div>
        <div class="login-form">
          <div class="form-group">
            <label>用户名</label>
            <input type="text" [(ngModel)]="username" placeholder="请输入用户名" (keyup.enter)="onLogin()">
          </div>
          <div class="form-group">
            <label>密码</label>
            <input type="password" [(ngModel)]="password" placeholder="请输入密码" (keyup.enter)="onLogin()">
          </div>
          <div class="error-msg" *ngIf="errorMsg">{{errorMsg}}</div>
          <button class="btn btn-primary login-btn" (click)="onLogin()" [disabled]="loading">
            {{loading ? '登录中...' : '登 录'}}
          </button>
          <div class="demo-accounts">
            <p class="demo-title">演示账号（密码均为 123456）</p>
            <div class="demo-row" (click)="fillAccount('chen_window')">
              <span class="badge badge-pending">窗口人员</span> chen_window — 陈慧敏
            </div>
            <div class="demo-row" (click)="fillAccount('li_supervisor')">
              <span class="badge badge-passed">抄表主管</span> li_supervisor — 李建国
            </div>
            <div class="demo-row" (click)="fillAccount('wang_manager')">
              <span class="badge badge-returned">营业经理</span> wang_manager — 王德明
            </div>
          </div>
        </div>
      </div>
    </div>
  `,
  styles: [`
    .login-container { min-height: 100vh; display: flex; align-items: center; justify-content: center; background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); }
    .login-card { background: #fff; border-radius: 12px; padding: 40px; width: 400px; box-shadow: 0 20px 60px rgba(0,0,0,.15); }
    .login-header { text-align: center; margin-bottom: 32px; }
    .login-header h1 { font-size: 24px; color: #333; margin-bottom: 8px; }
    .login-header p { color: #888; font-size: 14px; }
    .login-btn { width: 100%; padding: 10px; font-size: 16px; margin-top: 8px; }
    .demo-accounts { margin-top: 24px; padding-top: 16px; border-top: 1px solid #f0f0f0; }
    .demo-title { font-size: 13px; color: #888; margin-bottom: 8px; }
    .demo-row { padding: 6px 0; font-size: 13px; color: #555; cursor: pointer; display: flex; align-items: center; gap: 8px; }
    .demo-row:hover { color: #1890ff; }
  `]
})
export class LoginComponent {
  username = '';
  password = '';
  loading = false;
  errorMsg = '';

  constructor(private auth: AuthService, private router: Router) {}

  fillAccount(username: string) {
    this.username = username;
    this.password = '123456';
  }

  async onLogin() {
    if (!this.username || !this.password) { this.errorMsg = '请输入用户名和密码'; return; }
    this.loading = true;
    this.errorMsg = '';
    try {
      await this.auth.login({ username: this.username, password: this.password });
      this.router.navigate(['/registration']);
    } catch (e: any) {
      this.errorMsg = e || '登录失败';
    } finally {
      this.loading = false;
    }
  }
}
