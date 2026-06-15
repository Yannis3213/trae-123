import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, ActivatedRoute } from '@angular/router';
import { ApiService } from '../../services/api.service';
import { AuthState } from '../../services/auth.state';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="login-wrap">
      <div class="login-box">
        <div class="login-brand">
          <div class="brand-icon">📋</div>
          <h1>行政后勤中心</h1>
          <p class="brand-sub">用品申领单处理工作台</p>
        </div>
        <div class="login-tabs">
          <div class="tab" [class.active]="mode==='pwd'" (click)="mode='pwd'">账号密码登录</div>
          <div class="tab" [class.active]="mode==='role'" (click)="mode='role'">演示角色快捷进入</div>
        </div>
        <form *ngIf="mode==='pwd'" (ngSubmit)="doLogin()" class="login-form">
          <div class="field">
            <label>用户名</label>
            <input type="text" [(ngModel)]="form.username" name="u" placeholder="admin_manager / logistics_supervisor" required>
          </div>
          <div class="field">
            <label>密码</label>
            <input type="password" [(ngModel)]="form.password" name="p" placeholder="默认密码 123456" required>
          </div>
          <button type="submit" class="btn btn-primary btn-lg full" [disabled]="loading">
            {{ loading ? '登录中...' : '登 录' }}
          </button>
        </form>
        <div *ngIf="mode==='role'" class="role-pick">
          <p class="hint">选择演示角色，一键切换身份体验不同视角</p>
          <div class="role-grid">
            <div class="role-card" *ngFor="let r of roles" (click)="loginRole(r.label)">
              <div class="role-emoji">{{ r.emoji }}</div>
              <div class="role-label">{{ r.label }}</div>
              <div class="role-desc">{{ r.desc }}</div>
            </div>
          </div>
        </div>
        <div class="demo-list">
          <h4>演示账号清单</h4>
          <ul>
            <li><b>admin_manager</b> / 123456 &nbsp; 行政经理 · 审核申领</li>
            <li><b>logistics_supervisor</b> / 123456 &nbsp; 后勤主管 · 库存扣减</li>
            <li><b>admin_clerk</b> / 123456 &nbsp; 行政专员 · 发起申领</li>
            <li><b>zhangsan</b> / 123456 &nbsp; 申请人 · 员工</li>
          </ul>
        </div>
        <div *ngIf="error" class="alert alert-danger" style="margin-top: 14px;">{{ error }}</div>
      </div>
      <div class="port-info">
        前端端口 3009 · 后端端口 8009 · CORS 白名单：http://localhost:3009
      </div>
    </div>
  `,
  styles: [`
    .login-wrap { min-height: 100vh; display: flex; flex-direction: column; align-items: center; justify-content: center;
      background: linear-gradient(135deg, #e6f0ff 0%, #f9f0ff 50%, #fff0f6 100%); padding: 20px; }
    .login-box { width: 100%; max-width: 460px; background: #fff; border-radius: 14px;
      box-shadow: 0 10px 40px rgba(22,119,255,0.15); padding: 32px 36px; }
    .login-brand { text-align: center; margin-bottom: 24px; }
    .brand-icon { font-size: 50px; margin-bottom: 6px; }
    .login-brand h1 { margin: 0; color: #1677ff; font-size: 24px; }
    .brand-sub { margin: 4px 0 0; color: #8c8c8c; font-size: 14px; }
    .login-tabs { display: flex; border-bottom: 2px solid #f0f0f0; margin-bottom: 20px; }
    .tab { flex: 1; text-align: center; padding: 10px 0; cursor: pointer; color: #8c8c8c;
      font-size: 14px; border-bottom: 2px solid transparent; margin-bottom: -2px; }
    .tab.active { color: #1677ff; border-bottom-color: #1677ff; font-weight: 500; }
    .login-form .field { margin-bottom: 14px; }
    .login-form label { display: block; margin-bottom: 6px; color: #595959; font-size: 13px; }
    .login-form input { width: 100%; padding: 10px 12px; border: 1px solid #d9d9d9; border-radius: 7px; font-size: 14px;
      transition: .15s; }
    .login-form input:focus { outline: none; border-color: #1677ff; box-shadow: 0 0 0 2px rgba(22,119,255,0.14); }
    .btn.full { width: 100%; justify-content: center; margin-top: 6px; }
    .role-pick .hint { color: #8c8c8c; font-size: 13px; margin-bottom: 12px; }
    .role-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 10px; }
    .role-card { padding: 14px; border: 2px solid #f0f0f0; border-radius: 8px; cursor: pointer; transition: .15s; text-align: center; }
    .role-card:hover { border-color: #1677ff; background: #f0f7ff; }
    .role-emoji { font-size: 28px; }
    .role-label { font-weight: 500; margin-top: 4px; color: #1f1f1f; }
    .role-desc { font-size: 11px; color: #8c8c8c; margin-top: 2px; }
    .demo-list { margin-top: 20px; padding-top: 18px; border-top: 1px dashed #f0f0f0; }
    .demo-list h4 { margin: 0 0 10px; font-size: 13px; color: #595959; }
    .demo-list ul { margin: 0; padding-left: 16px; font-size: 12px; color: #595959; line-height: 1.9; }
    .port-info { margin-top: 22px; color: #8c8c8c; font-size: 12px; }
  `]
})
export class LoginComponent {
  mode = 'pwd';
  loading = false;
  error = '';
  form = { username: '', password: '123456' };
  roles = [
    { label: '行政经理', emoji: '👔', desc: '审核申领、退回补正、调整截止日' },
    { label: '后勤主管', emoji: '📦', desc: '库存扣减、同步、出库核验' },
    { label: '行政专员', emoji: '✏️', desc: '发起申领、跟进进度' },
    { label: '申请人', emoji: '🧑‍💼', desc: '部门员工申领办公用品' }
  ];

  constructor(private api: ApiService, private auth: AuthState, private router: Router, private route: ActivatedRoute) {}

  doLogin() {
    this.loading = true; this.error = '';
    this.api.login(this.form.username, this.form.password).subscribe({
      next: (res: any) => {
        this.loading = false;
        if (res.success) {
          this.auth.set(res.data);
          const redirect = this.route.snapshot.queryParams['redirect'] || '/dashboard';
          this.router.navigate([redirect]);
        } else {
          this.error = res.message;
        }
      },
      error: (e) => { this.loading = false; this.error = '网络错误，请确认后端服务已启动 (端口 8009)'; }
    });
  }

  loginRole(role: string) {
    this.loading = true; this.error = '';
    this.api.loginRole(role).subscribe({
      next: (res: any) => {
        this.loading = false;
        if (res.success) {
          this.auth.set(res.data);
          this.router.navigate(['/dashboard']);
        } else { this.error = res.message; }
      },
      error: (e) => { this.loading = false; this.error = '网络错误，请确认后端服务已启动 (端口 8009)'; }
    });
  }
}
