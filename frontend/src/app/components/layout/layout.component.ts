import { Component, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { OrderService } from '../../services/order.service';
import { AuditService } from '../../services/audit.service';

@Component({
  selector: 'app-layout',
  template: `
    <div class="layout-container">
      <aside class="sidebar">
        <div class="logo">
          <div class="logo-icon">🏟️</div>
          <div class="logo-text">
            <h2>器材借用单</h2>
            <p>体育场馆管理系统</p>
          </div>
        </div>
        
        <nav class="nav-menu">
          <div class="nav-section">
            <span class="nav-section-title">业务办理</span>
            <a 
              routerLink="/orders/registration" 
              routerLinkActive="active"
              class="nav-item"
              *ngIf="isRegistrar || isSupervisor"
            >
              <span class="nav-icon">📝</span>
              <span class="nav-text">器材借用单登记</span>
              <span *ngIf="stats?.draftCount > 0" class="nav-badge">{{ stats.draftCount }}</span>
            </a>
            <a 
              routerLink="/orders/verification" 
              routerLinkActive="active"
              class="nav-item"
              *ngIf="isSupervisor || isManager"
            >
              <span class="nav-icon">✅</span>
              <span class="nav-text">过程核验</span>
              <span *ngIf="stats?.processingCount > 0" class="nav-badge processing">{{ stats.processingCount }}</span>
            </a>
            <a 
              routerLink="/orders/review" 
              routerLinkActive="active"
              class="nav-item"
              *ngIf="isManager"
            >
              <span class="nav-icon">📋</span>
              <span class="nav-text">复核归档</span>
              <span *ngIf="stats?.reviewCount > 0" class="nav-badge review">{{ stats.reviewCount }}</span>
            </a>
          </div>
          
          <div class="nav-section">
            <span class="nav-section-title">单据管理</span>
            <a routerLink="/orders" routerLinkActive="active" class="nav-item">
              <span class="nav-icon">📄</span>
              <span class="nav-text">全部单据</span>
            </a>
            <a 
              routerLink="/orders/my" 
              routerLinkActive="active"
              class="nav-item"
            >
              <span class="nav-icon">👤</span>
              <span class="nav-text">我的待办</span>
              <span *ngIf="myTaskCount > 0" class="nav-badge urgent">{{ myTaskCount }}</span>
            </a>
          </div>
          
          <div class="nav-section">
            <span class="nav-section-title">导入管理</span>
            <a 
              routerLink="/import" 
              routerLinkActive="active"
              class="nav-item"
              *ngIf="isRegistrar"
            >
              <span class="nav-icon">📥</span>
              <span class="nav-text">批量导入</span>
            </a>
            <a routerLink="/import/batches" routerLinkActive="active" class="nav-item">
              <span class="nav-icon">📦</span>
              <span class="nav-text">导入批次</span>
            </a>
          </div>
          
          <div class="nav-section">
            <span class="nav-section-title">审计追踪</span>
            <a routerLink="/audit/logs" routerLinkActive="active" class="nav-item">
              <span class="nav-icon">📊</span>
              <span class="nav-text">审计日志</span>
            </a>
            <a routerLink="/audit/exceptions" routerLinkActive="active" class="nav-item">
              <span class="nav-icon">⚠️</span>
              <span class="nav-text">异常记录</span>
              <span *ngIf="unresolvedExceptionCount > 0" class="nav-badge urgent">{{ unresolvedExceptionCount }}</span>
            </a>
          </div>
        </nav>
      </aside>
      
      <div class="main-content">
        <header class="header">
          <div class="header-left">
            <h1 class="page-title">体育场馆-批量导入后校验器材借用单系统</h1>
          </div>
          <div class="header-right">
            <div class="role-switcher">
              <span class="current-role-label">当前角色：</span>
              <select 
                [value]="currentUser?.role" 
                (change)="onRoleChange($event)"
                class="role-select"
              >
                <option value="registrar">场馆前台（登记员）</option>
                <option value="supervisor">运营主管（审核主管）</option>
                <option value="manager">场馆经理（复核负责人）</option>
              </select>
            </div>
            <div class="user-info">
              <span class="user-avatar">{{ currentUser?.realName?.charAt(0) }}</span>
              <div class="user-detail">
                <span class="user-name">{{ currentUser?.realName }}</span>
                <span class="user-role">{{ getRoleName(currentUser?.role) }}</span>
              </div>
            </div>
            <button class="logout-btn" (click)="logout()">退出</button>
          </div>
        </header>
        
        <main class="content">
          <router-outlet></router-outlet>
        </main>
      </div>
    </div>
  `,
  styles: [`
    .layout-container {
      display: flex;
      min-height: 100vh;
    }
    .sidebar {
      width: 240px;
      background: #001529;
      color: #fff;
      display: flex;
      flex-direction: column;
      flex-shrink: 0;
    }
    .logo {
      padding: 20px 16px;
      display: flex;
      align-items: center;
      gap: 12px;
      border-bottom: 1px solid rgba(255,255,255,0.1);
    }
    .logo-icon {
      font-size: 32px;
    }
    .logo-text h2 {
      font-size: 15px;
      margin: 0;
      color: #fff;
    }
    .logo-text p {
      font-size: 11px;
      margin: 2px 0 0 0;
      color: rgba(255,255,255,0.65);
    }
    .nav-menu {
      flex: 1;
      padding: 12px 0;
      overflow-y: auto;
    }
    .nav-section {
      margin-bottom: 16px;
    }
    .nav-section-title {
      display: block;
      padding: 8px 20px;
      font-size: 11px;
      color: rgba(255,255,255,0.45);
      text-transform: uppercase;
      letter-spacing: 1px;
    }
    .nav-item {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 10px 20px;
      color: rgba(255,255,255,0.75);
      text-decoration: none;
      cursor: pointer;
      transition: all 0.2s;
      position: relative;
    }
    .nav-item:hover {
      color: #fff;
      background: rgba(255,255,255,0.08);
    }
    .nav-item.active {
      color: #fff;
      background: #1890ff;
    }
    .nav-icon {
      font-size: 16px;
      width: 20px;
      text-align: center;
    }
    .nav-text {
      flex: 1;
      font-size: 13px;
    }
    .nav-badge {
      background: #ff4d4f;
      color: #fff;
      font-size: 11px;
      padding: 2px 6px;
      border-radius: 10px;
      min-width: 18px;
      text-align: center;
    }
    .nav-badge.processing {
      background: #faad14;
    }
    .nav-badge.review {
      background: #1890ff;
    }
    .nav-badge.urgent {
      background: #ff4d4f;
      animation: pulse 2s infinite;
    }
    @keyframes pulse {
      0%, 100% { opacity: 1; }
      50% { opacity: 0.7; }
    }
    .main-content {
      flex: 1;
      display: flex;
      flex-direction: column;
      min-width: 0;
    }
    .header {
      background: #fff;
      padding: 12px 24px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      box-shadow: 0 1px 4px rgba(0,21,41,0.08);
      flex-shrink: 0;
    }
    .header-left .page-title {
      font-size: 16px;
      color: #1a1a1a;
      margin: 0;
      font-weight: 600;
    }
    .header-right {
      display: flex;
      align-items: center;
      gap: 20px;
    }
    .role-switcher {
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .current-role-label {
      font-size: 13px;
      color: #666;
    }
    .role-select {
      padding: 6px 12px;
      border: 1px solid #d9d9d9;
      border-radius: 4px;
      font-size: 13px;
      background: #fff;
      cursor: pointer;
    }
    .role-select:focus {
      outline: none;
      border-color: #1890ff;
    }
    .user-info {
      display: flex;
      align-items: center;
      gap: 10px;
    }
    .user-avatar {
      width: 36px;
      height: 36px;
      border-radius: 50%;
      background: linear-gradient(135deg, #1890ff, #096dd9);
      color: #fff;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 14px;
      font-weight: 500;
    }
    .user-detail {
      display: flex;
      flex-direction: column;
    }
    .user-name {
      font-size: 13px;
      color: #333;
      font-weight: 500;
    }
    .user-role {
      font-size: 11px;
      color: #999;
    }
    .logout-btn {
      padding: 6px 16px;
      border: 1px solid #d9d9d9;
      background: #fff;
      border-radius: 4px;
      cursor: pointer;
      font-size: 13px;
      color: #666;
      transition: all 0.2s;
    }
    .logout-btn:hover {
      border-color: #ff4d4f;
      color: #ff4d4f;
    }
    .content {
      flex: 1;
      padding: 20px;
      overflow-y: auto;
    }
  `]
})
export class LayoutComponent implements OnInit {
  currentUser: any;
  myTaskCount = 0;
  unresolvedExceptionCount = 0;
  stats: any = {};

  roleAccounts: Record<string, { username: string; password: string }> = {
    registrar: { username: 'qiantai01', password: '123456' },
    supervisor: { username: 'zhuguan01', password: '123456' },
    manager: { username: 'jingli01', password: '123456' }
  };

  constructor(
    private authService: AuthService,
    private orderService: OrderService,
    private auditService: AuditService,
    private router: Router
  ) {}

  ngOnInit() {
    this.currentUser = this.authService.getCurrentUser();
    this.authService.currentUser$.subscribe(user => {
      this.currentUser = user;
    });
    this.loadStats();
  }

  get isRegistrar(): boolean {
    return this.currentUser?.role === 'registrar';
  }

  get isSupervisor(): boolean {
    return this.currentUser?.role === 'supervisor';
  }

  get isManager(): boolean {
    return this.currentUser?.role === 'manager';
  }

  loadStats() {
    this.orderService.getStats().subscribe(res => {
      if (res.code === 200) {
        const data = res.data;
        this.stats = {
          draftCount: data.statusStats?.draft?.count || 0,
          processingCount: (data.statusStats?.processing?.count || 0) + (data.statusStats?.pending_dispatch?.count || 0),
          reviewCount: data.statusStats?.pending_review?.count || 0
        };
        this.myTaskCount = data.myTaskCount || 0;
      }
    });

    this.auditService.getStats().subscribe(res => {
      if (res.code === 200) {
        this.unresolvedExceptionCount = res.data.unresolvedExceptionCount || 0;
      }
    });
  }

  getRoleName(role: string): string {
    const roleMap: Record<string, string> = {
      registrar: '场馆前台（登记员）',
      supervisor: '运营主管（审核主管）',
      manager: '场馆经理（复核负责人）'
    };
    return roleMap[role] || role;
  }

  onRoleChange(event: Event) {
    const target = event.target as HTMLSelectElement;
    const role = target.value;
    const account = this.roleAccounts[role];
    
    if (account && role !== this.currentUser?.role) {
      this.authService.switchUser(account.username, account.password).subscribe({
        next: (res) => {
          if (res.code === 200) {
            this.currentUser = res.data.user;
            this.loadStats();
            const defaultRoute = this.getDefaultRoute(role);
            this.router.navigate([defaultRoute]).then(() => {
              window.location.reload();
            });
          }
        },
        error: () => {
          target.value = this.currentUser?.role || 'registrar';
        }
      });
    }
  }

  getDefaultRoute(role: string): string {
    switch (role) {
      case 'registrar':
        return '/orders/registration';
      case 'supervisor':
        return '/orders/verification';
      case 'manager':
        return '/orders/review';
      default:
        return '/orders';
    }
  }

  logout() {
    this.authService.logout().subscribe(() => {
      this.router.navigate(['/login']);
    });
  }
}
