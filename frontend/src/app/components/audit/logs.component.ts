import { Component, OnInit } from '@angular/core';
import { AuditService } from '../../services/audit.service';

@Component({
  selector: 'app-audit-logs',
  template: `
    <div class="page-container">
      <div class="page-header">
        <h2>审计日志</h2>
      </div>

      <div class="filter-card">
        <div class="filter-row">
          <div class="filter-item">
            <label>单据编号</label>
            <input type="text" [(ngModel)]="orderNo" placeholder="输入单据编号" (keyup.enter)="loadLogs()">
          </div>
          <div class="filter-item">
            <label>操作人</label>
            <input type="text" [(ngModel)]="operator" placeholder="输入操作人" (keyup.enter)="loadLogs()">
          </div>
          <div class="filter-item">
            <label>操作类型</label>
            <input type="text" [(ngModel)]="action" placeholder="输入操作类型" (keyup.enter)="loadLogs()">
          </div>
          <div class="filter-item">
            <button class="btn btn-search" (click)="loadLogs()">查询</button>
            <button class="btn btn-reset" (click)="resetFilters()">重置</button>
          </div>
        </div>
      </div>

      <div class="table-card">
        <table class="data-table">
          <thead>
            <tr>
              <th>时间</th>
              <th>单据编号</th>
              <th>操作类型</th>
              <th>操作人</th>
              <th>角色</th>
              <th>审计备注</th>
            </tr>
          </thead>
          <tbody>
            <tr *ngFor="let log of logs">
              <td class="time-col">{{ log.operation_time | slice:0:19 }}</td>
              <td class="order-no">{{ log.order_no || '-' }}</td>
              <td>{{ log.action }}</td>
              <td>{{ log.operator }}</td>
              <td>{{ getRoleName(log.operator_role) }}</td>
              <td class="remark-col">{{ log.audit_remark || '-' }}</td>
            </tr>
            <tr *ngIf="logs.length === 0">
              <td colspan="6" class="empty-cell">暂无数据</td>
            </tr>
          </tbody>
        </table>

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
    .filter-card, .table-card {
      background: #fff;
      border-radius: 8px;
      padding: 16px;
      box-shadow: 0 1px 2px rgba(0,0,0,0.06);
    }
    .filter-row {
      display: flex;
      gap: 16px;
      align-items: flex-end;
    }
    .filter-item {
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    .filter-item label { font-size: 12px; color: #666; }
    .filter-item input {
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
    .data-table {
      width: 100%;
      border-collapse: collapse;
    }
    .data-table th {
      background: #fafafa;
      padding: 12px;
      text-align: left;
      font-size: 13px;
      color: #666;
      border-bottom: 1px solid #f0f0f0;
    }
    .data-table td {
      padding: 12px;
      border-bottom: 1px solid #f0f0f0;
      font-size: 13px;
    }
    .time-col { font-family: monospace; color: #666; }
    .order-no { font-family: monospace; color: #1890ff; }
    .remark-col { max-width: 300px; }
    .empty-cell {
      text-align: center;
      color: #999;
      padding: 40px !important;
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
export class AuditLogsComponent implements OnInit {
  logs: any[] = [];
  total = 0;
  page = 1;
  pageSize = 20;
  orderNo = '';
  operator = '';
  action = '';

  constructor(private auditService: AuditService) {}

  get totalPages(): number {
    return Math.ceil(this.total / this.pageSize) || 1;
  }

  ngOnInit() {
    this.loadLogs();
  }

  loadLogs() {
    const params: any = {
      page: this.page,
      pageSize: this.pageSize
    };
    if (this.orderNo) params.orderNo = this.orderNo;
    if (this.operator) params.operator = this.operator;
    if (this.action) params.action = this.action;

    this.auditService.getAuditLogs(params).subscribe(res => {
      if (res.code === 200) {
        this.logs = res.data.list;
        this.total = res.data.total;
      }
    });
  }

  resetFilters() {
    this.orderNo = '';
    this.operator = '';
    this.action = '';
    this.page = 1;
    this.loadLogs();
  }

  changePage(page: number) {
    if (page < 1 || page > this.totalPages) return;
    this.page = page;
    this.loadLogs();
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
