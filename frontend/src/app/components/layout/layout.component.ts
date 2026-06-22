import { Component, OnInit } from '@angular/core';
import { Router, NavigationEnd } from '@angular/router';
import { filter } from 'rxjs/operators';
import { AuthService } from '../../services/auth.service';
import { User } from '../../models';

interface NavItem {
  path: string;
  name: string;
  icon: string;
  roles?: string[];
}

@Component({
  selector: 'app-layout',
  template: `
    <div class="layout">
      <aside class="sidebar">
        <div class="logo">
          <div class="logo-icon">🚚</div>
          <div class="logo-text">
            <div class="logo-title">货运物流公司</div>
            <div class="logo-sub">运输订单追溯</div>
          </div>
        </div>
        <nav class="nav">
          <a *ngFor="let item of menuItems"
             class="nav-item"
             [class.active]="currentPath === item.path"
             [routerLink]="item.path">
            <span class="nav-icon">{{ item.icon }}</span>
            <span class="nav-name">{{ item.name }}</span>
          </a>
        </nav>
        <div class="sidebar-footer">
          <div class="ver">v1.0.0</div>
        </div>
      </aside>
      <div class="main">
        <header class="header">
          <div class="crumb">
            <ng-container *ngFor="let c of crumbs; let i = index">
              <span>{{ c }}</span>
              <span class="sep" *ngIf="i < crumbs.length - 1">/</span>
            </ng-container>
          </div>
          <div class="header-right">
            <div class="user-info">
              <div class="avatar">{{ user?.realName?.charAt(0) || 'U' }}</div>
              <div class="user-meta">
                <div class="user-name">{{ user?.realName }}</div>
                <div class="user-role">
                  <span class="role-tag" [ngClass]="roleClass">{{ user?.roleName }}</span>
                </div>
              </div>
            </div>
            <button class="btn btn-default btn-sm" (click)="logout()">退出</button>
          </div>
        </header>
        <main class="content">
          <router-outlet></router-outlet>
        </main>
      </div>
    </div>
  `,
  styles: [`
    .layout { display: flex; min-height: 100vh; }
    .sidebar {
      width: 232px;
      background: #1e293b;
      color: #cbd5e1;
      display: flex; flex-direction: column;
      flex-shrink: 0;
    }
    .logo {
      padding: 20px 20px;
      border-bottom: 1px solid #334155;
      display: flex; align-items: center; gap: 12px;
    }
    .logo-icon {
      width: 42px; height: 42px;
      background: linear-gradient(135deg, #3b82f6, #06b6d4);
      border-radius: 10px;
      display: flex; align-items: center; justify-content: center;
      font-size: 22px;
    }
    .logo-title { color: #fff; font-size: 15px; font-weight: 600; }
    .logo-sub { color: #94a3b8; font-size: 11px; }
    .nav { padding: 12px 12px; flex: 1; }
    .nav-item {
      display: flex; align-items: center; gap: 10px;
      padding: 10px 14px;
      border-radius: 8px;
      color: #cbd5e1;
      font-size: 14px;
      margin-bottom: 2px;
      transition: all 0.2s;
    }
    .nav-item:hover { background: #334155; color: #fff; }
    .nav-item.active {
      background: linear-gradient(135deg, #3b82f6, #2563eb);
      color: #fff;
      box-shadow: 0 4px 10px -4px rgba(37,99,235,0.5);
    }
    .nav-icon { font-size: 16px; width: 20px; text-align: center; }
    .sidebar-footer { padding: 14px 20px; border-top: 1px solid #334155; }
    .ver { color: #64748b; font-size: 12px; text-align: center; }
    .main { flex: 1; display: flex; flex-direction: column; min-width: 0; }
    .header {
      height: 60px;
      background: #fff;
      border-bottom: 1px solid #e5e7eb;
      padding: 0 24px;
      display: flex; align-items: center; justify-content: space-between;
    }
    .crumb { color: #6b7280; font-size: 13px; display: flex; align-items: center; gap: 6px; }
    .crumb span:first-child { color: #374151; font-weight: 500; }
    .sep { color: #d1d5db; }
    .header-right { display: flex; align-items: center; gap: 14px; }
    .user-info { display: flex; align-items: center; gap: 10px; }
    .avatar {
      width: 36px; height: 36px;
      border-radius: 50%;
      background: linear-gradient(135deg, #6366f1, #8b5cf6);
      color: #fff; font-weight: 600; font-size: 14px;
      display: flex; align-items: center; justify-content: center;
    }
    .user-name { font-size: 13px; font-weight: 600; color: #1f2937; }
    .user-role { margin-top: 1px; }
    .role-tag {
      font-size: 11px; padding: 1px 6px; border-radius: 4px;
      font-weight: 500;
    }
    .role-customer_service { background: #dbeafe; color: #1e40af; }
    .role-dispatcher { background: #fef3c7; color: #92400e; }
    .role-operations_manager { background: #d1fae5; color: #065f46; }
    .content { flex: 1; padding: 20px 24px; overflow: auto; }
  `]
})
export class LayoutComponent implements OnInit {
  user: User | null = null;
  currentPath = '';
  crumbs = ['运输订单'];
  menuItems: NavItem[] = [];

  allMenus: NavItem[] = [
    { path: '/orders', name: '运输订单', icon: '📋' },
    { path: '/create', name: '新建委托', icon: '➕', roles: ['customer_service'] },
    { path: '/batch-results', name: '批量结果', icon: '📦' },
    { path: '/statistics', name: '统计概览', icon: '📊' },
  ];

  constructor(private auth: AuthService, private router: Router) {
    router.events.pipe(filter(e => e instanceof NavigationEnd)).subscribe((e: any) => {
      this.currentPath = e.url;
      this.updateCrumbs(e.url);
    });
  }

  get roleClass() {
    return 'role-' + (this.user?.role || '');
  }

  ngOnInit() {
    this.user = this.auth.getUser();
    const role = this.auth.getRole();
    this.menuItems = this.allMenus.filter(m => !m.roles || m.roles.includes(role));
    this.currentPath = this.router.url;
    this.updateCrumbs(this.router.url);
  }

  updateCrumbs(url: string) {
    const p = url.split('?')[0];
    if (p === '/orders') this.crumbs = ['运输订单', '订单列表'];
    else if (p.startsWith('/orders/')) this.crumbs = ['运输订单', '订单详情'];
    else if (p === '/create') this.crumbs = ['运输订单', '新建运输委托'];
    else if (p === '/batch-results') this.crumbs = ['运输订单', '批量结果'];
    else if (p === '/statistics') this.crumbs = ['运输订单', '统计概览'];
    else this.crumbs = ['运输订单'];
  }

  logout() {
    this.auth.logout();
    this.router.navigate(['/login']);
  }
}
