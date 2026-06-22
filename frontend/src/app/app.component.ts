import { Component, OnInit } from '@angular/core';
import { RouterOutlet, RouterLink, RouterLinkActive } from '@angular/router';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [CommonModule, RouterOutlet, RouterLink, RouterLinkActive, FormsModule],
  template: `
    <div class="app-container">
      <header class="app-header">
        <div class="header-content">
          <h1>✈️ 航空地服-历史记录追溯值机记录系统</h1>
          <div class="header-actions">
            <span *ngIf="currentUser" class="user-info">
              当前用户：{{ currentUser.realName }} ({{ getRoleLabel(currentUser.role) }})
            </span>
            <button *ngIf="!currentUser" class="btn btn-primary" (click)="showLogin = true">登录</button>
            <button *ngIf="currentUser" class="btn btn-secondary" (click)="logout()">退出</button>
          </div>
        </div>
      </header>
      
      <nav class="app-nav" *ngIf="currentUser">
        <div class="nav-content">
          <a routerLink="/list" routerLinkActive="active" class="nav-link">值机记录列表</a>
          <a routerLink="/create" routerLinkActive="active" class="nav-link">新增值机记录</a>
        </div>
      </nav>
      
      <main class="app-main">
        <router-outlet></router-outlet>
      </main>

      <div class="modal-overlay" *ngIf="showLogin" (click)="showLogin = false">
        <div class="modal" (click)="$event.stopPropagation()">
          <h2>用户登录</h2>
          <div class="form-group">
            <label>用户名</label>
            <input type="text" [(ngModel)]="loginForm.username" placeholder="zhangsan / lisi / wangwu">
          </div>
          <div class="form-group">
            <label>密码</label>
            <input type="password" [(ngModel)]="loginForm.password" placeholder="123456">
          </div>
          <div class="error-msg" *ngIf="loginError">{{ loginError }}</div>
          <div class="modal-actions">
            <button class="btn btn-secondary" (click)="showLogin = false">取消</button>
            <button class="btn btn-primary" (click)="doLogin()">登录</button>
          </div>
          <div class="demo-tip">
            <p>演示账号：</p>
            <ul>
              <li>值机员：zhangsan / 123456</li>
              <li>行李主管：lisi / 123456</li>
              <li>站点经理：wangwu / 123456</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  `,
  styles: [`
    .app-container {
      min-height: 100vh;
      background: #f5f7fa;
    }
    .app-header {
      background: linear-gradient(135deg, #1e3a8a 0%, #3b82f6 100%);
      color: white;
      padding: 16px 24px;
      box-shadow: 0 2px 8px rgba(0,0,0,0.15);
    }
    .header-content {
      max-width: 1400px;
      margin: 0 auto;
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    .header-content h1 {
      margin: 0;
      font-size: 20px;
      font-weight: 600;
    }
    .header-actions {
      display: flex;
      align-items: center;
      gap: 12px;
    }
    .user-info {
      font-size: 14px;
      opacity: 0.9;
    }
    .app-nav {
      background: white;
      border-bottom: 1px solid #e2e8f0;
    }
    .nav-content {
      max-width: 1400px;
      margin: 0 auto;
      display: flex;
      gap: 24px;
      padding: 0 24px;
    }
    .nav-link {
      padding: 12px 8px;
      color: #64748b;
      text-decoration: none;
      font-size: 14px;
      border-bottom: 2px solid transparent;
    }
    .nav-link.active {
      color: #3b82f6;
      border-bottom-color: #3b82f6;
      font-weight: 500;
    }
    .app-main {
      max-width: 1400px;
      margin: 0 auto;
      padding: 24px;
    }
    .btn {
      padding: 8px 16px;
      border-radius: 6px;
      font-size: 14px;
      cursor: pointer;
      border: 1px solid transparent;
      transition: all 0.2s;
    }
    .btn-primary {
      background: #3b82f6;
      color: white;
      border-color: #3b82f6;
    }
    .btn-primary:hover {
      background: #2563eb;
    }
    .btn-secondary {
      background: white;
      color: #475569;
      border-color: #cbd5e1;
    }
    .btn-secondary:hover {
      background: #f8fafc;
    }
    .modal-overlay {
      position: fixed;
      top: 0;
      left: 0;
      right: 0;
      bottom: 0;
      background: rgba(0,0,0,0.5);
      display: flex;
      align-items: center;
      justify-content: center;
      z-index: 1000;
    }
    .modal {
      background: white;
      border-radius: 12px;
      padding: 24px;
      width: 400px;
      max-width: 90vw;
      box-shadow: 0 20px 60px rgba(0,0,0,0.3);
    }
    .modal h2 {
      margin: 0 0 20px 0;
      font-size: 18px;
      color: #1e293b;
    }
    .form-group {
      margin-bottom: 16px;
    }
    .form-group label {
      display: block;
      margin-bottom: 6px;
      font-size: 14px;
      color: #475569;
    }
    .form-group input {
      width: 100%;
      padding: 10px 12px;
      border: 1px solid #cbd5e1;
      border-radius: 6px;
      font-size: 14px;
      box-sizing: border-box;
    }
    .form-group input:focus {
      outline: none;
      border-color: #3b82f6;
      box-shadow: 0 0 0 3px rgba(59,130,246,0.1);
    }
    .error-msg {
      color: #dc2626;
      font-size: 13px;
      margin-bottom: 12px;
    }
    .modal-actions {
      display: flex;
      justify-content: flex-end;
      gap: 12px;
      margin-top: 20px;
    }
    .demo-tip {
      margin-top: 20px;
      padding: 12px;
      background: #f0f9ff;
      border-radius: 6px;
      font-size: 12px;
      color: #475569;
    }
    .demo-tip p {
      margin: 0 0 8px 0;
      font-weight: 500;
    }
    .demo-tip ul {
      margin: 0;
      padding-left: 20px;
    }
    .demo-tip li {
      margin-bottom: 4px;
    }
  `]
})
export class AppComponent {
  showLogin = false;
  loginForm = { username: '', password: '' };
  loginError = '';
  currentUser: any = null;

  ngOnInit() {
    const saved = localStorage.getItem('checkin_user');
    if (saved) {
      this.currentUser = JSON.parse(saved);
    }
  }

  getRoleLabel(role: string): string {
    const map: Record<string, string> = {
      checkin_staff: '值机员',
      baggage_supervisor: '行李主管',
      station_manager: '站点经理',
    };
    return map[role] || role;
  }

  doLogin() {
    this.loginError = '';
    fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(this.loginForm),
    }).then(res => res.json())
      .then(data => {
        if (data.success) {
          this.currentUser = data.user;
          localStorage.setItem('checkin_user', JSON.stringify(data.user));
          this.showLogin = false;
        } else {
          this.loginError = data.message || '登录失败';
        }
      })
      .catch(() => {
        this.loginError = '网络错误，请稍后重试';
      });
  }

  logout() {
    this.currentUser = null;
    localStorage.removeItem('checkin_user');
  }
}
