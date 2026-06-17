import { Component, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { AfterSaleService } from '../../services/after-sale.service';
import { AuthService } from '../../services/auth.service';
import { AfterSaleOrder, UserRole, BatchResultItem, BatchResult, OrderListResponse } from '../../models/order';

@Component({
  selector: 'app-order-list',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="page">
      <div class="page-header">
        <h2>售后工单列表</h2>
        <div class="header-actions" *ngIf="canCreate">
          <button class="btn btn-primary" (click)="goToCreate()">+ 新建工单</button>
        </div>
      </div>

      <div class="error-bar" *ngIf="loadError">
        <span class="error-icon">⚠</span>
        <span class="error-text">{{ loadError }}</span>
        <button class="error-close" (click)="clearError()">×</button>
      </div>

      <div class="stats-bar">
        <div class="stat-item">
          <span class="stat-label">全部工单</span>
          <span class="stat-value">{{ total }}</span>
        </div>
        <div class="stat-item warning">
          <span class="stat-label">临期工单</span>
          <span class="stat-value">{{ nearCount }}</span>
        </div>
        <div class="stat-item danger">
          <span class="stat-label">逾期工单</span>
          <span class="stat-value">{{ overdueCount }}</span>
        </div>
      </div>

      <div class="filter-bar">
        <div class="filter-item">
          <label>状态</label>
          <select [(ngModel)]="filters.status" (change)="onFilterChange()">
            <option value="">全部状态</option>
            <option *ngFor="let s of statusList" [value]="s">{{ s }}</option>
          </select>
        </div>
        <div class="filter-item">
          <label>类型</label>
          <select [(ngModel)]="filters.type" (change)="onFilterChange()">
            <option value="">全部类型</option>
            <option *ngFor="let t of typeList" [value]="t">{{ t }}</option>
          </select>
        </div>
        <div class="filter-item">
          <label>异常</label>
          <select [(ngModel)]="filters.exception" (change)="onFilterChange()">
            <option value="">全部</option>
            <option value="缺材料">缺材料</option>
            <option value="逾期">逾期</option>
            <option value="退回">退回</option>
          </select>
        </div>
        <div class="filter-item search">
          <label>搜索</label>
          <input type="text" [(ngModel)]="filters.keyword" placeholder="工单号/标题/客户/小区" (keyup.enter)="onSearch()" />
          <button class="btn-search" (click)="onSearch()">搜索</button>
        </div>
      </div>

      <div class="batch-bar" *ngIf="selectedIds.length > 0">
        <span>已选 {{ selectedIds.length }} 项</span>
        <button *ngIf="canBatchProcess" class="btn btn-primary btn-sm" (click)="batchProcess()">批量办理</button>
        <button *ngIf="canBatchReturn" class="btn btn-warning btn-sm" (click)="showReturnDialog = true">批量退回</button>
        <button class="btn btn-default btn-sm" (click)="clearSelection()">取消选择</button>
      </div>

      <div *ngIf="overdueOrders.length > 0" class="order-group">
        <div class="group-title danger">
          <span class="dot"></span>
          逾期工单 ({{ overdueOrders.length }})
        </div>
        <div class="order-table">
          <table>
            <thead>
              <tr>
                <th style="width: 40px;"><input type="checkbox" [checked]="isAllOverdueSelected()" (change)="toggleAllOverdue()" /></th>
                <th>工单号</th>
                <th>标题</th>
                <th>类型</th>
                <th>状态</th>
                <th>异常</th>
                <th>小区</th>
                <th>客户</th>
                <th>金额</th>
                <th>截止时间</th>
                <th>当前处理人</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              <tr *ngFor="let order of overdueOrders" class="danger-row">
                <td><input type="checkbox" [checked]="selectedIds.includes(order.id)" (change)="toggleSelect(order.id)" /></td>
                <td class="order-no">{{ order.order_no }}</td>
                <td>{{ order.title }}</td>
                <td><span class="tag type-tag">{{ order.type }}</span></td>
                <td><span class="tag status-tag" [class]="'status-' + order.status">{{ order.status }}</span></td>
                <td>
                  <span *ngFor="let exc of order.exception_types" class="tag exc-tag exc-{{ exc }}">{{ exc }}</span>
                </td>
                <td>{{ order.community_name }}</td>
                <td>{{ order.customer_name }}</td>
                <td>¥{{ order.amount }}</td>
                <td class="danger-text">{{ formatDate(order.deadline_at) }}</td>
                <td>{{ order.current_handler || '-' }}</td>
                <td><a class="link" (click)="goToDetail(order.id)">查看</a></td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <div *ngIf="nearOrders.length > 0" class="order-group">
        <div class="group-title warning">
          <span class="dot"></span>
          临期工单 ({{ nearOrders.length }})
        </div>
        <div class="order-table">
          <table>
            <thead>
              <tr>
                <th style="width: 40px;"><input type="checkbox" [checked]="isAllNearSelected()" (change)="toggleAllNear()" /></th>
                <th>工单号</th>
                <th>标题</th>
                <th>类型</th>
                <th>状态</th>
                <th>异常</th>
                <th>小区</th>
                <th>客户</th>
                <th>金额</th>
                <th>截止时间</th>
                <th>当前处理人</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              <tr *ngFor="let order of nearOrders" class="warning-row">
                <td><input type="checkbox" [checked]="selectedIds.includes(order.id)" (change)="toggleSelect(order.id)" /></td>
                <td class="order-no">{{ order.order_no }}</td>
                <td>{{ order.title }}</td>
                <td><span class="tag type-tag">{{ order.type }}</span></td>
                <td><span class="tag status-tag" [class]="'status-' + order.status">{{ order.status }}</span></td>
                <td>
                  <span *ngFor="let exc of order.exception_types" class="tag exc-tag exc-{{ exc }}">{{ exc }}</span>
                </td>
                <td>{{ order.community_name }}</td>
                <td>{{ order.customer_name }}</td>
                <td>¥{{ order.amount }}</td>
                <td class="warning-text">{{ formatDate(order.deadline_at) }}</td>
                <td>{{ order.current_handler || '-' }}</td>
                <td><a class="link" (click)="goToDetail(order.id)">查看</a></td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <div class="order-group">
        <div class="group-title">
          <span class="dot"></span>
          其他工单 ({{ normalOrders.length }})
        </div>
        <div class="order-table">
          <table>
            <thead>
              <tr>
                <th style="width: 40px;"><input type="checkbox" [checked]="isAllNormalSelected()" (change)="toggleAllNormal()" /></th>
                <th>工单号</th>
                <th>标题</th>
                <th>类型</th>
                <th>状态</th>
                <th>异常</th>
                <th>小区</th>
                <th>客户</th>
                <th>金额</th>
                <th>创建时间</th>
                <th>当前处理人</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              <tr *ngFor="let order of normalOrders">
                <td><input type="checkbox" [checked]="selectedIds.includes(order.id)" (change)="toggleSelect(order.id)" /></td>
                <td class="order-no">{{ order.order_no }}</td>
                <td>{{ order.title }}</td>
                <td><span class="tag type-tag">{{ order.type }}</span></td>
                <td><span class="tag status-tag" [class]="'status-' + order.status">{{ order.status }}</span></td>
                <td>
                  <span *ngFor="let exc of order.exception_types" class="tag exc-tag exc-{{ exc }}">{{ exc }}</span>
                </td>
                <td>{{ order.community_name }}</td>
                <td>{{ order.customer_name }}</td>
                <td>¥{{ order.amount }}</td>
                <td>{{ formatDate(order.created_at) }}</td>
                <td>{{ order.current_handler || '-' }}</td>
                <td><a class="link" (click)="goToDetail(order.id)">查看</a></td>
              </tr>
              <tr *ngIf="normalOrders.length === 0 && overdueOrders.length === 0 && nearOrders.length === 0">
                <td colspan="12" class="empty">暂无工单数据</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <div class="pagination">
        <span>共 {{ total }} 条</span>
        <button class="btn btn-default btn-sm" [disabled]="page === 1" (click)="prevPage()">上一页</button>
        <span class="page-num">第 {{ page }} 页</span>
        <button class="btn btn-default btn-sm" (click)="nextPage()">下一页</button>
      </div>

      <div class="dialog-mask" *ngIf="showReturnDialog" (click)="showReturnDialog = false">
        <div class="dialog" (click)="$event.stopPropagation()">
          <h3>批量退回补正</h3>
          <div class="dialog-body">
            <label>退回原因</label>
            <textarea [(ngModel)]="returnReason" rows="4" placeholder="请输入退回原因..."></textarea>
          </div>
          <div class="dialog-footer">
            <button class="btn btn-default" (click)="showReturnDialog = false">取消</button>
            <button class="btn btn-warning" (click)="batchReturn()">确认退回</button>
          </div>
        </div>
      </div>

      <div class="dialog-mask" *ngIf="showResultDialog" (click)="showResultDialog = false">
        <div class="dialog result-dialog" (click)="$event.stopPropagation()">
          <h3>批量操作结果</h3>
          <div class="result-summary">
            <div class="summary-item success">
              <span class="summary-label">成功</span>
              <span class="summary-value">{{ resultSuccessCount }}</span>
            </div>
            <div class="summary-item failed">
              <span class="summary-label">失败</span>
              <span class="summary-value">{{ resultFailedCount }}</span>
            </div>
            <div class="summary-item conflict">
              <span class="summary-label">并发冲突</span>
              <span class="summary-value">{{ resultConflictCount }}</span>
            </div>
          </div>
          <div class="dialog-body result-body">
            <div class="result-item" *ngFor="let item of batchResultDetails">
              <div class="result-item-header">
                <span class="result-order-no">{{ item.order_no || ('#' + item.id) }}</span>
                <span class="result-status" [ngClass]="item.success ? 'status-success' : (item.error_type === 'conflict' ? 'status-conflict' : 'status-failed')">
                  {{ item.success ? '成功' : (item.error_type === 'conflict' ? '并发冲突' : '失败') }}
                </span>
              </div>
              <div class="result-item-error" *ngIf="!item.success && item.error_message">
                {{ item.error_message }}
              </div>
            </div>
          </div>
          <div class="dialog-footer">
            <button class="btn btn-primary" (click)="closeResultDialog()">关闭</button>
          </div>
        </div>
      </div>
    </div>
  `,
  styles: [
    `
    .page { background: white; border-radius: 8px; padding: 20px; }
    .page-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 20px; }
    .page-header h2 { margin: 0; font-size: 20px; color: #303133; }
    .header-actions { display: flex; gap: 10px; }

    .error-bar {
      background: #fef0f0;
      border: 1px solid #fbc4c4;
      border-radius: 4px;
      padding: 10px 16px;
      margin-bottom: 16px;
      display: flex;
      align-items: center;
      gap: 10px;
      font-size: 13px;
      color: #f56c6c;
    }
    .error-icon { font-size: 16px; }
    .error-text { flex: 1; }
    .error-close {
      background: none;
      border: none;
      font-size: 18px;
      color: #f56c6c;
      cursor: pointer;
      line-height: 1;
      padding: 0 4px;
    }

    .stats-bar { display: flex; gap: 20px; margin-bottom: 20px; }
    .stat-item {
      flex: 1;
      background: #f5f7fa;
      padding: 16px 20px;
      border-radius: 6px;
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    .stat-item.warning { background: #fdf6ec; }
    .stat-item.danger { background: #fef0f0; }
    .stat-label { color: #606266; font-size: 14px; }
    .stat-value { font-size: 24px; font-weight: bold; color: #303133; }
    .stat-item.warning .stat-value { color: #e6a23c; }
    .stat-item.danger .stat-value { color: #f56c6c; }

    .filter-bar { display: flex; gap: 16px; margin-bottom: 16px; flex-wrap: wrap; align-items: flex-end; }
    .filter-item { display: flex; flex-direction: column; gap: 6px; }
    .filter-item label { font-size: 13px; color: #606266; }
    .filter-item select, .filter-item input {
      padding: 8px 10px;
      border: 1px solid #dcdfe6;
      border-radius: 4px;
      font-size: 13px;
      min-width: 140px;
    }
    .filter-item.search { flex: 1; display: flex; flex-direction: row; gap: 0; align-items: center; }
    .filter-item.search label { display: none; }
    .filter-item.search input { flex: 1; border-radius: 4px 0 0 4px; border-right: none; }
    .btn-search {
      padding: 8px 16px;
      background: #409eff;
      color: white;
      border: 1px solid #409eff;
      border-radius: 0 4px 4px 0;
      cursor: pointer;
      font-size: 13px;
    }

    .batch-bar {
      background: #ecf5ff;
      padding: 10px 16px;
      border-radius: 4px;
      margin-bottom: 16px;
      display: flex;
      gap: 10px;
      align-items: center;
      font-size: 13px;
      color: #409eff;
    }

    .order-group { margin-bottom: 24px; }
    .group-title {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 10px 0;
      font-size: 14px;
      font-weight: 500;
      color: #303133;
    }
    .group-title .dot {
      width: 4px;
      height: 16px;
      background: #409eff;
      border-radius: 2px;
    }
    .group-title.warning .dot { background: #e6a23c; }
    .group-title.warning { color: #e6a23c; }
    .group-title.danger .dot { background: #f56c6c; }
    .group-title.danger { color: #f56c6c; }

    .order-table { border: 1px solid #ebeef5; border-radius: 4px; overflow: hidden; }
    table { width: 100%; border-collapse: collapse; }
    th, td {
      padding: 12px 10px;
      text-align: left;
      font-size: 13px;
      border-bottom: 1px solid #ebeef5;
    }
    th { background: #f5f7fa; color: #606266; font-weight: 500; }
    tr:last-child td { border-bottom: none; }
    tr:hover { background: #f5f7fa; }
    .danger-row { background: #fef0f0; }
    .danger-row:hover { background: #fde2e2; }
    .warning-row { background: #fdf6ec; }
    .warning-row:hover { background: #faecd8; }

    .order-no { color: #409eff; font-family: monospace; }
    .tag {
      display: inline-block;
      padding: 2px 8px;
      border-radius: 4px;
      font-size: 12px;
    }
    .type-tag { background: #f0f9eb; color: #67c23a; }
    .status-tag { background: #f4f4f5; color: #909399; }
    .exc-tag { margin-right: 4px; }
    .exc-缺材料 { background: #fdf6ec; color: #e6a23c; }
    .exc-逾期 { background: #fef0f0; color: #f56c6c; }
    .exc-退回 { background: #fef0f0; color: #f56c6c; }
    .exc-并发冲突 { background: #fdf6ec; color: #e6a23c; }
    .status-草稿 { background: #f4f4f5; color: #909399; }
    .status-待补正 { background: #fdf6ec; color: #e6a23c; }
    .status-待办理 { background: #ecf5ff; color: #409eff; }
    .status-待复核 { background: #f0f9eb; color: #67c23a; }
    .status-已归档 { background: #f4f4f5; color: #909399; }
    .status-已退回 { background: #fef0f0; color: #f56c6c; }

    .danger-text { color: #f56c6c; font-weight: 500; }
    .warning-text { color: #e6a23c; font-weight: 500; }

    .link { color: #409eff; cursor: pointer; }
    .link:hover { text-decoration: underline; }

    .empty { text-align: center; color: #909399; padding: 40px 0 !important; }

    .pagination {
      display: flex;
      justify-content: flex-end;
      align-items: center;
      gap: 12px;
      margin-top: 16px;
      font-size: 13px;
      color: #606266;
    }
    .page-num { padding: 0 8px; }

    .btn {
      padding: 8px 16px;
      border-radius: 4px;
      cursor: pointer;
      font-size: 14px;
      border: 1px solid transparent;
    }
    .btn-sm { padding: 5px 12px; font-size: 12px; }
    .btn-primary { background: #409eff; color: white; border-color: #409eff; }
    .btn-primary:hover { background: #66b1ff; border-color: #66b1ff; }
    .btn-warning { background: #e6a23c; color: white; border-color: #e6a23c; }
    .btn-warning:hover { background: #ebb563; border-color: #ebb563; }
    .btn-default { background: white; color: #606266; border-color: #dcdfe6; }
    .btn-default:hover { color: #409eff; border-color: #c6e2ff; background: #ecf5ff; }
    .btn:disabled { opacity: 0.5; cursor: not-allowed; }

    .dialog-mask {
      position: fixed;
      top: 0; left: 0; right: 0; bottom: 0;
      background: rgba(0,0,0,0.5);
      display: flex;
      align-items: center;
      justify-content: center;
      z-index: 1000;
    }
    .dialog {
      background: white;
      border-radius: 8px;
      width: 420px;
      padding: 20px;
    }
    .dialog h3 { margin: 0 0 16px; font-size: 16px; color: #303133; }
    .dialog-body label { display: block; font-size: 13px; color: #606266; margin-bottom: 6px; }
    .dialog-body textarea {
      width: 100%;
      padding: 8px 10px;
      border: 1px solid #dcdfe6;
      border-radius: 4px;
      font-size: 13px;
      box-sizing: border-box;
      resize: vertical;
    }
    .dialog-footer {
      margin-top: 20px;
      display: flex;
      justify-content: flex-end;
      gap: 10px;
    }

    .result-dialog {
      width: 520px;
      max-height: 80vh;
      display: flex;
      flex-direction: column;
    }
    .result-summary {
      display: flex;
      gap: 12px;
      margin-bottom: 16px;
    }
    .summary-item {
      flex: 1;
      padding: 12px;
      border-radius: 6px;
      text-align: center;
    }
    .summary-item.success { background: #f0f9eb; }
    .summary-item.success .summary-value { color: #67c23a; }
    .summary-item.failed { background: #fef0f0; }
    .summary-item.failed .summary-value { color: #f56c6c; }
    .summary-item.conflict { background: #fdf6ec; }
    .summary-item.conflict .summary-value { color: #e6a23c; }
    .summary-label { display: block; font-size: 12px; color: #606266; margin-bottom: 4px; }
    .summary-value { font-size: 22px; font-weight: bold; }
    .result-body {
      flex: 1;
      overflow-y: auto;
      max-height: 400px;
    }
    .result-item {
      padding: 10px 12px;
      border-bottom: 1px solid #ebeef5;
    }
    .result-item:last-child { border-bottom: none; }
    .result-item-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    .result-order-no { font-family: monospace; color: #409eff; font-size: 13px; }
    .result-status {
      padding: 2px 8px;
      border-radius: 4px;
      font-size: 12px;
    }
    .status-success { background: #f0f9eb; color: #67c23a; }
    .status-failed { background: #fef0f0; color: #f56c6c; }
    .status-conflict { background: #fdf6ec; color: #e6a23c; }
    .result-item-error {
      margin-top: 6px;
      font-size: 12px;
      color: #909399;
      padding-left: 8px;
      border-left: 2px solid #ebeef5;
    }
    `,
  ],
})
export class OrderListComponent implements OnInit {
  orders: AfterSaleOrder[] = [];
  total = 0;
  overdueCount = 0;
  nearCount = 0;
  page = 1;
  pageSize = 20;
  loadError: string = '';

  filters = {
    status: '',
    type: '',
    keyword: '',
    exception: '',
  };

  selectedIds: number[] = [];
  showReturnDialog = false;
  returnReason = '';
  showResultDialog = false;
  batchResultDetails: BatchResultItem[] = [];
  resultSuccessCount = 0;
  resultFailedCount = 0;
  resultConflictCount = 0;

  statusList: string[] = ['草稿', '待补正', '待办理', '待复核', '已归档', '已退回'];
  typeList: string[] = ['缺货替换', '退款申请', '客服回访'];

  userRole: UserRole | null = null;

  constructor(
    private afterSaleService: AfterSaleService,
    private authService: AuthService,
    private router: Router
  ) {}

  ngOnInit(): void {
    const user = this.authService.getCurrentUser();
    this.userRole = user?.role || null;
    this.loadOrders();
  }

  clearError(): void {
    this.loadError = '';
  }

  get canCreate(): boolean {
    return this.userRole === '团长运营';
  }

  get canBatchProcess(): boolean {
    return this.userRole === '售后审核主管' || this.userRole === '社区团购平台复核负责人';
  }

  get canBatchReturn(): boolean {
    return this.userRole === '售后审核主管';
  }

  get overdueOrders(): AfterSaleOrder[] {
    return this.orders.filter((o) => o.is_overdue);
  }

  get nearOrders(): AfterSaleOrder[] {
    return this.orders.filter((o) => o.is_near_deadline && !o.is_overdue);
  }

  get normalOrders(): AfterSaleOrder[] {
    return this.orders.filter((o) => !o.is_overdue && !o.is_near_deadline);
  }

  loadOrders(): void {
    this.loadError = '';
    this.afterSaleService
      .getOrders({
        ...this.filters,
        page: this.page,
        page_size: this.pageSize,
      })
      .subscribe({
        next: (res: OrderListResponse) => {
          this.orders = res.items;
          this.total = res.total;
          this.overdueCount = res.overdue_count;
          this.nearCount = res.near_deadline_count;
        },
        error: (err: HttpErrorResponse) => {
          console.error('加载工单失败', err);
          this.orders = [];
          this.total = 0;
          this.overdueCount = 0;
          this.nearCount = 0;
          this.selectedIds = [];
          const errAny = err as unknown as { error?: { detail?: string }; message?: string };
          this.loadError = '加载工单失败：' + (errAny.error?.detail || errAny.message || '请稍后重试');
        },
      });
  }

  onFilterChange(): void {
    this.page = 1;
    this.selectedIds = [];
    this.loadOrders();
  }

  onSearch(): void {
    this.page = 1;
    this.selectedIds = [];
    this.loadOrders();
  }

  toggleSelect(id: number): void {
    const idx = this.selectedIds.indexOf(id);
    if (idx >= 0) {
      this.selectedIds.splice(idx, 1);
    } else {
      this.selectedIds.push(id);
    }
  }

  clearSelection(): void {
    this.selectedIds = [];
  }

  isAllOverdueSelected(): boolean {
    const ids = this.overdueOrders.map((o) => o.id);
    return ids.length > 0 && ids.every((id) => this.selectedIds.includes(id));
  }

  isAllNearSelected(): boolean {
    const ids = this.nearOrders.map((o) => o.id);
    return ids.length > 0 && ids.every((id) => this.selectedIds.includes(id));
  }

  isAllNormalSelected(): boolean {
    const ids = this.normalOrders.map((o) => o.id);
    return ids.length > 0 && ids.every((id) => this.selectedIds.includes(id));
  }

  toggleAllOverdue(): void {
    const ids = this.overdueOrders.map((o) => o.id);
    if (this.isAllOverdueSelected()) {
      this.selectedIds = this.selectedIds.filter((id) => !ids.includes(id));
    } else {
      ids.forEach((id) => {
        if (!this.selectedIds.includes(id)) this.selectedIds.push(id);
      });
    }
  }

  toggleAllNear(): void {
    const ids = this.nearOrders.map((o) => o.id);
    if (this.isAllNearSelected()) {
      this.selectedIds = this.selectedIds.filter((id) => !ids.includes(id));
    } else {
      ids.forEach((id) => {
        if (!this.selectedIds.includes(id)) this.selectedIds.push(id);
      });
    }
  }

  toggleAllNormal(): void {
    const ids = this.normalOrders.map((o) => o.id);
    if (this.isAllNormalSelected()) {
      this.selectedIds = this.selectedIds.filter((id) => !ids.includes(id));
    } else {
      ids.forEach((id) => {
        if (!this.selectedIds.includes(id)) this.selectedIds.push(id);
      });
    }
  }

  goToDetail(id: number): void {
    this.router.navigate(['/orders', id]);
  }

  goToCreate(): void {
    this.router.navigate(['/orders/create']);
  }

  private getSelectedItems(): Array<{ id: number; version: number }> {
    return this.selectedIds
      .map((id) => {
        const order = this.orders.find((o) => o.id === id);
        return order ? { id: order.id, version: order.version } : null;
      })
      .filter((i): i is { id: number; version: number } => i !== null);
  }

  private showBatchResult(details: BatchResultItem[]): void {
    this.batchResultDetails = details;
    this.resultSuccessCount = details.filter((d) => d.success).length;
    this.resultFailedCount = details.filter((d) => !d.success && d.error_type !== 'conflict').length;
    this.resultConflictCount = details.filter((d) => d.error_type === 'conflict').length;
    this.showResultDialog = true;
  }

  closeResultDialog(): void {
    this.showResultDialog = false;
    this.batchResultDetails = [];
  }

  batchProcess(): void {
    if (this.selectedIds.length === 0) return;
    const items = this.getSelectedItems();
    this.afterSaleService.batchProcess(items).subscribe({
      next: (res: BatchResult) => {
        this.showBatchResult(res.details);
        this.selectedIds = [];
        this.loadOrders();
      },
      error: (err: HttpErrorResponse) => {
        const errAny = err as unknown as { error?: { detail?: string }; message?: string };
        alert('批量操作失败：' + (errAny.error?.detail || errAny.message || '未知错误'));
      },
    });
  }

  batchReturn(): void {
    if (this.selectedIds.length === 0) return;
    const items = this.getSelectedItems();
    this.afterSaleService
      .batchReturn(items, { missing_reason: this.returnReason })
      .subscribe({
        next: (res: BatchResult) => {
          this.showBatchResult(res.details);
          this.showReturnDialog = false;
          this.returnReason = '';
          this.selectedIds = [];
          this.loadOrders();
        },
        error: (err: HttpErrorResponse) => {
          const errAny = err as unknown as { error?: { detail?: string }; message?: string };
          alert('批量操作失败：' + (errAny.error?.detail || errAny.message || '未知错误'));
        },
      });
  }

  prevPage(): void {
    if (this.page > 1) {
      this.page--;
      this.loadOrders();
    }
  }

  nextPage(): void {
    this.page++;
    this.loadOrders();
  }

  formatDate(dateStr: string | null): string {
    if (!dateStr) return '-';
    const d = new Date(dateStr);
    return d.toLocaleString('zh-CN', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  }
}
