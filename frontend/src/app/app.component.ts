import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { CommonModule } from '@angular/common';
import { AuthService } from './services/auth.service';
import { RoleDisplay } from './models/types';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [CommonModule, RouterOutlet],
  template: `
    <div class="app-shell">
      <ng-container *ngIf="auth.isLoggedIn()">
        <header class="app-header">
          <div class="brand">派出所 · 批量导入后校验走访记录系统</div>
          <div class="user-info">
            <span class="role-badge">{{ RoleDisplay[auth.currentRole!] }}</span>
            <span class="username">{{ auth.currentUser?.display_name }}</span>
            <button class="logout-btn" (click)="auth.logout()">退出</button>
          </div>
        </header>
      </ng-container>
      <main class="app-main">
        <router-outlet></router-outlet>
      </main>
    </div>
  `,
  styles: [`
    .app-shell { min-height: 100vh; display: flex; flex-direction: column; }
    .app-header {
      background: linear-gradient(135deg, #1e3a8a 0%, #1e40af 100%);
      color: #fff;
      padding: 14px 28px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      box-shadow: 0 2px 8px rgba(0,0,0,0.12);
    }
    .brand { font-size: 18px; font-weight: 600; letter-spacing: 0.5px; }
    .user-info { display: flex; align-items: center; gap: 14px; }
    .role-badge {
      background: rgba(255,255,255,0.2);
      padding: 4px 12px;
      border-radius: 4px;
      font-size: 13px;
    }
    .username { font-size: 14px; }
    .logout-btn {
      background: rgba(255,255,255,0.15);
      border: 1px solid rgba(255,255,255,0.3);
      color: #fff;
      padding: 6px 16px;
      border-radius: 4px;
      font-size: 13px;
    }
    .logout-btn:hover { background: rgba(255,255,255,0.25); }
    .app-main { flex: 1; padding: 24px; }
  `],
})
export class AppComponent {
  readonly RoleDisplay = RoleDisplay;
  constructor(public auth: AuthService) {}
}
