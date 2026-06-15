import { Component } from '@angular/core';
import { RouterOutlet, Router } from '@angular/router';
import { CommonModule } from '@angular/common';
import { AuthState } from './services/auth.state';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { User } from './types';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [CommonModule, RouterOutlet, RouterLink, RouterLinkActive],
  template: `
    <div class="app-shell">
      <header class="top-bar" *ngIf="currentUser">
        <div class="logo">
          <span class="logo-icon">📋</span>
          <div>
            <h1>行政后勤中心 · 用品申领单处理工作台</h1>
            <p class="sub">月底集中处理 · 办公用品驱动</p>
          </div>
        </div>
        <nav class="nav">
          <a routerLink="/dashboard" routerLinkActive="active">工作台</a>
          <a routerLink="/requests" routerLinkActive="active">申领单台账</a>
          <a routerLink="/supplies" routerLinkActive="active">办公用品</a>
          <a routerLink="/warning" routerLinkActive="active">到期预警</a>
        </nav>
        <div class="user-area">
          <div class="role-switcher">
            <label>切换角色：</label>
            <select (change)="switchRole($any($event.target).value)">
              <option value="">-- 演示角色快捷切换 --</option>
              <option value="行政经理" [selected]="currentUser.role==='行政经理'">行政经理</option>
              <option value="后勤主管" [selected]="currentUser.role==='后勤主管'">后勤主管</option>
              <option value="行政专员" [selected]="currentUser.role==='行政专员'">行政专员</option>
              <option value="申请人" [selected]="currentUser.role==='申请人'">申请人</option>
            </select>
          </div>
          <div class="user-info">
            <span class="role-badge" [class.role-am]="currentUser.role==='行政经理'"
              [class.role-ls]="currentUser.role==='后勤主管'"
              [class.role-ac]="currentUser.role==='行政专员'"
              [class.role-app]="currentUser.role==='申请人'">
              {{ currentUser.role }}
            </span>
            <span class="user-name">{{ currentUser.display_name }}</span>
            <button class="logout-btn" (click)="logout()">退出</button>
          </div>
        </div>
      </header>

      <main class="content">
        <router-outlet></router-outlet>
      </main>

      <footer class="foot-bar" *ngIf="currentUser">
        <span>前端端口 3009 · 后端端口 8009 · SQLite 本地持久化</span>
        <span>© 行政后勤中心 · 用品申领处理工作台 v1.0</span>
      </footer>
    </div>
  `,
  styles: [`
    .app-shell { min-height: 100vh; display: flex; flex-direction: column; background: #f0f2f5; }
    .top-bar { background: linear-gradient(135deg, #1677ff, #0958d9); color: #fff; padding: 14px 28px;
      display: flex; align-items: center; gap: 28px; box-shadow: 0 2px 8px rgba(22,119,255,0.15); position: sticky; top:0; z-index: 100; }
    .logo { display: flex; align-items: center; gap: 12px; min-width: 340px; }
    .logo-icon { font-size: 32px; }
    .logo h1 { font-size: 17px; margin: 0; font-weight: 600; }
    .logo .sub { margin: 2px 0 0; font-size: 12px; opacity: 0.82; }
    .nav { display: flex; gap: 4px; flex: 1; }
    .nav a { color: #e6f0ff; padding: 8px 16px; border-radius: 6px; text-decoration: none; font-size: 14px;
      transition: all .2s; }
    .nav a:hover { background: rgba(255,255,255,0.14); color: #fff; }
    .nav a.active { background: #fff; color: #1677ff; font-weight: 500; }
    .user-area { display: flex; align-items: center; gap: 16px; }
    .role-switcher { font-size: 13px; display: flex; align-items: center; gap: 6px; }
    .role-switcher select { padding: 5px 8px; border-radius: 5px; border: 1px solid rgba(255,255,255,0.3);
      background: rgba(255,255,255,0.12); color: #fff; font-size: 13px; cursor: pointer; }
    .role-switcher select option { color: #333; }
    .user-info { display: flex; align-items: center; gap: 10px; }
    .role-badge { padding: 4px 10px; border-radius: 12px; font-size: 12px; font-weight: 500; background: #fff; color: #1677ff; }
    .role-badge.role-am { background: #ffd666; color: #874d00; }
    .role-badge.role-ls { background: #95de64; color: #237804; }
    .role-badge.role-ac { background: #69c0ff; color: #003a8c; }
    .role-badge.role-app { background: #ffa940; color: #873800; }
    .user-name { font-size: 14px; }
    .logout-btn { background: rgba(255,255,255,0.15); border: 1px solid rgba(255,255,255,0.3); color: #fff;
      padding: 5px 14px; border-radius: 5px; cursor: pointer; font-size: 13px; transition: .2s; }
    .logout-btn:hover { background: rgba(255,255,255,0.28); }
    .content { flex: 1; padding: 20px 28px; max-width: 1680px; margin: 0 auto; width: 100%; box-sizing: border-box; }
    .foot-bar { background: #fafafa; padding: 10px 28px; border-top: 1px solid #e8e8e8; display: flex; justify-content: space-between;
      color: #8c8c8c; font-size: 12px; }
  `]
})
export class AppComponent {
  constructor(public auth: AuthState, private router: Router) {}

  get currentUser(): User | null { return this.auth.get(); }

  switchRole(role: string) {
    if (!role) return;
    localStorage.setItem('pending_role', role);
    location.reload();
  }

  logout() {
    this.auth.clear();
    this.router.navigate(['/login']);
  }
}
