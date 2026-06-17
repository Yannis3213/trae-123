import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterModule, ActivatedRoute, NavigationEnd } from '@angular/router';
import { ApiService } from '../../api.service';
import { ROLE_MAP, BUSINESS_LINE_MAP } from '../../models';

@Component({
  selector: 'app-layout',
  standalone: true,
  imports: [CommonModule, RouterModule],
  template: `
    <div class="app-container">
      <div class="sidebar">
        <div class="sidebar-header">
          <div class="sidebar-title">人事共享中心</div>
          <div class="sidebar-sub">离职办理单校验系统</div>
        </div>
        <div class="sidebar-nav">
          <div *ngFor="let nav of navItems"
               class="nav-item"
               [class.active]="isActive(nav.path)"
               (click)="goTo(nav.path)">
            <span>{{ nav.icon }}</span>
            <span>{{ nav.label }}</span>
          </div>
          <div style="padding: 14px 20px 6px 20px; font-size: 11px; color: #64748b; margin-top: 12px; border-top: 1px solid #334155;">业务区</div>
          <div *ngFor="let bl of businessLines"
               class="nav-item"
               [class.active]="currentBusinessLine === bl.key"
               (click)="setBusinessLine(bl.key)">
            <span>{{ bl.icon }}</span>
            <span>{{ bl.label }}</span>
          </div>
        </div>
      </div>
      <div class="main">
        <div class="header">
          <div class="header-left">
            <div class="breadcrumb">
              <a [routerLink]="['/forms']" style="color: #6b7280;">离职办理单</a>
              <span *ngIf="currentPath.length > 1">
                <span style="margin: 0 6px;">/</span>
                <span>{{ currentPathTitle }}</span>
              </span>
            </div>
          </div>
          <div class="header-right">
            <div class="user-info">
              <span class="role-tag">{{ roleLabel }}</span>
              <span>{{ user?.real_name || '' }}</span>
            </div>
            <button class="sm" (click)="logout()">退出</button>
          </div>
        </div>
        <div class="content">
          <router-outlet></router-outlet>
        </div>
      </div>
    </div>
  `,
})
export class LayoutComponent implements OnInit {
  user: any = null;
  currentPath: string[] = [];

  navItems = [
    { path: '/forms', label: '离职办理单', icon: '📄' },
  ];

  businessLines = [
    { key: 'all', label: '全部业务线', icon: '📋' },
    { key: 'registration', label: '离职办理单登记', icon: '📝' },
    { key: 'handoff', label: '离职交接', icon: '🔄' },
    { key: 'asset', label: '资产归还', icon: '💼' },
  ];

  currentBusinessLine = 'all';

  constructor(
    private api: ApiService,
    private router: Router,
    private route: ActivatedRoute
  ) {
    this.router.events.subscribe((e) => {
      if (e instanceof NavigationEnd) {
        this.currentPath = e.url.split('/').filter(Boolean);
      }
    });
  }

  ngOnInit() {
    this.api.currentUser$.subscribe((u) => {
      this.user = u;
    });
    const savedBl = localStorage.getItem('resign_business_line');
    if (savedBl) this.currentBusinessLine = savedBl;
  }

  get roleLabel(): string {
    return ROLE_MAP[this.user?.role] || this.user?.role || '';
  }

  get currentPathTitle(): string {
    if (this.currentPath[1] === 'batch') return '批量结果';
    if (this.currentPath.length > 1 && this.currentPath[1] !== 'batch') return '详情';
    return '';
  }

  isActive(path: string) {
    return this.router.url.startsWith(path);
  }

  goTo(path: string) {
    this.router.navigate([path]);
  }

  setBusinessLine(key: string) {
    this.currentBusinessLine = key;
    localStorage.setItem('resign_business_line', key);
    window.dispatchEvent(new CustomEvent('businessLineChange', { detail: key }));
  }

  logout() {
    this.api.logout();
  }
}
