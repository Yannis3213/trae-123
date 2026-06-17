import { Component } from '@angular/core';
import { Router, RouterOutlet } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { CommonModule } from '@angular/common';

@Component({
  selector: 'app-layout',
  standalone: true,
  imports: [CommonModule, RouterOutlet],
  template: `
    <div class="layout">
      <header class="header">
        <div class="header-left">
          <h1>社区团购平台 · 月底集中处理售后工单</h1>
        </div>
        <div class="header-right">
          <span class="user-info">
            <span class="role">{{ user?.role }}</span>
            <span class="name">{{ user?.name }}</span>
          </span>
          <button class="logout-btn" (click)="logout()">退出</button>
        </div>
      </header>
      <main class="main">
        <router-outlet></router-outlet>
      </main>
    </div>
  `,
  styles: [
    `
    .layout { min-height: 100vh; display: flex; flex-direction: column; background: #f5f7fa; }
    .header {
      height: 60px;
      background: white;
      border-bottom: 1px solid #e4e7ed;
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 0 24px;
      box-shadow: 0 1px 4px rgba(0,0,0,0.04);
    }
    .header h1 { font-size: 18px; color: #303133; margin: 0; }
    .header-right { display: flex; align-items: center; gap: 16px; }
    .user-info { display: flex; align-items: center; gap: 8px; font-size: 14px; }
    .role {
      background: #ecf5ff;
      color: #409eff;
      padding: 4px 10px;
      border-radius: 4px;
      font-size: 12px;
    }
    .name { color: #606266; }
    .logout-btn {
      padding: 6px 16px;
      border: 1px solid #dcdfe6;
      background: white;
      border-radius: 4px;
      cursor: pointer;
      font-size: 13px;
      color: #606266;
    }
    .logout-btn:hover { color: #409eff; border-color: #c6e2ff; background: #ecf5ff; }
    .main { flex: 1; padding: 20px; }
    `,
  ],
})
export class LayoutComponent {
  user = this.authService.getCurrentUser();

  constructor(private authService: AuthService, private router: Router) {
    this.authService.user$.subscribe((u) => (this.user = u));
  }

  logout(): void {
    this.authService.logout();
    this.router.navigate(['/login']);
  }
}
