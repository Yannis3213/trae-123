import { Component, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { OrderService, OrderQuery } from '../../services/order.service';
import { AuthService } from '../../services/auth.service';
import { ShippingOrder, Statistics, UserRole } from '../../models';

@Component({
  selector: 'app-order-list',
  template: `
    <div class="page">
      <div class="stat-grid">
        <div class="stat-card">
          <div class="label">运输订单总数</div>
          <div class="value">{{ stats?.total || 0 }}</div>
        </div>
        <div class="stat-card draft">
          <div class="label">草稿状态</div>
          <div class="value">{{ stats?.draftCount || 0 }}</div>
        </div>
        <div class="stat-card pending">
          <div class="label">待复核</div>
          <div class="value">{{ stats?.pendingCount || 0 }}</div>
        </div>
        <div class="stat-card archived">
          <div class="label">已归档</div>
          <div class="value">{{ stats?.archivedCount || 0 }}</div>
        </div>
        <div class="stat-card today">
          <div class="label">今日新建</div>
          <div class="value">{{ stats?.todayNew || 0 }}</div>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <h2 class="card-title">🔍 运输订单筛选</h2>
          <div class="actions">
            <button class="btn btn-default btn-sm" (click)="resetFilters()">重置</button>
            <button class="btn btn-primary btn-sm" (click)="doSearch()">查询</button>
          </div>
        </div>
        <div class="card-body">
          <div class="form-row form-row-4">
            <div class="form-group">
              <label>订单状态</label>
              <select [(ngModel)]="q.status">
                <option value="">全部状态</option>
                <option value="草稿">草稿</option>
                <option value="待复核">待复核</option>
                <option value="已归档">已归档</option>
              </select>
            </div>
            <div class="form-group">
              <label>关键词（单号/客户/货物）</label>
              <input [(ngModel)]="q.keyword" placeholder="请输入关键词" />
            </div>
            <div class="form-group">
              <label>客户名称</label>
              <input [(ngModel)]="q.customerName" placeholder="请输入客户名称" />
            </div>
            <div class="form-group">
              <label>当前处理人</label>
              <input [(ngModel)]="q.handler" placeholder="处理人账号" />
            </div>
          </div>
          <div class="form-row form-row-4">
            <div class="form-group">
              <label>下单日期起</label>
              <input type="date" [(ngModel)]="q.startDate" />
            </div>
            <div class="form-group">
              <label>下单日期止</label>
              <input type="date" [(ngModel)]="q.endDate" />
            </div>
          </div>
        </div>
      </div>

      <div class="card" style="margin-top:16px;">
        <div class="card-header">
          <h2 class="card-title">📋 运输订单列表（共 {{ total }} 条）</h2>
          <div class="actions">
            <button *ngIf="selectedIds.length > 0"
                    class="btn btn-warning btn-sm" (click)="confirmBatch()">
              批量操作（已选 {{ selectedIds.length }}）
            </button>
            <button class="btn btn-info btn-sm" (click)="exportCurrent()">导出当前结果</button>
            <button *ngIf="selectedIds.length > 0"
                    class="btn btn-success btn-sm" (click)="exportSelected()">
              导出选中（{{ selectedIds.length }}）
            </button>
            <button *ngIf="isCs" class="btn btn-primary btn-sm" routerLink="/create">
              ➕ 新建运输委托
            </button>
          </div>
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th style="width:40px;">
                  <input type="checkbox" [checked]="isAllSelected" (change)="toggleAll($event)"/>
                </th>
                <th>运输订单号</th>
                <th>下单日期</th>
                <th>客户名称</th>
                <th>货物名称</th>
                <th>件数</th>
                <th>发货地 → 收货地</th>
                <th>运费</th>
                <th>车牌号</th>
                <th>签收状态</th>
                <th>状态</th>
                <th>版本</th>
                <th>当前处理人</th>
                <th style="width:180px;">操作</th>
              </tr>
            </thead>
            <tbody>
              <tr *ngFor="let o of list">
                <td class="center">
                  <input type="checkbox" [checked]="selectedIds.includes(o.id)"
                         (change)="toggleSelect(o.id, $event)" [disabled]="o.isSupplement"/>
                </td>
                <td>
                  <a style="font-weight:600;" (click)="goDetail(o.id)">{{ o.orderNo }}</a>
                  <span *ngIf="o.isSupplement" class="tag tag-supplement" style="margin-left:4px;">补录</span>
                </td>
                <td>{{ o.orderDate }}</td>
                <td>{{ o.customerName }}</td>
                <td>{{ o.goodsName }}</td>
                <td class="num">{{ o.goodsQuantity }}</td>
                <td style="max-width:280px; white-space:normal;">
                  <div style="font-size:12px;">
                    <div>📤 {{ shortAddr(o.shipFrom) }}</div>
                    <div style="margin-top:2px;">📥 {{ shortAddr(o.shipTo) }}</div>
                  </div>
                </td>
                <td class="num" style="color:#dc2626; font-weight:500;">{{ o.freightFee }}</td>
                <td>{{ o.vehiclePlate || '—' }}</td>
                <td>{{ o.signStatus || '未签收' }}</td>
                <td>
                  <span class="tag" [ngClass]="tagClass(o.currentStatus)">{{ o.currentStatus }}</span>
                </td>
                <td class="center"><span class="badge">v{{ o.version }}</span></td>
                <td>{{ o.currentHandler }}</td>
                <td>
                  <div class="actions">
                    <button class="btn btn-default btn-sm" (click)="goDetail(o.id)">详情</button>
                    <ng-container *ngIf="!o.isSupplement">
                      <button *ngIf="canSubmitReview(o)" class="btn btn-info btn-sm"
                              (click)="quickAction(o, 'submit_review', '提交复核')">提交复核</button>
                      <button *ngIf="canSubmitArchive(o)" class="btn btn-warning btn-sm"
                              (click)="quickAction(o, 'submit_archive', '调度提交复核归档')">提交归档</button>
                      <button *ngIf="canConfirmArchive(o)" class="btn btn-success btn-sm"
                              (click)="quickAction(o, 'confirm_archive', '运营确认归档')">确认归档</button>
                    </ng-container>
                  </div>
                </td>
              </tr>
              <tr *ngIf="!list.length">
                <td colspan="14" class="center" style="padding:40px; color:#9ca3af;">暂无数据</td>
              </tr>
            </tbody>
          </table>
        </div>
        <div class="pagination">
          <span class="page-info">共 {{ total }} 条 · 第 {{ page }} / {{ totalPages }} 页</span>
          <button (click)="goPage(1)" [disabled]="page === 1">首页</button>
          <button (click)="goPage(page - 1)" [disabled]="page === 1">上一页</button>
          <ng-container *ngFor="let p of pageList">
            <button *ngIf="p !== '...'" (click)="goPage(p)" [class.active]="p === page">{{ p }}</button>
            <span *ngIf="p === '...'" style="padding:0 4px;">...</span>
          </ng-container>
          <button (click)="goPage(page + 1)" [disabled]="page >= totalPages">下一页</button>
          <button (click)="goPage(totalPages)" [disabled]="page >= totalPages">末页</button>
        </div>
      </div>

      <div *ngIf="showBatchModal" class="modal-mask" (click.self)="showBatchModal = false">
        <div class="modal modal-sm">
          <div class="modal-header">
            <h3 class="modal-title">批量操作（{{ selectedIds.length }} 条）</h3>
            <button class="modal-close" (click)="showBatchModal = false">×</button>
          </div>
          <div class="modal-body">
            <div *ngIf="batchMsg" class="alert" [ngClass]="batchSuccess ? 'alert-success' : 'alert-error'">
              {{ batchMsg }}
            </div>
            <div class="form-group" style="margin-bottom:16px;">
              <label>批量操作类型</label>
              <select [(ngModel)]="batchAction">
                <option value="batch_submit_review" *ngIf="isCs || isDispatcher">批量提交复核（仅草稿状态）</option>
                <option value="batch_confirm_archive" *ngIf="isOpMgr">批量确认归档（仅待复核状态）</option>
              </select>
            </div>
            <div class="form-group">
              <label>批量操作备注（审计记录）</label>
              <textarea rows="3" [(ngModel)]="batchRemark" placeholder="请输入操作备注（可选）"></textarea>
            </div>
          </div>
          <div class="modal-footer">
            <button class="btn btn-default" (click)="showBatchModal = false">取消</button>
            <button class="btn btn-primary" (click)="executeBatch()" [disabled]="!batchAction || batchLoading">
              {{ batchLoading ? '处理中...' : '确认执行' }}
            </button>
          </div>
        </div>
      </div>
    </div>
  `,
  styles: [`
    .page { min-width: 1100px; }
    a { cursor: pointer; color: #2563eb; }
    a:hover { text-decoration: underline; }
  `]
})
export class OrderListComponent implements OnInit {
  q: OrderQuery = { page: 1, pageSize: 20, status: '', keyword: '', customerName: '', startDate: '', endDate: '', handler: '' };
  list: ShippingOrder[] = [];
  total = 0;
  page = 1;
  pageSize = 20;
  selectedIds: number[] = [];
  stats: Statistics | null = null;

  showBatchModal = false;
  batchAction = '';
  batchRemark = '';
  batchLoading = false;
  batchMsg = '';
  batchSuccess = false;

  constructor(
    private orderSvc: OrderService,
    private authSvc: AuthService,
    private router: Router,
  ) {}

  get role(): UserRole { return this.authSvc.getRole() as UserRole; }
  get isCs() { return this.role === 'customer_service'; }
  get isDispatcher() { return this.role === 'dispatcher'; }
  get isOpMgr() { return this.role === 'operations_manager'; }

  get totalPages() { return Math.max(1, Math.ceil(this.total / this.pageSize)); }
  get isAllSelected() { return this.list.length > 0 && this.list.every(o => this.selectedIds.includes(o.id) || o.isSupplement); }

  get pageList(): (number | string)[] {
    const tp = this.totalPages, p = this.page;
    const res: (number | string)[] = [];
    const range = [1, 2, tp - 1, tp, p - 1, p, p + 1];
    const set = new Set(range.filter(n => n >= 1 && n <= tp));
    const arr = Array.from(set).sort((a, b) => a - b);
    let prev = 0;
    for (const n of arr) {
      if (prev && n - prev > 1) res.push('...');
      res.push(n);
      prev = n;
    }
    return res;
  }

  ngOnInit() {
    this.loadStats();
    this.loadList();
  }

  tagClass(s: string) {
    if (s === '草稿') return 'tag-draft';
    if (s === '待复核') return 'tag-pending';
    if (s === '已归档') return 'tag-archived';
    return '';
  }

  shortAddr(s: string) {
    if (!s) return '—';
    return s.length > 18 ? s.slice(0, 18) + '…' : s;
  }

  canSubmitReview(o: ShippingOrder) {
    return (this.isCs || this.isDispatcher) && o.currentStatus === '草稿';
  }
  canSubmitArchive(o: ShippingOrder) {
    return this.isDispatcher && (o.currentStatus === '草稿' || o.currentStatus === '待复核');
  }
  canConfirmArchive(o: ShippingOrder) {
    return this.isOpMgr && o.currentStatus === '待复核';
  }

  loadStats() {
    this.orderSvc.getStatistics().subscribe(r => this.stats = r);
  }

  loadList() {
    this.q.page = this.page;
    this.q.pageSize = this.pageSize;
    this.orderSvc.listOrders(this.q).subscribe(r => {
      this.list = r.list;
      this.total = r.total;
    });
  }

  doSearch() { this.page = 1; this.loadList(); this.loadStats(); }
  resetFilters() {
    this.q = { page: 1, pageSize: 20, status: '', keyword: '', customerName: '', startDate: '', endDate: '', handler: '' };
    this.doSearch();
  }
  goPage(p: number) {
    if (p < 1 || p > this.totalPages) return;
    this.page = p; this.loadList();
  }

  toggleSelect(id: number, e: any) {
    if (e.target.checked) {
      if (!this.selectedIds.includes(id)) this.selectedIds.push(id);
    } else {
      this.selectedIds = this.selectedIds.filter(x => x !== id);
    }
  }
  toggleAll(e: any) {
    if (e.target.checked) {
      this.selectedIds = this.list.filter(o => !o.isSupplement).map(o => o.id);
    } else {
      this.selectedIds = [];
    }
  }

  goDetail(id: number) {
    this.router.navigate(['/orders', id]);
  }

  quickAction(o: ShippingOrder, action: string, name: string) {
    if (!confirm(`确定对运输订单 ${o.orderNo} 执行「${name}」？`)) return;
    this.orderSvc.changeStatus(o.id, { action, auditRemark: '' }).subscribe({
      next: () => { alert('操作成功'); this.loadList(); this.loadStats(); },
      error: (e) => alert(e.error?.error || '操作失败')
    });
  }

  confirmBatch() {
    this.batchMsg = '';
    this.batchAction = this.isOpMgr ? 'batch_confirm_archive' : 'batch_submit_review';
    this.showBatchModal = true;
  }
  executeBatch() {
    if (!this.batchAction || this.selectedIds.length === 0) return;
    this.batchLoading = true;
    this.batchMsg = '';
    this.orderSvc.batchOperation({ orderIds: this.selectedIds, action: this.batchAction, auditRemark: this.batchRemark }).subscribe({
      next: (r) => {
        this.batchLoading = false;
        this.batchSuccess = true;
        this.batchMsg = `批量操作完成：总计 ${r.totalCount} 条，成功 ${r.successCount} 条，失败 ${r.failCount} 条（批次号：${r.batchNo}）`;
        this.selectedIds = [];
        this.loadList();
        this.loadStats();
        setTimeout(() => { this.showBatchModal = false; this.batchMsg = ''; }, 2500);
      },
      error: (e) => {
        this.batchLoading = false;
        this.batchSuccess = false;
        this.batchMsg = e.error?.error || '批量操作失败';
      }
    });
  }

  exportCurrent() {
    this.orderSvc.exportCSV(this.q).subscribe(res => this.download(res));
  }
  exportSelected() {
    this.orderSvc.exportCSV({}, this.selectedIds).subscribe(res => this.download(res));
  }

  private download(res: any) {
    const blob = res.body;
    const cd = res.headers.get('Content-Disposition') || '';
    const match = cd.match(/filename=(.+)/);
    const name = match ? match[1] : `运输订单_${Date.now()}.csv`;
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = name;
    link.click();
    URL.revokeObjectURL(link.href);
  }
}
