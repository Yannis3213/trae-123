import { Component } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from '../../services/auth.service';

@Component({
  selector: 'app-layout',
  template: `
    <div style="min-height: 100vh;">
      <header style="background-color: white; box-shadow: 0 1px 3px rgba(0,0,0,0.1); padding: 16px 32px;">
        <div class="flex-between">
          <div class="flex" style="align-items: center; gap: 32px;">
            <h1 style="font-size: 18px; font-weight: 700; color: #1f2937;">中央厨房 - 配送出库单校验</h1>
            <nav class="flex" style="gap: 8px;">
              <a [routerLink]="['/']" [routerLinkActive]="'active-nav'" 
                 style="padding: 8px 16px; border-radius: 6px; color: #374151; font-weight: 500;">配送出库单</a>
              <a [routerLink]="['/import']" [routerLinkActive]="'active-nav'"
                 style="padding: 8px 16px; border-radius: 6px; color: #374151; font-weight: 500;">批量导入</a>
              <a [routerLink]="['/import-records']" [routerLinkActive]="'active-nav'"
                 style="padding: 8px 16px; border-radius: 6px; color: #374151; font-weight: 500;">导入记录</a>
            </nav>
          </div>
          <div class="flex" style="align-items: center; gap: 16px;">
            <span style="color: #6b7280; font-size: 14px;">
              {{ authService.currentUser?.realName }}
              <span style="margin-left: 8px; padding: 2px 8px; background-color: #e0e7ff; color: #3730a3; border-radius: 9999px; font-size: 12px;">
                {{ getRoleLabel() }}
              </span>
            </span>
            <button class="btn-secondary" (click)="logout()">退出</button>
          </div>
        </div>
      </header>
      <main style="padding: 24px 32px;">
        <router-outlet></router-outlet>
      </main>
    </div>
  `,
  styles: [`
    .active-nav {
      background-color: #eff6ff !important;
      color: #2563eb !important;
    }
  `]
})
export class LayoutComponent {
  constructor(public authService: AuthService, private router: Router) {}

  getRoleLabel(): string {
    const roleMap: Record<string, string> = {
      'production_manager': '生产经理',
      'quality_supervisor': '品控主管',
      'scheduler_clerk': '排产文员'
    };
    return roleMap[this.authService.currentUser?.role || ''] || '';
  }

  logout(): void {
    this.authService.logout();
    this.router.navigate(['/login']);
  }
}
