import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { ApiService } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import {
  Appeal, AppealStatus, AbnormalType,
  Role
} from '../../core/models';

@Component({
  selector: 'app-appeal-list',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="appeal-list">
      <div class="page-header">
        <div class="header-left">
          <h2 class="page-title">⚖️ 异常申诉管理</h2>
          <p class="page-subtitle">共 {{ appeals.length }} 条申诉记录</p>
        </div>
      </div>

      <div class="filter-panel">
        <div class="filter-row">
          <div class="filter-group">
            <label>申诉状态</label>
            <select [(ngModel)]="statusFilter" (change)="loadAppeals()" class="filter-select">
              <option value="">全部状态</option>
              <option [value]="AppealStatus.SUBMITTED">提交</option>
              <option [value]="AppealStatus.ACCEPTED">受理</option>
              <option [value]="AppealStatus.REJECTED">驳回补正</option>
              <option [value]="AppealStatus.RESUBMITTED">再次提交</option>
              <option [value]="AppealStatus.RESOLVED">已解决</option>
            </select>
          </div>
          <div class="filter-group">
            <label>异常类型</label>
            <select [(ngModel)]="typeFilter" (change)="loadAppeals()" class="filter-select">
              <option value="">全部类型</option>
              <option [value]="AbnormalType.MATERIAL_SHORTAGE">缺料</option>
              <option [value]="AbnormalType.OVERTIME">超时</option>
              <option [value]="AbnormalType.RETURN_FOR_CORRECTION">退回补正</option>
              <option [value]="AbnormalType.STATUS_CONFLICT">状态冲突</option>
            </select>
          </div>
          <div class="filter-group">
            <label>&nbsp;</label>
            <button class="btn btn-outline" (click)="resetFilters()">重置</button>
          </div>
        </div>
      </div>

      <div class="appeal-grid">
        <div class="appeal-card" *ngFor="let appeal of appeals">
          <div class="appeal-card-header">
            <div class="appeal-ids">
              <span class="work-order-no">工单 #{{ appeal.work_order_id }}</span>
              <span class="appeal-id">申诉 #{{ appeal.id }}</span>
            </div>
            <div class="appeal-badges">
              <span class="appeal-type" [class]="'type-' + getAbnormalKey(appeal.appeal_type)">
                {{ appeal.appeal_type }}
              </span>
              <span class="appeal-status" [class]="'status-' + getAppealStatusKey(appeal.status)">
                {{ appeal.status }}
              </span>
            </div>
          </div>

          <div class="appeal-card-body">
            <div class="appeal-reason">
              <strong>申诉理由：</strong>
              <p>{{ appeal.reason }}</p>
            </div>

            <div class="appeal-comment" *ngIf="appeal.handler_comment">
              <strong>处理意见：</strong>
              <p>{{ appeal.handler_comment }}</p>
            </div>

            <div class="appeal-correction" *ngIf="appeal.correction_content">
              <strong>补正内容：</strong>
              <p>{{ appeal.correction_content }}</p>
            </div>
          </div>

          <div class="appeal-card-footer">
            <div class="appeal-meta">
              <span>申诉人：{{ appeal.user.full_name }}</span>
              <span>创建时间：{{ formatDateTime(appeal.created_at) }}</span>
              <span *ngIf="appeal.updated_at !== appeal.created_at">
                更新：{{ formatDateTime(appeal.updated_at) }}
              </span>
            </div>
            <div class="appeal-actions">
              <button class="btn btn-outline" (click)="goToWorkOrder(appeal.work_order_id)">
                查看工单
              </button>
              <button
                *ngIf="isManager && appeal.status === AppealStatus.SUBMITTED"
                class="btn btn-success btn-sm"
                (click)="handleAppeal(appeal.id, AppealStatus.ACCEPTED)"
              >
                受理
              </button>
              <button
                *ngIf="isManager && appeal.status === AppealStatus.SUBMITTED"
                class="btn btn-warning btn-sm"
                (click)="openRejectModal(appeal.id)"
              >
                驳回补正
              </button>
              <button
                *ngIf="isManager && (appeal.status === AppealStatus.ACCEPTED || appeal.status === AppealStatus.RESUBMITTED)"
                class="btn btn-success btn-sm"
                (click)="handleAppeal(appeal.id, AppealStatus.RESOLVED)"
              >
                办结
              </button>
              <button
                *ngIf="!isManager && appeal.status === AppealStatus.REJECTED && appeal.user.id === currentUserId"
                class="btn btn-primary btn-sm"
                (click)="openResubmitModal(appeal)"
              >
                补正后再次提交
              </button>
            </div>
          </div>
        </div>

        <div class="empty-state" *ngIf="appeals.length === 0">
          <span class="empty-icon">📭</span>
          <p>暂无申诉记录</p>
        </div>
      </div>

      <div class="modal" *ngIf="showRejectModal">
        <div class="modal-content">
          <h3>⚠️ 驳回补正</h3>
          <p>请填写需要补正的内容：</p>
          <textarea [(ngModel)]="rejectComment" rows="4" class="form-textarea" placeholder="请详细说明需要补正的内容..."></textarea>
          <div class="modal-actions">
            <button class="btn btn-outline" (click)="closeRejectModal()">取消</button>
            <button class="btn btn-warning" (click)="confirmReject()" [disabled]="!rejectComment.trim()">
              确认驳回
            </button>
          </div>
        </div>
      </div>

      <div class="modal" *ngIf="showResubmitModal">
        <div class="modal-content">
          <h3>📝 补正后再次提交</h3>
          <div class="form-group">
            <label>补正内容</label>
            <textarea [(ngModel)]="correctionContent" rows="4" class="form-textarea" placeholder="请填写补正的内容..."></textarea>
          </div>
          <div class="form-group">
            <label>补充说明（可选）</label>
            <textarea [(ngModel)]="resubmitReason" rows="2" class="form-textarea" placeholder="补充说明..."></textarea>
          </div>
          <div class="modal-actions">
            <button class="btn btn-outline" (click)="closeResubmitModal()">取消</button>
            <button class="btn btn-primary" (click)="confirmResubmit()" [disabled]="!correctionContent.trim()">
              再次提交
            </button>
          </div>
        </div>
      </div>

      <div *ngIf="toastMessage" class="toast" [class.toast-success]="toastType === 'success'" [class.toast-error]="toastType === 'error'">
        {{ toastMessage }}
      </div>
    </div>
  `,
  styles: [`
    .appeal-list { max-width: 1400px; margin: 0 auto; }
    .page-header { margin-bottom: 20px; }
    .page-title { font-size: 24px; color: #1e293b; margin: 0 0 4px 0; }
    .page-subtitle { color: #64748b; margin: 0; font-size: 14px; }
    .btn { padding: 8px 16px; border-radius: 6px; font-size: 13px; font-weight: 500; cursor: pointer; border: none; transition: all 0.2s; }
    .btn-sm { padding: 6px 12px; font-size: 12px; }
    .btn-primary { background: linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%); color: white; }
    .btn-primary:hover:not(:disabled) { transform: translateY(-1px); box-shadow: 0 4px 12px rgba(37,99,235,0.4); }
    .btn-primary:disabled { opacity: 0.6; cursor: not-allowed; }
    .btn-outline { background: white; color: #64748b; border: 1px solid #cbd5e1; }
    .btn-outline:hover { border-color: #3b82f6; color: #3b82f6; }
    .btn-success { background: #10b981; color: white; }
    .btn-success:hover:not(:disabled) { background: #059669; }
    .btn-warning { background: #f59e0b; color: white; }
    .btn-warning:hover:not(:disabled) { background: #d97706; }
    .filter-panel { background: white; border-radius: 12px; padding: 20px; margin-bottom: 20px; box-shadow: 0 1px 3px rgba(0,0,0,0.1); }
    .filter-row { display: flex; flex-wrap: wrap; gap: 16px; align-items: flex-end; }
    .filter-group { display: flex; flex-direction: column; gap: 6px; }
    .filter-group label { font-size: 12px; color: #64748b; font-weight: 500; }
    .filter-select { padding: 8px 12px; border: 1px solid #cbd5e1; border-radius: 6px; font-size: 13px; min-width: 160px; }
    .filter-select:focus { outline: none; border-color: #3b82f6; box-shadow: 0 0 0 3px rgba(59,130,246,0.1); }
    .appeal-grid { display: grid; gap: 16px; }
    .appeal-card { background: white; border-radius: 12px; box-shadow: 0 1px 3px rgba(0,0,0,0.1); overflow: hidden; transition: box-shadow 0.2s; }
    .appeal-card:hover { box-shadow: 0 4px 12px rgba(0,0,0,0.15); }
    .appeal-card-header { display: flex; justify-content: space-between; align-items: flex-start; padding: 16px 20px; background: #f8fafc; border-bottom: 1px solid #e2e8f0; flex-wrap: wrap; gap: 12px; }
    .appeal-ids { display: flex; gap: 12px; align-items: center; }
    .work-order-no { font-family: 'SF Mono', Monaco, monospace; color: #3b82f6; font-weight: 600; }
    .appeal-id { font-family: 'SF Mono', Monaco, monospace; color: #64748b; font-size: 12px; }
    .appeal-badges { display: flex; gap: 8px; flex-wrap: wrap; }
    .appeal-type, .appeal-status { padding: 4px 10px; border-radius: 20px; font-size: 11px; font-weight: 500; }
    .type-缺料 { background: #fef3c7; color: #92400e; }
    .type-超时 { background: #fee2e2; color: #b91c1c; }
    .type-退回补正 { background: #ede9fe; color: #6d28d9; }
    .type-状态冲突 { background: #fce7f3; color: #be185d; }
    .status-提交 { background: #dbeafe; color: #1d4ed8; }
    .status-受理 { background: #fef3c7; color: #92400e; }
    .status-驳回补正 { background: #fee2e2; color: #b91c1c; }
    .status-再次提交 { background: #ede9fe; color: #6d28d9; }
    .status-已解决 { background: #dcfce7; color: #15803d; }
    .appeal-card-body { padding: 20px; }
    .appeal-card-body p { margin: 4px 0 0 0; font-size: 13px; color: #475569; line-height: 1.5; }
    .appeal-card-body strong { color: #334155; font-size: 13px; }
    .appeal-reason { margin-bottom: 12px; }
    .appeal-comment, .appeal-correction { margin-top: 12px; padding: 12px; background: #f8fafc; border-radius: 6px; }
    .appeal-comment { border-left: 3px solid #f59e0b; }
    .appeal-correction { border-left: 3px solid #10b981; }
    .appeal-card-footer { padding: 16px 20px; background: #f8fafc; border-top: 1px solid #e2e8f0; }
    .appeal-meta { display: flex; flex-wrap: wrap; gap: 16px; font-size: 11px; color: #64748b; margin-bottom: 12px; }
    .appeal-actions { display: flex; gap: 8px; flex-wrap: wrap; }
    .empty-state { text-align: center; padding: 60px 0; color: #94a3b8; }
    .empty-icon { font-size: 48px; display: block; margin-bottom: 12px; }
    .form-group { display: flex; flex-direction: column; gap: 6px; margin-bottom: 16px; }
    .form-group label { font-size: 13px; color: #334155; font-weight: 500; }
    .form-textarea { padding: 10px 14px; border: 1px solid #cbd5e1; border-radius: 6px; font-size: 14px; font-family: inherit; resize: vertical; }
    .form-textarea:focus { outline: none; border-color: #3b82f6; box-shadow: 0 0 0 3px rgba(59,130,246,0.1); }
    .modal { position: fixed; top: 0; left: 0; right: 0; bottom: 0; background: rgba(0,0,0,0.5); display: flex; align-items: center; justify-content: center; z-index: 1000; padding: 20px; }
    .modal-content { background: white; border-radius: 12px; padding: 28px; max-width: 500px; width: 100%; box-shadow: 0 20px 60px rgba(0,0,0,0.3); }
    .modal-content h3 { margin: 0 0 16px 0; color: #1e293b; font-size: 18px; }
    .modal-content p { color: #64748b; margin: 0 0 16px 0; font-size: 14px; }
    .modal-actions { display: flex; justify-content: flex-end; gap: 12px; margin-top: 24px; }
    .toast { position: fixed; top: 20px; right: 20px; padding: 14px 24px; border-radius: 8px; color: white; font-size: 14px; font-weight: 500; z-index: 2000; animation: slideIn 0.3s ease; }
    .toast-success { background: #10b981; }
    .toast-error { background: #ef4444; }
    @keyframes slideIn { from { transform: translateX(100%); opacity: 0; } to { transform: translateX(0); opacity: 1; } }
  `]
})
export class AppealListComponent implements OnInit {
  AppealStatus = AppealStatus;
  AbnormalType = AbnormalType;

  appeals: Appeal[] = [];
  loading = false;

  statusFilter: string = '';
  typeFilter: string = '';

  showRejectModal = false;
  rejectAppealId = 0;
  rejectComment = '';

  showResubmitModal = false;
  resubmitAppeal: Appeal | null = null;
  correctionContent = '';
  resubmitReason = '';

  toastMessage = '';
  toastType: 'success' | 'error' = 'success';

  get isManager() {
    return this.authService.currentUser?.role === Role.SERVICE_MANAGER;
  }

  get currentUserId() {
    return this.authService.currentUser?.id;
  }

  constructor(
    private apiService: ApiService,
    private authService: AuthService,
    private router: Router
  ) {}

  ngOnInit() {
    this.loadAppeals();
  }

  loadAppeals() {
    this.loading = true;
    const params: any = {};
    if (this.statusFilter) params.status = this.statusFilter;
    if (this.typeFilter) params.appeal_type = this.typeFilter;

    this.apiService.getAppeals(params).subscribe({
      next: (appeals) => {
        this.appeals = appeals;
        this.loading = false;
      },
      error: () => {
        this.loading = false;
      }
    });
  }

  resetFilters() {
    this.statusFilter = '';
    this.typeFilter = '';
    this.loadAppeals();
  }

  goToWorkOrder(workOrderId: number) {
    this.router.navigate(['/work-orders', workOrderId]);
  }

  openRejectModal(appealId: number) {
    this.rejectAppealId = appealId;
    this.rejectComment = '';
    this.showRejectModal = true;
  }

  closeRejectModal() {
    this.showRejectModal = false;
    this.rejectAppealId = 0;
    this.rejectComment = '';
  }

  confirmReject() {
    this.loading = true;
    this.apiService.updateAppeal(this.rejectAppealId, {
      status: AppealStatus.REJECTED,
      handler_comment: this.rejectComment
    }).subscribe({
      next: () => {
        this.closeRejectModal();
        this.loading = false;
        this.showToast('已驳回，需补正', 'success');
        this.loadAppeals();
      },
      error: (err) => {
        this.loading = false;
        this.showToast(err.message || '操作失败', 'error');
      }
    });
  }

  openResubmitModal(appeal: Appeal) {
    this.resubmitAppeal = appeal;
    this.correctionContent = '';
    this.resubmitReason = '';
    this.showResubmitModal = true;
  }

  closeResubmitModal() {
    this.showResubmitModal = false;
    this.resubmitAppeal = null;
    this.correctionContent = '';
    this.resubmitReason = '';
  }

  confirmResubmit() {
    if (!this.resubmitAppeal) return;
    this.loading = true;
    const update: any = {
      correction_content: this.correctionContent
    };
    if (this.resubmitReason) {
      update.reason = this.resubmitReason;
    }
    this.apiService.updateAppeal(this.resubmitAppeal.id, update).subscribe({
      next: () => {
        this.closeResubmitModal();
        this.loading = false;
        this.showToast('已再次提交申诉', 'success');
        this.loadAppeals();
      },
      error: (err) => {
        this.loading = false;
        this.showToast(err.message || '操作失败', 'error');
      }
    });
  }

  handleAppeal(appealId: number, status: AppealStatus) {
    this.loading = true;
    const update: any = { status };
    if (status === AppealStatus.ACCEPTED) {
      update.handler_comment = '已受理，正在核实';
    } else if (status === AppealStatus.RESOLVED) {
      update.handler_comment = '申诉已解决';
    }
    this.apiService.updateAppeal(appealId, update).subscribe({
      next: () => {
        this.loading = false;
        const msg = status === AppealStatus.ACCEPTED ? '已受理申诉' : '申诉已办结';
        this.showToast(msg, 'success');
        this.loadAppeals();
      },
      error: (err) => {
        this.loading = false;
        this.showToast(err.message || '操作失败', 'error');
      }
    });
  }

  formatDateTime(date: Date | string): string {
    const d = new Date(date);
    return d.toLocaleString('zh-CN', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  getAbnormalKey(type: AbnormalType): string {
    return type as string;
  }

  getAppealStatusKey(status: AppealStatus): string {
    return status as string;
  }

  showToast(message: string, type: 'success' | 'error') {
    this.toastMessage = message;
    this.toastType = type;
    setTimeout(() => {
      this.toastMessage = '';
    }, 3000);
  }
}
