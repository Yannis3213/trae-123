import { Component } from '@angular/core';
import { RouterOutlet, Router, NavigationEnd } from '@angular/router';
import { CommonModule } from '@angular/common';
import { filter } from 'rxjs';
import { AuthService } from './core/auth.service';
import { Role } from './core/models';
import { environment } from '@environments/environment';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [CommonModule, RouterOutlet],
  template: `
    <div class="app-container" *ngIf="authService.isLoggedIn(); else login">
      <header class="app-header">
        <div class="header-content">
          <h1 class="app-title">{{ title }}</h1>
          <div class="user-info">
            <span class="role-badge" [class]="'role-' + currentUser?.role">{{ roleLabel }}</span>
            <span class="user-name">{{ currentUser?.full_name }}</span>
            <button class="logout-btn" (click)="logout()">退出</button>
          </div>
        </div>
        <nav class="nav-tabs" *ngIf="authService.isLoggedIn()">
          <a routerLink="/dashboard" routerLinkActive="active" class="nav-tab">
            <span class="nav-icon">📊</span>统计概览
          </a>
          <a routerLink="/work-orders" routerLinkActive="active" class="nav-tab">
            <span class="nav-icon">📋</span>维修工单
          </a>
          <a routerLink="/appeals" routerLinkActive="active" class="nav-tab">
            <span class="nav-icon">⚖️</span>异常申诉
          </a>
        </nav>
      </header>
      <main class="app-main">
        <router-outlet></router-outlet>
      </main>
    </div>
    <ng-template #login>
      <router-outlet></router-outlet>
    </ng-template>
  `,
  styles: [`
    .app-container { min-height: 100vh; display: flex; flex-direction: column; }
    .app-header { background: linear-gradient(135deg, #1e3a8a 0%, #3b82f6 100%); color: white; box-shadow: 0 2px 8px rgba(0,0,0,0.1); }
    .header-content { display: flex; justify-content: space-between; align-items: center; padding: 16px 32px; }
    .app-title { font-size: 22px; font-weight: 600; margin: 0; }
    .user-info { display: flex; align-items: center; gap: 12px; }
    .role-badge { padding: 4px 12px; border-radius: 20px; font-size: 13px; font-weight: 500; }
    .role-service_advisor { background: #10b981; }
    .role-technician { background: #f59e0b; }
    .role-service_manager { background: #8b5cf6; }
    .user-name { font-size: 14px; opacity: 0.95; }
    .logout-btn { background: rgba(255,255,255,0.2); border: none; color: white; padding: 6px 16px; border-radius: 6px; cursor: pointer; font-size: 13px; transition: all 0.2s; }
    .logout-btn:hover { background: rgba(255,255,255,0.3); }
    .nav-tabs { display: flex; gap: 4px; padding: 0 32px; background: rgba(0,0,0,0.1); }
    .nav-tab { display: flex; align-items: center; gap: 6px; padding: 12px 24px; color: rgba(255,255,255,0.75); text-decoration: none; font-size: 14px; border-radius: 8px 8px 0 0; transition: all 0.2s; }
    .nav-tab:hover { color: white; background: rgba(255,255,255,0.1); }
    .nav-tab.active { color: #1e3a8a; background: #f0f2f5; font-weight: 500; }
    .nav-icon { font-size: 16px; }
    .app-main { flex: 1; padding: 24px 32px; }
  `]
})
export class AppComponent {
  title = environment.title;

  get currentUser() {
    return this.authService.currentUser;
  }

  get roleLabel() {
    const roleMap: Record<Role, string> = {
      [Role.SERVICE_ADVISOR]: '服务顾问',
      [Role.TECHNICIAN]: '维修技师',
      [Role.SERVICE_MANAGER]: '售后经理'
    };
    return this.currentUser?.role ? roleMap[this.currentUser.role] : '';
  }

  constructor(public authService: AuthService, private router: Router) {
    this.router.events.pipe(filter(e => e instanceof NavigationEnd)).subscribe(() => {});
  }

  logout() {
    this.authService.logout();
    this.router.navigate(['/login']);
  }
}
