import { Component, OnInit } from '@angular/core';
import { AuditService } from '../../services/audit.service';
import { AuthService } from '../../services/auth.service';

@Component({
  selector: 'app-exception-logs',
  template: `
    <div class="page-container">
      <div class="page-header">
        <h2>异常记录</h2>
      </div>

      <div class="stats-bar">
        <div class="stat-card">
          <span class="stat-number">{{ unresolvedCount }}</span>
          <span class="stat-label">未处理异常</span>
        </div>
        <div class="stat-card warning">
          <span class="stat-number">{{ totalCount }}</span>
          <span class="stat-label">异常总数</span>
        </div>
      </div>

      <div class="filter-card">
        <div class="filter-row">
          <div class="filter-item">
            <label>单据编号</label>
            <input type="text" [(ngModel)]="orderNo" placeholder="输入单据编号" (keyup.enter)="loadLogs()">
          </div>
          <div class="filter-item">
            <label>异常类型</label>
            <select [(ngModel)]="exceptionType" (change)="loadLogs()">
              <option value="">全部</option>
              <option value="supplement_needed">需补正材料</option>
              <option value="data_conflict">数据冲突</option>
              <option value="version_conflict">版本冲突</option>
              <option value="duplicate_import">重复导入</option>
              <option value="online_offline_conflict">线上线下冲突</option>
              <option value="review_rejected">复核驳回</option>
              <option value="overdue_warning">逾期预警</option>
            </select>
          </div>
          <div class="filter-item">
            <label>处理状态</label>
            <select [(ngModel)]="resolved" (change)="loadLogs()">
              <option value="">全部</option>
              <option value="false">未处理</option>
              <option value="true">已处理</option>
            </select>
          </div>
          <div class="filter-item">
            <button class="btn btn-search" (click)="loadLogs()">查询</button>
            <button class="btn btn-reset" (click)="resetFilters()">重置</button>
          </div>
        </div>
      </div>

      <div class="list-card">
        <div class="exception-list">
          <div 
            *ngFor="let log of logs" 
            class="exception-item"
            [ngClass]="{ resolved: log.resolved }"
          >
            <div class="exception-header">
              <div class="exception-type-row">
                <span class="exception-icon">{{ getExceptionIcon(log.exception_type) }}</span>
                <span class="exception-type">{{ getExceptionTypeName(log.exception_type) }}</span>
                <span class="exception-code">{{ log.exception_code }}</span>
                <span class="exception-time">{{ log.created_at | slice:0:16 }}</span>
              </div>
              <div class="exception-status">
                <span class="status-tag" *ngIf="log.resolved">已处理</span>
                <span class="status-tag unresolved" *ngIf="!log.resolved">未处理</span>
                <button 
                  *ngIf="canResolve && !log.resolved" 
                  class="link-btn"
                  (click)="resolveException(log)"
                >处理</button>
              </div>
            </div>
            <div class="exception-message">
              {{ log.exception_message }}
            </div>
            <div class="exception-meta">
              <span>关联单据：{{ log.order_no || '-' }}</span>
              <span>操作人：{{ log.operator || '-' }}（{{ getRoleName(log.operator_role) }}）</span>
              <span>证据类型：{{ log.evidence_type || '-' }}</span>
            </div>
            <div class="exception-resolved" *ngIf="log.resolved">
              处理人：{{ log.resolved_by }} &nbsp;|&nbsp; 处理时间：{{ log.resolved_at | slice:0:16 }}
            </div>
          </div>
          <div *ngIf="logs.length === 0" class="empty-text">
            暂无异常记录
          </div>
        </div>

        <div class="pagination">
          <span class="total-text">共 {{ total }} 条记录</span>
          <div class="page-buttons">
            <button class="page-btn" [disabled]="page === 1" (click)="changePage(page - 1)">上一页</button>
            <span class="page-info">第 {{ page }} / {{ totalPages }} 页</span>
            <button class="page-btn" [disabled]="page >= totalPages" (click)="changePage(page + 1)">下一页</button>
          </div>
        </div>
      </div>
    </div>
  `,
  styles: [`
    .page-container {
      display: flex;
      flex-direction: column;
      gap: 16px;
    }
    .page-header h2 { margin: 0; font-size: 18px; }
    .stats-bar {
      display: flex;
      gap: 16px;
    }
    .stat-card {
      flex: 1;
      background: #fff;
      border-radius: 8px;
      padding: 20px;
      display: flex;
      align-items: center;
      gap: 16px;
      box-shadow: 0 1px 2px rgba(0,0,0,0.06);
      border-left: 4px solid #ff4d4f;
    }
    .stat-card.warning {
      border-left-color: #faad14;
    }
    .stat-number {
      font-size: 28px;
      font-weight: 600;
      color: #ff4d4f;
    }
    .stat-card.warning .stat-number {
      color: #faad14;
    }
    .stat-label {
      font-size: 13px;
      color: #666;
    }
    .filter-card, .list-card {
      background: #fff;
      border-radius: 8px;
      padding: 16px;
      box-shadow: 0 1px 2px rgba(0,0,0,0.06);
    }
    .filter-row {
      display: flex;
      gap: 16px;
      align-items: flex-end;
      flex-wrap: wrap;
    }
    .filter-item {
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    .filter-item label { font-size: 12px; color: #666; }
    .filter-item input, .filter-item select {
      padding: 8px 12px;
      border: 1px solid #d9d9d9;
      border-radius: 4px;
      font-size: 13px;
      min-width: 180px;
    }
    .btn {
      padding: 8px 16px;
      border-radius: 4px;
      cursor: pointer;
      font-size: 13px;
      border: none;
    }
    .btn-search { background: #1890ff; color: #fff; }
    .btn-reset { background: #f0f0f0; color: #666; }
    .exception-list {
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    .exception-item {
      padding: 16px;
      border-radius: 6px;
      border-left: 3px solid #ff4d4f;
      background: #fff1f0;
    }
    .exception-item.resolved {
      border-left-color: #52c41a;
      background: #f6ffed;
    }
    .exception-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 8px;
    }
    .exception-type-row {
      display: flex;
      align-items: center;
      gap: 10px;
    }
    .exception-icon {
      font-size: 18px;
    }
    .exception-type {
      font-weight: 500;
      font-size: 14px;
      color: #cf1322;
    }
    .exception-item.resolved .exception-type {
      color: #389e0d;
    }
    .exception-code {
      font-size: 12px;
      color: #999;
      font-family: monospace;
    }
    .exception-time {
      font-size: 12px;
      color: #999;
    }
    .exception-status {
      display: flex;
      align-items: center;
      gap: 10px;
    }
    .status-tag {
      padding: 2px 8px;
      border-radius: 10px;
      font-size: 11px;
      background: #b7eb8f;
      color: #389e0d;
    }
    .status-tag.unresolved {
      background: #ffa39e;
      color: #cf1322;
    }
    .link-btn {
      background: none;
      border: none;
      color: #1890ff;
      cursor: pointer;
      padding: 4px 8px;
      font-size: 12px;
    }
    .exception-message {
      font-size: 13px;
      color: #333;
      margin-bottom: 8px;
    }
    .exception-meta {
      display: flex;
      gap: 16px;
      font-size: 12px;
      color: #999;
      flex-wrap: wrap;
    }
    .exception-resolved {
      margin-top: 8px;
      padding-top: 8px;
      border-top: 1px dashed #b7eb8f;
      font-size: 12px;
      color: #52c41a;
    }
    .empty-text {
      text-align: center;
      color: #999;
      padding: 40px;
      font-size: 13px;
    }
    .pagination {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding-top: 16px;
      border-top: 1px solid #f0f0f0;
      margin-top: 16px;
    }
    .total-text { font-size: 13px; color: #666; }
    .page-buttons { display: flex; align-items: center; gap: 12px; }
    .page-btn {
      padding: 6px 12px;
      border: 1px solid #d9d9d9;
      background: #fff;
      border-radius: 4px;
      cursor: pointer;
      font-size: 12px;
    }
    .page-btn:disabled { opacity: 0.5; cursor: not-allowed; }
    .page-info { font-size: 13px; color: #666; }
  `]
})
export class ExceptionLogsComponent implements OnInit {
  logs: any[] = [];
  total = 0;
  page = 1;
  pageSize = 20;
  orderNo = '';
  exceptionType = '';
  resolved: string = '';
  unresolvedCount = 0;
  totalCount = 0;

  constructor(
    private auditService: AuditService,
    private authService: AuthService
  ) {}

  get totalPages(): number {
    return Math.ceil(this.total / this.pageSize) || 1;
  }

  get canResolve(): boolean {
    return this.authService.hasRole(['manager', 'supervisor']);
  }

  ngOnInit() {
    this.loadLogs();
    this.loadStats();
  }

  loadLogs() {
    const params: any = {
      page: this.page,
      pageSize: this.pageSize
    };
    if (this.orderNo) params.orderNo = this.orderNo;
    if (this.exceptionType) params.exceptionType = this.exceptionType;
    if (this.resolved !== '') params.resolved = this.resolved;

    this.auditService.getExceptionLogs(params).subscribe(res => {
      if (res.code === 200) {
        this.logs = res.data.list;
        this.total = res.data.total;
      }
    });
  }

  loadStats() {
    this.auditService.getStats().subscribe(res => {
      if (res.code === 200) {
        this.unresolvedCount = res.data.unresolvedExceptionCount;
      }
    });
  }

  resetFilters() {
    this.orderNo = '';
    this.exceptionType = '';
    this.resolved = '';
    this.page = 1;
    this.loadLogs();
  }

  changePage(page: number) {
    if (page < 1 || page > this.totalPages) return;
    this.page = page;
    this.loadLogs();
  }

  resolveException(log: any) {
    const resolution = prompt('请输入处理说明：');
    if (resolution === null) return;
    
    this.auditService.resolveException(log.id, resolution).subscribe(res => {
      if (res.code === 200) {
        alert('处理成功');
        this.loadLogs();
        this.loadStats();
      }
    });
  }

  getExceptionIcon(type: string): string {
    const map: Record<string, string> = {
      supplement_needed: '📝',
      data_conflict: '⚔️',
      version_conflict: '🔄',
      duplicate_import: '📋',
      online_offline_conflict: '🌐',
      review_rejected: '❌',
      overdue_warning: '⏰'
    };
    return map[type] || '⚠️';
  }

  getExceptionTypeName(type: string): string {
    const map: Record<string, string> = {
      supplement_needed: '需补正材料',
      data_conflict: '数据冲突',
      version_conflict: '版本冲突',
      duplicate_import: '重复导入',
      online_offline_conflict: '线上线下冲突',
      review_rejected: '复核驳回',
      overdue_warning: '逾期预警'
    };
    return map[type] || type;
  }

  getRoleName(role: string): string {
    const map: Record<string, string> = {
      registrar: '登记员',
      supervisor: '审核主管',
      manager: '复核负责人'
    };
    return map[role] || role || '-';
  }
}
