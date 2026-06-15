import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { VisitListComponent } from '../../components/visit-list.component';
import { VisitService } from '../../services/visit.service';
import { AuthService } from '../../services/auth.service';
import {
  VisitRecord,
  VisitStatus,
  VisitRecordQuery,
  PaginatedResponse,
  BatchProcessRequest,
  BatchProcessResult,
} from '../../models/types';

@Component({
  selector: 'app-verification-list',
  standalone: true,
  imports: [CommonModule, FormsModule, VisitListComponent],
  template: `
    <visit-list
      title="过程核验"
      description="民警核验走访过程，上传证据，完成处理或退回补正"
      [statuses]="['processing', 'pending_dispatch', 'closed']"
      [defaultStatus]="'processing'"
      [showCheckbox]="true"
      [showBatchActions]="true"
      [canSelect]="canProcess"
      [data]="records"
      (dataChange)="onQuery($event)"
      (selectionChange)="onSelection($event)"
    >
      <div batch-actions>
        <button class="btn btn-success" (click)="batchComplete()" [disabled]="batchLoading">
          {{ batchLoading ? '处理中...' : '批量完成并归档' }}
        </button>
        <button class="btn btn-warning" (click)="showReturnModal = true" [disabled]="batchLoading">
          批量退回补正
        </button>
      </div>
    </visit-list>

    <div class="modal-overlay" *ngIf="showReturnModal" (click.self)="showReturnModal = false">
      <div class="modal">
        <h3>批量退回补正</h3>
        <div class="form-group full">
          <label>退回原因 *</label>
          <textarea [(ngModel)]="returnReason" rows="4" required placeholder="请说明需要补正的内容..."></textarea>
        </div>
        <div class="form-actions">
          <button class="btn btn-ghost" (click)="showReturnModal = false">取消</button>
          <button class="btn btn-warning" (click)="batchReturn()" [disabled]="batchLoading">
            {{ batchLoading ? '处理中...' : '确认退回' }}
          </button>
        </div>
      </div>
    </div>

    <div class="modal-overlay" *ngIf="batchResult" (click.self)="batchResult = null">
      <div class="modal modal-lg">
        <h3>批量处理结果</h3>
        <div class="result-summary">
          <span class="summary-item">总计: <strong>{{ batchResult.total }}</strong></span>
          <span class="summary-item success">成功: <strong>{{ batchResult.success }}</strong></span>
          <span class="summary-item error">失败: <strong>{{ batchResult.failed }}</strong></span>
        </div>
        <div class="result-list" *ngIf="batchResult.results.some(r => !r.success)">
          <h5>失败明细（部分成功，可单独重试）</h5>
          <table class="result-table">
            <thead>
              <tr><th>记录ID</th><th>错误类型</th><th>错误信息</th></tr>
            </thead>
            <tbody>
              <tr *ngFor="let r of batchResult.results.filter(x => !x.success)">
                <td><code>{{ r.record_id }}</code></td>
                <td>{{ r.error_type }}</td>
                <td class="error-text">{{ r.error }}</td>
              </tr>
            </tbody>
          </table>
          <p style="font-size:12px;color:#6b7280;margin-top:8px">
            常见失败原因：版本冲突（他人已修改）、缺少证据（需至少2份证据）、状态冲突、越权操作
          </p>
        </div>
        <div class="form-actions" style="justify-content:center;margin-top:16px">
          <button class="btn btn-primary" (click)="batchResult = null; refresh()">关闭并刷新</button>
        </div>
      </div>
    </div>
  `,
  styles: [`
    .btn { padding: 8px 16px; border-radius: 6px; font-size: 13px; border: none; cursor: pointer; }
    .btn-primary { background: #1e40af; color: #fff; }
    .btn-primary:hover { background: #1e3a8a; }
    .btn-success { background: #10b981; color: #fff; }
    .btn-warning { background: #f59e0b; color: #fff; }
    .btn-ghost { background: transparent; color: #6b7280; border: 1px solid #d1d5db; }
    .modal-overlay {
      position: fixed; inset: 0; background: rgba(0,0,0,0.5);
      display: flex; align-items: center; justify-content: center; z-index: 100;
    }
    .modal {
      background: #fff; border-radius: 10px; padding: 28px; width: 520px;
    }
    .modal-lg { width: 680px; }
    .modal h3 { margin: 0 0 20px; }
    .form-group { display: flex; flex-direction: column; gap: 6px; }
    .form-group.full { grid-column: 1 / -1; }
    .form-group label { font-size: 13px; color: #374151; font-weight: 500; }
    .form-group input, .form-group textarea {
      padding: 8px 10px; border: 1px solid #d1d5db; border-radius: 6px; font-size: 13px;
    }
    .form-actions { display: flex; justify-content: flex-end; gap: 10px; margin-top: 20px; }
    .result-summary { display: flex; gap: 20px; margin-bottom: 16px; flex-wrap: wrap; }
    .summary-item { font-size: 14px; color: #374151; }
    .summary-item.success strong { color: #10b981; }
    .summary-item.error strong { color: #dc2626; }
    .result-list h5 { margin: 0 0 10px; font-size: 13px; color: #374151; }
    .result-table { width: 100%; border-collapse: collapse; font-size: 13px; }
    .result-table th, .result-table td {
      padding: 8px 10px; border: 1px solid #e5e7eb; text-align: left;
    }
    .result-table th { background: #f3f4f6; }
    .error-text { color: #dc2626; }
    code { background: #f3f4f6; padding: 2px 6px; border-radius: 3px; font-size: 12px; }
  `],
})
export class VerificationListComponent {
  records: PaginatedResponse<VisitRecord> | null = null;
  selectedIds: string[] = [];
  batchLoading = false;
  showReturnModal = false;
  returnReason = '';
  batchResult: BatchProcessResult | null = null;

  constructor(private visitService: VisitService, public auth: AuthService) {}

  onQuery(query: VisitRecordQuery) {
    this.visitService.list(query).subscribe({
      next: (d) => (this.records = d),
      error: (e) => console.error(e),
    });
  }

  onSelection(ids: string[]) {
    this.selectedIds = ids;
  }

  canProcess = (record: VisitRecord): boolean => {
    return record.status === 'processing' && record.current_handler_id === this.auth.currentUser?.id;
  };

  refresh() {
    this.onQuery({ status: 'processing', page: 1, page_size: 20 });
  }

  batchComplete() {
    if (this.selectedIds.length === 0 || !this.records) return;
    this.batchLoading = true;
    const versions = this.selectedIds
      .map((id) => this.records!.items.find((r) => r.id === id)?.version ?? 1);
    const req: BatchProcessRequest = {
      record_ids: this.selectedIds,
      target_status: 'closed',
      expected_versions: versions,
      comment: '批量核验完成归档',
    };
    this.visitService.batchProcess(req).subscribe({
      next: (r) => {
        this.batchLoading = false;
        this.batchResult = r;
      },
      error: (e) => {
        this.batchLoading = false;
        alert('批量处理失败: ' + (e.error?.message || e.message));
      },
    });
  }

  batchReturn() {
    if (this.selectedIds.length === 0 || !this.records || !this.returnReason.trim()) return;
    this.batchLoading = true;
    const versions = this.selectedIds
      .map((id) => this.records!.items.find((r) => r.id === id)?.version ?? 1);
    const req: BatchProcessRequest = {
      record_ids: this.selectedIds,
      target_status: 'pending_dispatch',
      expected_versions: versions,
      comment: '退回补正: ' + this.returnReason,
    };
    this.visitService.batchProcess(req).subscribe({
      next: (r) => {
        this.batchLoading = false;
        this.showReturnModal = false;
        this.returnReason = '';
        this.batchResult = r;
      },
      error: (e) => {
        this.batchLoading = false;
        alert('批量退回失败: ' + (e.error?.message || e.message));
      },
    });
  }
}
