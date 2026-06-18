import { Component, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { DeliveryOrder, DeliveryStatus, BatchProcessItem, BatchProcessResult, User } from '../../models';
import { DeliveryService, BatchProcessResponse } from '../../services/delivery.service';
import { AuthService } from '../../services/auth.service';
import { HttpErrorResponse } from '@angular/common/http';

@Component({
  selector: 'app-delivery-list',
  template: `
    <div class="page-header">
      <h2 class="page-title">配送出库单列表</h2>
      <div class="flex gap-2">
        <button class="btn-primary" *ngIf="selectedIds.length > 0 && canBatchArchive" (click)="openBatchDialog('核验完成')">批量核验完成</button>
        <button class="btn-warning" *ngIf="selectedIds.length > 0 && canBatchFail" (click)="openBatchDialog('核验失败')">批量核验失败</button>
      </div>
    </div>

    <div *ngIf="message" class="alert" [ngClass]="messageType">
      {{ message }}
    </div>

    <div class="card">
      <div class="toolbar">
        <label>
          <span class="form-label" style="display: inline; margin-right: 8px;">状态：</span>
          <select [(ngModel)]="filterStatus" (change)="loadOrders()">
            <option value="">全部</option>
            <option value="待核验">待核验</option>
            <option value="核验失败">核验失败</option>
            <option value="核验完成">核验完成</option>
          </select>
        </label>
        <label>
          <span class="form-label" style="display: inline; margin-right: 8px;">优先级：</span>
          <select [(ngModel)]="filterPriority" (change)="loadOrders()">
            <option value="">全部</option>
            <option value="高">高</option>
            <option value="中">中</option>
            <option value="低">低</option>
          </select>
        </label>
        <label>
          <span class="form-label" style="display: inline; margin-right: 8px;">当前处理人：</span>
          <select [(ngModel)]="filterHandler" (change)="loadOrders()">
            <option value="">全部</option>
            <option *ngFor="let u of users" [value]="u.realName">{{ u.realName }}</option>
          </select>
        </label>
        <span style="flex: 1;"></span>
        <span class="text-muted">共 {{ orders.length }} 条，已选 {{ selectedIds.length }} 条</span>
      </div>

      <div style="overflow-x: auto;">
        <table>
          <thead>
            <tr>
              <th class="checkbox-cell">
                <input type="checkbox" [checked]="allSelected" (change)="toggleSelectAll($event)">
              </th>
              <th>订单号</th>
              <th>门店</th>
              <th>配送日期</th>
              <th>金额</th>
              <th>状态</th>
              <th>责任人</th>
              <th>优先级</th>
              <th>截止时间</th>
              <th>当前处理人</th>
              <th>异常标签</th>
              <th>版本</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            <tr *ngFor="let order of orders">
              <td class="checkbox-cell">
                <input type="checkbox" [checked]="selectedIds.includes(order.id)"
                       [disabled]="order.status === '核验完成'"
                       (change)="toggleSelect(order.id, $event)">
              </td>
              <td><a [routerLink]="['/delivery', order.id]"><strong>{{ order.orderNo }}</strong></a></td>
              <td>{{ order.storeName }}</td>
              <td>{{ formatDate(order.deliveryDate) }}</td>
              <td>¥{{ order.totalAmount.toFixed(2) }}</td>
              <td>
                <span class="badge" [ngClass]="getStatusClass(order.status)">{{ order.status }}</span>
              </td>
              <td>{{ order.responsiblePerson }}</td>
              <td>
                <span class="badge" [ngClass]="getPriorityClass(order.priority)">{{ order.priority }}</span>
              </td>
              <td [style.color="isOverdue(order) ? '#dc2626' : ''">
                {{ formatDate(order.deadline) }}
                <span *ngIf="isOverdue(order) && order.status !== '核验完成'" class="text-sm" style="color: #dc2626;"> (已逾期)</span>
              </td>
              <td>{{ order.currentHandler || '-' }}</td>
              <td>
                <span *ngFor="let tag of order.exceptionTags" class="badge badge-tag">{{ tag }}</span>
                <span *ngIf="order.exceptionTags.length === 0" class="text-muted">-</span>
              </td>
              <td>v{{ order.version }}</td>
              <td>
                <button class="btn-primary" style="padding: 4px 12px; font-size: 12px;"
                        [routerLink]="['/delivery', order.id]">查看详情</button>
              </td>
            </tr>
            <tr *ngIf="orders.length === 0">
              <td colspan="13">
                <div class="empty-state">暂无配送出库单数据</div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <div *ngIf="showBatchDialog" class="modal-overlay" (click.self)="showBatchDialog = false">
      <div class="modal">
        <div class="modal-header">
          <h3 class="modal-title">批量{{ batchTargetStatus === '核验完成' ? '归档' : '标记失败' }} ({{ selectedIds.length }} 条)</h3>
          <button class="close-btn" (click)="showBatchDialog = false">&times;</button>
        </div>

        <div *ngIf="batchError" class="alert alert-error">{{ batchError }}</div>
        <div *ngIf="batchResult" class="card" style="margin: 0; padding: 0; box-shadow: none;">
          <p class="alert-info" style="margin-bottom: 12px;">
            处理完成：成功 {{ batchResult.success }} 条，失败 {{ batchResult.failed }} 条
          </p>
          <div *ngFor="let r of batchResult.results" style="padding: 8px 0; border-bottom: 1px solid #e5e7eb;">
            <div class="flex-between">
              <span>
                <strong>{{ r.orderNo }}</strong>
                <span *ngIf="r.success" class="badge badge-completed" style="margin-left: 8px;">成功</span>
                <span *ngIf="!r.success" class="badge badge-failed" style="margin-left: 8px;">失败</span>
              </span>
              <span *ngIf="!r.success" class="badge badge-tag" style="background: #fee2e2; color: #991b1b;">{{ r.failureType }}</span>
            </div>
            <div *ngIf="!r.success && r.errorMessage" class="text-sm text-muted" style="margin-top: 4px;">
              {{ r.errorMessage }}
            </div>
          </div>
        </div>

        <div *ngIf="!batchResult" class="form-group" style="margin-top: 16px;">
          <label class="form-label">备注（可选）</label>
          <textarea [(ngModel)]="batchRemark" style="width: 100%;" placeholder="请输入备注信息"></textarea>
          <div *ngIf="batchTargetStatus === '核验失败'" class="form-group mt-4">
            <label class="form-label">退回原因</label>
            <textarea [(ngModel)]="batchReturnReason" style="width: 100%;" placeholder="请输入退回原因"></textarea>
          </div>
          <div *ngIf="batchTargetStatus === '核验完成'" class="form-group mt-4">
            <label class="form-label">核验结果</label>
            <textarea [(ngModel)]="batchResultText" style="width: 100%;" placeholder="请输入核验结果说明"></textarea>
          </div>
        </div>

        <div class="modal-footer">
          <button class="btn-secondary" (click)="showBatchDialog = false; batchResult = null">取消</button>
          <button *ngIf="!batchResult" class="btn-primary" (click)="executeBatch()" [disabled]="batchProcessing">
            {{ batchProcessing ? '处理中...' : '确认提交' }}
          </button>
          <button *ngIf="batchResult" class="btn-primary" (click)="showBatchDialog = false; batchResult = null; loadOrders();">关闭</button>
        </div>
      </div>
    </div>
  `
})
export class DeliveryListComponent implements OnInit {
  orders: DeliveryOrder[] = [];
  users: User[] = [];
  selectedIds: string[] = [];
  filterStatus = '';
  filterPriority = '';
  filterHandler = '';
  message = '';
  messageType = '';

  showBatchDialog = false;
  batchTargetStatus: DeliveryStatus = '待核验';
  batchRemark = '';
  batchReturnReason = '';
  batchResultText = '';
  batchError = '';
  batchProcessing = false;
  batchResult: BatchProcessResponse | null = null;

  constructor(
    private deliveryService: DeliveryService,
    public authService: AuthService,
    private router: Router
  ) {}

  ngOnInit(): void {
    this.loadOrders();
    this.loadUsers();
  }

  loadOrders(): void {
    this.deliveryService.getDeliveryOrders(this.filterStatus, this.filterPriority, this.filterHandler).subscribe({
      next: (orders) => {
        this.orders = orders;
        this.selectedIds = [];
      },
      error: () => {
        this.showMessage('加载失败', 'alert-error');
      }
    });
  }

  loadUsers(): void {
    this.deliveryService.getUsers().subscribe({
      next: (users) => this.users = users
    });
  }

  get allSelected(): boolean {
    const selectable = this.orders.filter(o => o.status !== '核验完成');
    return selectable.length > 0 && selectable.every(o => this.selectedIds.includes(o.id));
  }

  get canBatchArchive(): boolean {
    return this.authService.isProductionManager() &&
      this.selectedIds.length > 0;
  }

  get canBatchFail(): boolean {
    return (this.authService.isProductionManager() || this.authService.isQualitySupervisor()) &&
      this.selectedIds.length > 0;
  }

  toggleSelectAll(event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    if (checked) {
      this.selectedIds = this.orders.filter(o => o.status !== '核验完成').map(o => o.id);
    } else {
      this.selectedIds = [];
    }
  }

  toggleSelect(id: string, event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    if (checked) {
      this.selectedIds.push(id);
    } else {
      this.selectedIds = this.selectedIds.filter(x => x !== id);
    }
  }

  formatDate(dateStr: string): string {
    const d = new Date(dateStr);
    return d.toLocaleDateString('zh-CN');
  }

  isOverdue(order: DeliveryOrder): boolean {
    return new Date(order.deadline) < new Date() && order.status !== '核验完成';
  }

  getStatusClass(status: string): string {
    const map: Record<string, string> = {
      '待核验': 'badge-pending',
      '核验失败': 'badge-failed',
      '核验完成': 'badge-completed'
    };
    return map[status] || '';
  }

  getPriorityClass(priority: string): string {
    const map: Record<string, string> = {
      '高': 'badge-priority-high',
      '中': 'badge-priority-medium',
      '低': 'badge-priority-low'
    };
    return map[priority] || '';
  }

  openBatchDialog(target: DeliveryStatus): void {
    this.batchTargetStatus = target;
    this.showBatchDialog = true;
    this.batchRemark = '';
    this.batchReturnReason = '';
    this.batchResultText = '';
    this.batchResult = null;
    this.batchError = '';
  }

  executeBatch(): void {
    this.batchProcessing = true;
    this.batchError = '';
    const items: BatchProcessItem[] = this.selectedIds.map(id => {
      const order = this.orders.find(o => o.id === id);
      return { deliveryId: id, version: order?.version || 1 };
    });

    const data: any = { remark: this.batchRemark };
    if (this.batchTargetStatus === '核验失败' && this.batchReturnReason) {
      data.returnReason = this.batchReturnReason;
    }
    if (this.batchTargetStatus === '核验完成' && this.batchResultText) {
      data.result = this.batchResultText;
    }

    this.deliveryService.batchProcess(items, this.batchTargetStatus, data).subscribe({
      next: (result) => {
        this.batchResult = result;
        this.batchProcessing = false;
      },
      error: (err: HttpErrorResponse) => {
        this.batchError = err.error?.error || '批量处理失败';
        this.batchProcessing = false;
      }
    });
  }

  showMessage(msg: string, type: string): void {
    this.message = msg;
    this.messageType = type;
    setTimeout(() => {
      this.message = '';
    }, 3000);
  }
}
