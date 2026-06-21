import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, ActivatedRoute } from '@angular/router';
import { ApiService } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import {
  WorkOrder, WorkOrderStatus, Priority, AbnormalType,
  Role, User
} from '../../core/models';

@Component({
  selector: 'app-work-order-list',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="work-order-list">
      <div class="page-header">
        <div class="header-left">
          <h2 class="page-title">📋 维修工单列表</h2>
          <p class="page-subtitle">共 {{ total }} 条工单记录</p>
        </div>
        <div class="header-right">
          <button class="btn btn-primary" *ngIf="isAdvisor" (click)="createWorkOrder()">
            ➕ 新建工单
          </button>
        </div>
      </div>

      <div class="filter-panel">
        <div class="filter-row">
          <div class="filter-group">
            <label>搜索</label>
            <input
              type="text"
              [(ngModel)]="filters.keyword"
              (input)="onFilterChange()"
              placeholder="车牌号/客户名/工单号"
              class="filter-input"
            />
          </div>
          <div class="filter-group">
            <label>状态</label>
            <select [(ngModel)]="filters.status" (change)="onFilterChange()" class="filter-select">
              <option value="">全部状态</option>
              <option [value]="WorkOrderStatus.DRAFT">草稿</option>
              <option [value]="WorkOrderStatus.PENDING_REVIEW">待复核</option>
              <option [value]="WorkOrderStatus.ARCHIVED">已归档</option>
            </select>
          </div>
          <div class="filter-group">
            <label>优先级</label>
            <select [(ngModel)]="filters.priority" (change)="onFilterChange()" class="filter-select">
              <option value="">全部优先级</option>
              <option [value]="Priority.LOW">低</option>
              <option [value]="Priority.MEDIUM">中</option>
              <option [value]="Priority.HIGH">高</option>
              <option [value]="Priority.URGENT">紧急</option>
            </select>
          </div>
          <div class="filter-group">
            <label>异常类型</label>
            <select [(ngModel)]="filters.abnormal_type" (change)="onFilterChange()" class="filter-select">
              <option value="">全部类型</option>
              <option [value]="AbnormalType.NORMAL">顺利办结</option>
              <option [value]="AbnormalType.MATERIAL_SHORTAGE">缺料</option>
              <option [value]="AbnormalType.OVERTIME">超时</option>
              <option [value]="AbnormalType.RETURN_FOR_CORRECTION">退回补正</option>
              <option [value]="AbnormalType.STATUS_CONFLICT">状态冲突</option>
            </select>
          </div>
          <div class="filter-group" *ngIf="isManager">
            <label>责任人</label>
            <select [(ngModel)]="filters.assigned_to_id" (change)="onFilterChange()" class="filter-select">
              <option [value]="null">全部责任人</option>
              <option *ngFor="let tech of technicians" [value]="tech.id">{{ tech.full_name }}</option>
            </select>
          </div>
          <div class="filter-group">
            <label>截止日期</label>
            <input
              type="date"
              [(ngModel)]="filters.deadline_from"
              (change)="onFilterChange()"
              class="filter-input"
            />
          </div>
          <div class="filter-group">
            <label>至</label>
            <input
              type="date"
              [(ngModel)]="filters.deadline_to"
              (change)="onFilterChange()"
              class="filter-input"
            />
          </div>
          <div class="filter-group">
            <label>&nbsp;</label>
            <button class="btn btn-outline" (click)="resetFilters()">重置</button>
          </div>
        </div>
      </div>

      <div class="queue-tabs">
        <div class="queue-tab" [class.active]="queueFilter === 'all'" (click)="setQueueFilter('all')">
          全部工单
          <span class="queue-count">{{ total }}</span>
        </div>
        <div class="queue-tab" [class.active]="queueFilter === 'draft'" (click)="setQueueFilter('draft')">
          <span class="queue-dot draft"></span>
          草稿队列
          <span class="queue-count">{{ draftCount }}</span>
        </div>
        <div class="queue-tab" [class.active]="queueFilter === 'pending'" (click)="setQueueFilter('pending')">
          <span class="queue-dot pending"></span>
          待复核队列
          <span class="queue-count">{{ pendingCount }}</span>
        </div>
        <div class="queue-tab" [class.active]="queueFilter === 'archived'" (click)="setQueueFilter('archived')">
          <span class="queue-dot archived"></span>
          已归档队列
          <span class="queue-count">{{ archivedCount }}</span>
        </div>
      </div>

      <div class="table-container">
        <table class="work-order-table">
          <thead>
            <tr>
              <th>工单号</th>
              <th>车牌号</th>
              <th>车型</th>
              <th>客户</th>
              <th>优先级</th>
              <th>状态</th>
              <th>异常类型</th>
              <th>责任人</th>
              <th>截止时间</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            <tr *ngFor="let order of workOrders" (click)="viewDetail(order.id)" class="table-row">
              <td><span class="order-no">{{ order.order_no }}</span></td>
              <td><span class="plate-no">{{ order.plate_number }}</span></td>
              <td>{{ order.vehicle_model }}</td>
              <td>{{ order.customer_name }}</td>
              <td>
                <span class="priority-badge" [class]="'priority-' + getPriorityKey(order.priority)">
                  {{ order.priority }}
                </span>
              </td>
              <td>
                <span class="status-badge" [class]="'status-' + getStatusKey(order.status)">
                  {{ order.status }}
                </span>
              </td>
              <td>
                <span class="abnormal-badge" [class]="'abnormal-' + getAbnormalKey(order.abnormal_type)">
                  {{ order.abnormal_type }}
                </span>
              </td>
              <td>{{ order.assigned_to?.full_name || '-' }}</td>
              <td>
                <span [class.overdue]="isOverdue(order)">
                  {{ formatDate(order.deadline) }}
                </span>
              </td>
              <td>
                <button class="btn-link" (click)="$event.stopPropagation(); viewDetail(order.id)">
                  查看详情
                </button>
              </td>
            </tr>
            <tr *ngIf="workOrders.length === 0">
              <td colspan="10" class="empty-state">
                <span class="empty-icon">📭</span>
                <p>暂无工单数据</p>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <div class="pagination" *ngIf="totalPages > 1">
        <button class="page-btn" (click)="changePage(page - 1)" [disabled]="page === 1">上一页</button>
        <span class="page-info">第 {{ page }} / {{ totalPages }} 页</span>
        <button class="page-btn" (click)="changePage(page + 1)" [disabled]="page === totalPages">下一页</button>
      </div>
    </div>
  `,
  styles: [`
    .work-order-list { max-width: 1600px; margin: 0 auto; }
    .page-header { display: flex; justify-content: space-between; align-items: flex-end; margin-bottom: 20px; }
    .page-title { font-size: 24px; color: #1e293b; margin: 0 0 4px 0; }
    .page-subtitle { color: #64748b; margin: 0; font-size: 14px; }
    .btn { padding: 10px 20px; border-radius: 8px; font-size: 14px; font-weight: 500; cursor: pointer; border: none; transition: all 0.2s; }
    .btn-primary { background: linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%); color: white; }
    .btn-primary:hover { transform: translateY(-1px); box-shadow: 0 4px 12px rgba(37,99,235,0.4); }
    .btn-outline { background: white; color: #64748b; border: 1px solid #cbd5e1; }
    .btn-outline:hover { border-color: #3b82f6; color: #3b82f6; }
    .btn-link { background: none; border: none; color: #3b82f6; cursor: pointer; font-size: 13px; padding: 4px 8px; }
    .btn-link:hover { text-decoration: underline; }
    .filter-panel { background: white; border-radius: 12px; padding: 20px; margin-bottom: 16px; box-shadow: 0 1px 3px rgba(0,0,0,0.1); }
    .filter-row { display: flex; flex-wrap: wrap; gap: 16px; align-items: flex-end; }
    .filter-group { display: flex; flex-direction: column; gap: 6px; }
    .filter-group label { font-size: 12px; color: #64748b; font-weight: 500; }
    .filter-input, .filter-select { padding: 8px 12px; border: 1px solid #cbd5e1; border-radius: 6px; font-size: 13px; min-width: 140px; }
    .filter-input:focus, .filter-select:focus { outline: none; border-color: #3b82f6; box-shadow: 0 0 0 3px rgba(59,130,246,0.1); }
    .queue-tabs { display: flex; gap: 8px; margin-bottom: 16px; flex-wrap: wrap; }
    .queue-tab { display: flex; align-items: center; gap: 8px; padding: 10px 20px; background: white; border: 1px solid #e2e8f0; border-radius: 8px; cursor: pointer; font-size: 13px; color: #64748b; transition: all 0.2s; }
    .queue-tab:hover { border-color: #3b82f6; color: #3b82f6; }
    .queue-tab.active { background: #3b82f6; border-color: #3b82f6; color: white; }
    .queue-dot { width: 8px; height: 8px; border-radius: 50%; }
    .queue-dot.draft { background: #f59e0b; }
    .queue-dot.pending { background: #8b5cf6; }
    .queue-dot.archived { background: #10b981; }
    .queue-count { background: rgba(0,0,0,0.1); padding: 2px 8px; border-radius: 10px; font-size: 11px; }
    .table-container { background: white; border-radius: 12px; overflow: hidden; box-shadow: 0 1px 3px rgba(0,0,0,0.1); }
    .work-order-table { width: 100%; border-collapse: collapse; }
    .work-order-table th { background: #f8fafc; padding: 14px 16px; text-align: left; font-size: 12px; font-weight: 600; color: #64748b; text-transform: uppercase; letter-spacing: 0.5px; }
    .work-order-table td { padding: 14px 16px; border-top: 1px solid #f1f5f9; font-size: 13px; color: #334155; }
    .table-row { cursor: pointer; transition: background 0.15s; }
    .table-row:hover { background: #f8fafc; }
    .order-no { font-family: 'SF Mono', Monaco, monospace; color: #3b82f6; font-weight: 500; }
    .plate-no { background: #fef3c7; color: #92400e; padding: 2px 8px; border-radius: 4px; font-weight: 500; }
    .priority-badge, .status-badge, .abnormal-badge { padding: 4px 10px; border-radius: 20px; font-size: 11px; font-weight: 500; }
    .priority-LOW { background: #dcfce7; color: #15803d; }
    .priority-MEDIUM { background: #dbeafe; color: #1d4ed8; }
    .priority-HIGH { background: #fed7aa; color: #c2410c; }
    .priority-URGENT { background: #fee2e2; color: #b91c1c; }
    .status-草稿 { background: #fef3c7; color: #92400e; }
    .status-待复核 { background: #ede9fe; color: #6d28d9; }
    .status-已归档 { background: #dcfce7; color: #15803d; }
    .abnormal-顺利办结 { background: #dcfce7; color: #15803d; }
    .abnormal-缺料 { background: #fef3c7; color: #92400e; }
    .abnormal-超时 { background: #fee2e2; color: #b91c1c; }
    .abnormal-退回补正 { background: #ede9fe; color: #6d28d9; }
    .abnormal-状态冲突 { background: #fce7f3; color: #be185d; }
    .overdue { color: #dc2626; font-weight: 500; }
    .empty-state { text-align: center; padding: 48px 0; color: #94a3b8; }
    .empty-icon { font-size: 48px; display: block; margin-bottom: 12px; }
    .pagination { display: flex; justify-content: center; align-items: center; gap: 16px; margin-top: 20px; }
    .page-btn { padding: 8px 16px; background: white; border: 1px solid #cbd5e1; border-radius: 6px; font-size: 13px; cursor: pointer; color: #334155; }
    .page-btn:disabled { opacity: 0.5; cursor: not-allowed; }
    .page-btn:hover:not(:disabled) { border-color: #3b82f6; color: #3b82f6; }
    .page-info { font-size: 13px; color: #64748b; }
  `]
})
export class WorkOrderListComponent implements OnInit {
  WorkOrderStatus = WorkOrderStatus;
  Priority = Priority;
  AbnormalType = AbnormalType;

  workOrders: WorkOrder[] = [];
  technicians: User[] = [];
  total = 0;
  page = 1;
  pageSize = 20;
  loading = true;

  draftCount = 0;
  pendingCount = 0;
  archivedCount = 0;

  queueFilter = 'all';

  filters = {
    keyword: '',
    status: '' as string | null,
    priority: '' as string | null,
    abnormal_type: '' as string | null,
    assigned_to_id: null as number | null,
    deadline_from: '',
    deadline_to: ''
  };

  get totalPages() {
    return Math.ceil(this.total / this.pageSize);
  }

  get isAdvisor() {
    return this.authService.currentUser?.role === Role.SERVICE_ADVISOR;
  }

  get isTechnician() {
    return this.authService.currentUser?.role === Role.TECHNICIAN;
  }

  get isManager() {
    return this.authService.currentUser?.role === Role.SERVICE_MANAGER;
  }

  constructor(
    private apiService: ApiService,
    private authService: AuthService,
    private router: Router,
    private route: ActivatedRoute
  ) {}

  ngOnInit() {
    this.route.queryParams.subscribe(params => {
      if (params['status']) {
        this.filters.status = params['status'];
        this.queueFilter = this.getQueueFilterFromStatus(params['status']);
      }
    });

    if (this.isManager) {
      this.loadTechnicians();
    }

    this.loadStatistics();
    this.loadWorkOrders();
  }

  getQueueFilterFromStatus(status: string): string {
    if (status === WorkOrderStatus.DRAFT) return 'draft';
    if (status === WorkOrderStatus.PENDING_REVIEW) return 'pending';
    if (status === WorkOrderStatus.ARCHIVED) return 'archived';
    return 'all';
  }

  getStatusFromQueueFilter(filter: string): WorkOrderStatus | null {
    if (filter === 'draft') return WorkOrderStatus.DRAFT;
    if (filter === 'pending') return WorkOrderStatus.PENDING_REVIEW;
    if (filter === 'archived') return WorkOrderStatus.ARCHIVED;
    return null;
  }

  setQueueFilter(filter: string) {
    this.queueFilter = filter;
    this.filters.status = this.getStatusFromQueueFilter(filter) as any;
    this.page = 1;
    this.loadWorkOrders();
  }

  loadTechnicians() {
    this.apiService.getUsers(Role.TECHNICIAN).subscribe({
      next: (users) => {
        this.technicians = users;
      }
    });
  }

  loadStatistics() {
    this.apiService.getStatistics().subscribe({
      next: (stats) => {
        this.draftCount = stats.draft_count;
        this.pendingCount = stats.pending_review_count;
        this.archivedCount = stats.archived_count;
      }
    });
  }

  onFilterChange() {
    this.page = 1;
    this.queueFilter = 'all';
    this.loadWorkOrders();
  }

  resetFilters() {
    this.filters = {
      keyword: '',
      status: null,
      priority: null,
      abnormal_type: null,
      assigned_to_id: null,
      deadline_from: '',
      deadline_to: ''
    };
    this.queueFilter = 'all';
    this.page = 1;
    this.loadWorkOrders();
  }

  loadWorkOrders() {
    this.loading = true;
    const params: any = {
      page: this.page,
      page_size: this.pageSize
    };

    if (this.filters.keyword) params.keyword = this.filters.keyword;
    if (this.filters.status) params.status = this.filters.status;
    if (this.filters.priority) params.priority = this.filters.priority;
    if (this.filters.abnormal_type) params.abnormal_type = this.filters.abnormal_type;
    if (this.filters.assigned_to_id) params.assigned_to_id = this.filters.assigned_to_id;
    if (this.filters.deadline_from) params.deadline_from = this.filters.deadline_from;
    if (this.filters.deadline_to) params.deadline_to = this.filters.deadline_to;

    this.apiService.getWorkOrders(params).subscribe({
      next: (response) => {
        this.workOrders = response.items;
        this.total = response.total;
        this.loading = false;
      },
      error: () => {
        this.loading = false;
      }
    });
  }

  changePage(newPage: number) {
    if (newPage < 1 || newPage > this.totalPages) return;
    this.page = newPage;
    this.loadWorkOrders();
  }

  viewDetail(id: number) {
    this.router.navigate(['/work-orders', id]);
  }

  createWorkOrder() {
    this.router.navigate(['/work-orders/new']);
  }

  getPriorityKey(priority: Priority): string {
    return priority as string;
  }

  getStatusKey(status: WorkOrderStatus): string {
    return status as string;
  }

  getAbnormalKey(type: AbnormalType): string {
    return type as string;
  }

  formatDate(date: Date): string {
    const d = new Date(date);
    return d.toLocaleDateString('zh-CN', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    });
  }

  isOverdue(order: WorkOrder): boolean {
    if (order.status === WorkOrderStatus.ARCHIVED) return false;
    return new Date(order.deadline) < new Date();
  }
}
