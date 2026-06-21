import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { ApiService } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { Statistics, WorkOrderStatus, AbnormalType, Role } from '../../core/models';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="dashboard">
      <div class="page-header">
        <h2 class="page-title">📊 统计概览</h2>
        <p class="page-subtitle">{{ roleLabel }}专属数据看板</p>
      </div>

      <div class="stats-grid" *ngIf="stats">
        <div class="stat-card stat-total">
          <div class="stat-icon">📋</div>
          <div class="stat-content">
            <div class="stat-value">{{ stats.total_orders }}</div>
            <div class="stat-label">工单总数</div>
          </div>
        </div>
        <div class="stat-card stat-draft">
          <div class="stat-icon">✏️</div>
          <div class="stat-content">
            <div class="stat-value">{{ stats.draft_count }}</div>
            <div class="stat-label">草稿状态</div>
          </div>
        </div>
        <div class="stat-card stat-pending">
          <div class="stat-icon">⏳</div>
          <div class="stat-content">
            <div class="stat-value">{{ stats.pending_review_count }}</div>
            <div class="stat-label">待复核</div>
          </div>
        </div>
        <div class="stat-card stat-archived">
          <div class="stat-icon">✅</div>
          <div class="stat-content">
            <div class="stat-value">{{ stats.archived_count }}</div>
            <div class="stat-label">已归档</div>
          </div>
        </div>
      </div>

      <div class="section-grid">
        <div class="panel">
          <div class="panel-header">
            <h3>🔍 异常分布</h3>
          </div>
          <div class="panel-body">
            <div class="abnormal-summary">
              <div class="abnormal-item">
                <span class="abnormal-label">顺利办结</span>
                <div class="abnormal-bar">
                  <div class="abnormal-fill bg-normal" [style.width]="normalPercent + '%'"></div>
                </div>
                <span class="abnormal-count">{{ stats?.normal_count || 0 }}</span>
              </div>
              <div class="abnormal-item">
                <span class="abnormal-label">缺料</span>
                <div class="abnormal-bar">
                  <div class="abnormal-fill bg-shortage" [style.width]="getPercent(stats?.material_shortage_count || 0) + '%'"></div>
                </div>
                <span class="abnormal-count">{{ stats?.material_shortage_count || 0 }}</span>
              </div>
              <div class="abnormal-item">
                <span class="abnormal-label">超时</span>
                <div class="abnormal-bar">
                  <div class="abnormal-fill bg-overtime" [style.width]="getPercent(stats?.overtime_count || 0) + '%'"></div>
                </div>
                <span class="abnormal-count">{{ stats?.overtime_count || 0 }}</span>
              </div>
              <div class="abnormal-item">
                <span class="abnormal-label">退回补正</span>
                <div class="abnormal-bar">
                  <div class="abnormal-fill bg-correction" [style.width]="getPercent(stats?.return_correction_count || 0) + '%'"></div>
                </div>
                <span class="abnormal-count">{{ stats?.return_correction_count || 0 }}</span>
              </div>
              <div class="abnormal-item">
                <span class="abnormal-label">状态冲突</span>
                <div class="abnormal-bar">
                  <div class="abnormal-fill bg-conflict" [style.width]="getPercent(stats?.status_conflict_count || 0) + '%'"></div>
                </div>
                <span class="abnormal-count">{{ stats?.status_conflict_count || 0 }}</span>
              </div>
            </div>
          </div>
        </div>

        <div class="panel">
          <div class="panel-header">
            <h3>⚡ 待处理提醒</h3>
          </div>
          <div class="panel-body">
            <div class="alert-list">
              <div class="alert-item" *ngIf="stats && stats.pending_appeals_count > 0">
                <span class="alert-icon">⚠️</span>
                <div class="alert-content">
                  <div class="alert-title">待处理申诉</div>
                  <div class="alert-desc">{{ stats.pending_appeals_count }} 条申诉需要您处理</div>
                </div>
                <button class="alert-btn" (click)="goToAppeals()">去处理</button>
              </div>
              <div class="alert-item" *ngIf="stats && stats.draft_count > 0 && !isManager">
                <span class="alert-icon">📝</span>
                <div class="alert-content">
                  <div class="alert-title">待处理工单</div>
                  <div class="alert-desc">{{ stats.draft_count }} 条草稿工单需要处理</div>
                </div>
                <button class="alert-btn" (click)="goToWorkOrders('草稿')">去处理</button>
              </div>
              <div class="alert-item" *ngIf="stats && stats.pending_review_count > 0 && isManager">
                <span class="alert-icon">🔍</span>
                <div class="alert-content">
                  <div class="alert-title">待复核工单</div>
                  <div class="alert-desc">{{ stats.pending_review_count }} 条工单等待您复核</div>
                </div>
                <button class="alert-btn" (click)="goToWorkOrders('待复核')">去复核</button>
              </div>
              <div class="alert-empty" *ngIf="!hasAlerts">
                <span class="empty-icon">🎉</span>
                <p>当前没有待处理事项</p>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div class="panel">
        <div class="panel-header">
          <h3>📋 快速操作</h3>
        </div>
        <div class="panel-body">
          <div class="quick-actions">
            <button class="action-btn" *ngIf="isAdvisor" (click)="createWorkOrder()">
              <span class="action-icon">➕</span>
              <span class="action-text">新建工单</span>
            </button>
            <button class="action-btn" (click)="goToWorkOrders()">
              <span class="action-icon">📋</span>
              <span class="action-text">查看工单列表</span>
            </button>
            <button class="action-btn" (click)="goToAppeals()">
              <span class="action-icon">⚖️</span>
              <span class="action-text">申诉管理</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  `,
  styles: [`
    .dashboard { max-width: 1400px; margin: 0 auto; }
    .page-header { margin-bottom: 24px; }
    .page-title { font-size: 24px; color: #1e293b; margin: 0 0 4px 0; }
    .page-subtitle { color: #64748b; margin: 0; font-size: 14px; }
    .stats-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 16px; margin-bottom: 24px; }
    .stat-card { background: white; border-radius: 12px; padding: 20px; display: flex; align-items: center; gap: 16px; box-shadow: 0 1px 3px rgba(0,0,0,0.1); transition: transform 0.2s; }
    .stat-card:hover { transform: translateY(-2px); box-shadow: 0 4px 12px rgba(0,0,0,0.15); }
    .stat-icon { font-size: 40px; }
    .stat-value { font-size: 28px; font-weight: 700; color: #1e293b; line-height: 1; }
    .stat-label { font-size: 13px; color: #64748b; margin-top: 4px; }
    .stat-total { border-left: 4px solid #3b82f6; }
    .stat-draft { border-left: 4px solid #f59e0b; }
    .stat-pending { border-left: 4px solid #8b5cf6; }
    .stat-archived { border-left: 4px solid #10b981; }
    .section-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; margin-bottom: 24px; }
    @media (max-width: 900px) { .section-grid { grid-template-columns: 1fr; } }
    .panel { background: white; border-radius: 12px; box-shadow: 0 1px 3px rgba(0,0,0,0.1); overflow: hidden; }
    .panel-header { padding: 16px 20px; border-bottom: 1px solid #e2e8f0; }
    .panel-header h3 { margin: 0; font-size: 16px; color: #1e293b; }
    .panel-body { padding: 20px; }
    .abnormal-summary { display: flex; flex-direction: column; gap: 16px; }
    .abnormal-item { display: flex; align-items: center; gap: 12px; }
    .abnormal-label { width: 80px; font-size: 13px; color: #475569; }
    .abnormal-bar { flex: 1; height: 8px; background: #f1f5f9; border-radius: 4px; overflow: hidden; }
    .abnormal-fill { height: 100%; border-radius: 4px; transition: width 0.5s ease; }
    .abnormal-count { width: 40px; text-align: right; font-size: 13px; font-weight: 600; color: #1e293b; }
    .bg-normal { background: #10b981; }
    .bg-shortage { background: #f59e0b; }
    .bg-overtime { background: #ef4444; }
    .bg-correction { background: #8b5cf6; }
    .bg-conflict { background: #ec4899; }
    .alert-list { display: flex; flex-direction: column; gap: 12px; }
    .alert-item { display: flex; align-items: center; gap: 12px; padding: 16px; background: #f8fafc; border-radius: 8px; }
    .alert-icon { font-size: 24px; }
    .alert-content { flex: 1; }
    .alert-title { font-size: 14px; font-weight: 600; color: #1e293b; margin-bottom: 2px; }
    .alert-desc { font-size: 12px; color: #64748b; }
    .alert-btn { background: #3b82f6; color: white; border: none; padding: 6px 14px; border-radius: 6px; font-size: 12px; cursor: pointer; }
    .alert-btn:hover { background: #2563eb; }
    .alert-empty { text-align: center; padding: 32px 0; color: #94a3b8; }
    .empty-icon { font-size: 40px; display: block; margin-bottom: 8px; }
    .quick-actions { display: flex; gap: 12px; flex-wrap: wrap; }
    .action-btn { display: flex; align-items: center; gap: 8px; padding: 14px 24px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; cursor: pointer; font-size: 14px; color: #334155; transition: all 0.2s; }
    .action-btn:hover { background: #3b82f6; color: white; border-color: #3b82f6; }
    .action-icon { font-size: 18px; }
  `]
})
export class DashboardComponent implements OnInit {
  stats: Statistics | null = null;
  loading = true;

  get isAdvisor() {
    return this.authService.currentUser?.role === Role.SERVICE_ADVISOR;
  }

  get isTechnician() {
    return this.authService.currentUser?.role === Role.TECHNICIAN;
  }

  get isManager() {
    return this.authService.currentUser?.role === Role.SERVICE_MANAGER;
  }

  get roleLabel() {
    const roleMap: Record<Role, string> = {
      [Role.SERVICE_ADVISOR]: '服务顾问',
      [Role.TECHNICIAN]: '维修技师',
      [Role.SERVICE_MANAGER]: '售后经理'
    };
    return this.authService.currentUser?.role ? roleMap[this.authService.currentUser.role] : '';
  }

  get normalPercent() {
    if (!this.stats || this.stats.total_orders === 0) return 0;
    return (this.stats.normal_count / this.stats.total_orders) * 100;
  }

  get hasAlerts() {
    if (!this.stats) return false;
    if (this.stats.pending_appeals_count > 0) return true;
    if (this.isManager && this.stats.pending_review_count > 0) return true;
    if (!this.isManager && this.stats.draft_count > 0) return true;
    return false;
  }

  getPercent(count: number) {
    if (!this.stats || this.stats.total_orders === 0) return 0;
    return (count / this.stats.total_orders) * 100;
  }

  constructor(
    private apiService: ApiService,
    private authService: AuthService,
    private router: Router
  ) {}

  ngOnInit() {
    this.loadStatistics();
  }

  loadStatistics() {
    this.apiService.getStatistics().subscribe({
      next: (data) => {
        this.stats = data;
        this.loading = false;
      },
      error: () => {
        this.loading = false;
      }
    });
  }

  goToWorkOrders(status?: string) {
    const queryParams = status ? { status } : {};
    this.router.navigate(['/work-orders'], { queryParams });
  }

  goToAppeals() {
    this.router.navigate(['/appeals']);
  }

  createWorkOrder() {
    this.router.navigate(['/work-orders/new']);
  }
}
