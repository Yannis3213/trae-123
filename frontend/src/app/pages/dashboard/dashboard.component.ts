import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink, RouterOutlet } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { Role, RoleDisplay } from '../../models/types';
import { VisitService } from '../../services/visit.service';
import { StatisticsResponse } from '../../models/types';
import { Observable } from 'rxjs';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [CommonModule, RouterLink, RouterOutlet],
  template: `
    <div class="dashboard-layout">
      <aside class="sidebar">
        <div class="sidebar-section">
          <h3 class="section-title">业务区</h3>
          <nav class="nav-menu">
            <a
              *ngIf="auth.hasRole(['dispatcher', 'station_chief'])"
              routerLink="/registration"
              routerLinkActive="active"
              class="nav-item"
            >
              <span class="nav-icon">📋</span>
              <span>走访记录登记</span>
            </a>
            <a
              *ngIf="auth.hasRole(['police_officer', 'station_chief'])"
              routerLink="/verification"
              routerLinkActive="active"
              class="nav-item"
            >
              <span class="nav-icon">🔍</span>
              <span>过程核验</span>
            </a>
            <a
              *ngIf="auth.hasRole(['station_chief'])"
              routerLink="/archive"
              routerLinkActive="active"
              class="nav-item"
            >
              <span class="nav-icon">📦</span>
              <span>复核归档</span>
            </a>
            <a
              *ngIf="auth.hasRole(['station_chief'])"
              routerLink="/ledger"
              routerLinkActive="active"
              class="nav-item"
            >
              <span class="nav-icon">📊</span>
              <span>走访记录台账</span>
            </a>
          </nav>
        </div>

        <div class="sidebar-section" *ngIf="stats$ | async as stats">
          <h3 class="section-title">队列概览</h3>
          <div class="queue-stats">
            <div class="stat-item">
              <div class="stat-label">待派发</div>
              <div class="stat-value" style="color:#f59e0b">{{ stats.pending_dispatch }}</div>
            </div>
            <div class="stat-item">
              <div class="stat-label">处理中</div>
              <div class="stat-value" style="color:#3b82f6">{{ stats.processing }}</div>
            </div>
            <div class="stat-item">
              <div class="stat-label">已关闭</div>
              <div class="stat-value" style="color:#10b981">{{ stats.closed }}</div>
            </div>
            <div class="stat-item" *ngIf="stats.overdue_count > 0">
              <div class="stat-label">超时逾期</div>
              <div class="stat-value" style="color:#ef4444">{{ stats.overdue_count }}</div>
            </div>
            <div class="stat-item" *ngIf="stats.missing_materials > 0">
              <div class="stat-label">缺材料</div>
              <div class="stat-value" style="color:#f59e0b">{{ stats.missing_materials }}</div>
            </div>
          </div>
        </div>

        <div class="sidebar-footer">
          <div class="current-user">
            <strong>{{ auth.currentUser?.display_name }}</strong>
            <span class="user-role">{{ RoleDisplay[auth.currentRole!] }}</span>
          </div>
        </div>
      </aside>

      <section class="content">
        <router-outlet></router-outlet>
      </section>
    </div>
  `,
  styles: [`
    .dashboard-layout {
      display: flex;
      gap: 24px;
      max-width: 1600px;
      margin: 0 auto;
    }
    .sidebar {
      width: 240px;
      flex-shrink: 0;
      background: #fff;
      border-radius: 8px;
      padding: 16px;
      box-shadow: 0 1px 3px rgba(0,0,0,0.08);
      min-height: calc(100vh - 120px);
      display: flex;
      flex-direction: column;
    }
    .sidebar-section { margin-bottom: 24px; }
    .section-title {
      font-size: 12px;
      color: #6b7280;
      text-transform: uppercase;
      letter-spacing: 0.5px;
      margin: 0 0 12px;
      padding-left: 4px;
    }
    .nav-menu { display: flex; flex-direction: column; gap: 2px; }
    .nav-item {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 10px 12px;
      border-radius: 6px;
      color: #374151;
      text-decoration: none;
      font-size: 14px;
    }
    .nav-item:hover { background: #f3f4f6; }
    .nav-item.active {
      background: #eff6ff;
      color: #1e40af;
      font-weight: 500;
    }
    .nav-icon { font-size: 16px; }
    .queue-stats { display: flex; flex-direction: column; gap: 10px; }
    .stat-item {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 8px 12px;
      background: #f9fafb;
      border-radius: 6px;
    }
    .stat-label { font-size: 13px; color: #6b7280; }
    .stat-value { font-size: 18px; font-weight: 600; }
    .sidebar-footer { margin-top: auto; padding-top: 16px; border-top: 1px solid #e5e7eb; }
    .current-user {
      display: flex;
      flex-direction: column;
      gap: 2px;
      padding: 8px 12px;
    }
    .current-user strong { font-size: 14px; color: #111827; }
    .user-role { font-size: 12px; color: #6b7280; }
    .content { flex: 1; min-width: 0; }
  `],
})
export class DashboardComponent {
  readonly RoleDisplay = RoleDisplay;
  stats$: Observable<StatisticsResponse>;

  constructor(public auth: AuthService, private visitService: VisitService) {
    this.stats$ = this.visitService.statistics();
  }
}
