import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterOutlet, RouterLink, RouterLinkActive, Router } from '@angular/router';
import { AuthService } from '../../services/auth.service';

@Component({
  selector: 'app-layout',
  standalone: true,
  imports: [CommonModule, RouterOutlet, RouterLink, RouterLinkActive],
  template: `
    <div class="layout">
      <header class="header">
        <div class="header-left">
          <h1 class="logo">水务营业厅 · 抄表记录处理</h1>
        </div>
        <div class="header-right">
          <div class="role-switcher">
            <span class="role-label">当前角色：</span>
            <span class="role-badge" [class]="getRoleBadge()">{{auth.getRoleLabel()}}</span>
            <select class="role-select" (change)="switchRole($event)">
              <option value="">切换角色...</option>
              <option value="chen_window" [selected]="auth.getRole()==='window_staff'">窗口人员 · 陈慧敏</option>
              <option value="li_supervisor" [selected]="auth.getRole()==='supervisor'">抄表主管 · 李建国</option>
              <option value="wang_manager" [selected]="auth.getRole()==='manager'">营业经理 · 王德明</option>
            </select>
          </div>
          <span class="user-name">{{auth.currentUser()?.display_name}}</span>
          <button class="btn btn-default btn-sm" (click)="logout()">退出</button>
        </div>
      </header>
      <nav class="sidebar">
        <a routerLink="/registration" routerLinkActive="active" [routerLinkActiveOptions]="{exact:true}">📋 抄表记录登记</a>
        <a routerLink="/verification" routerLinkActive="active">🔍 过程核验</a>
        <a routerLink="/archive" routerLinkActive="active">📦 复核归档</a>
        <a routerLink="/due-warnings" routerLinkActive="active">⏰ 到期预警</a>
      </nav>
      <main class="main-content">
        <router-outlet></router-outlet>
      </main>
    </div>
  `,
  styles: [`
    .layout { display: grid; grid-template-columns: 200px 1fr; grid-template-rows: 56px 1fr; min-height: 100vh; }
    .header { grid-column: 1 / -1; background: #fff; border-bottom: 1px solid #e8e8e8; display: flex; align-items: center; justify-content: space-between; padding: 0 24px; }
    .header-left .logo { font-size: 16px; font-weight: 600; color: #1890ff; }
    .header-right { display: flex; align-items: center; gap: 12px; }
    .role-switcher { display: flex; align-items: center; gap: 6px; }
    .role-label { font-size: 13px; color: #888; }
    .role-badge { font-size: 12px; padding: 2px 8px; border-radius: 4px; font-weight: 500; }
    .role-badge.role-window { background: #e6f7ff; color: #1890ff; }
    .role-badge.role-supervisor { background: #f6ffed; color: #52c41a; }
    .role-badge.role-manager { background: #fff7e6; color: #fa8c16; }
    .role-select { font-size: 12px; padding: 2px 6px; border: 1px solid #d9d9d9; border-radius: 4px; }
    .user-name { font-size: 13px; color: #555; }
    .sidebar { background: #fff; border-right: 1px solid #e8e8e8; padding: 12px 0; }
    .sidebar a { display: flex; align-items: center; padding: 10px 20px; color: #555; font-size: 14px; transition: all .2s; gap: 6px; }
    .sidebar a:hover { color: #1890ff; background: #e6f7ff; }
    .sidebar a.active { color: #1890ff; background: #e6f7ff; font-weight: 600; border-right: 3px solid #1890ff; }
    .main-content { padding: 20px; overflow-y: auto; }
  `]
})
export class LayoutComponent {
  constructor(public auth: AuthService, private router: Router) {}

  getRoleBadge(): string {
    const role = this.auth.getRole();
    if (role === 'window_staff') return 'role-window';
    if (role === 'supervisor') return 'role-supervisor';
    if (role === 'manager') return 'role-manager';
    return '';
  }

  async switchRole(event: Event) {
    const select = event.target as HTMLSelectElement;
    const username = select.value;
    if (!username) return;
    try {
      await this.auth.switchRole(username, '123456');
      window.location.reload();
    } catch {}
  }

  logout() {
    this.auth.logout();
    this.router.navigate(['/login']);
  }
}
