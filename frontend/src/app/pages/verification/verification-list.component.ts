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
  Attachment,
  VisitRecordDetail,
} from '../../models/types';
import { forkJoin } from 'rxjs';

type BatchActionType = 'complete' | 'return';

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
        <button class="btn btn-success" (click)="openBatchActionModal('complete')"
          [disabled]="batchLoading || selectedIds.length === 0">
          {{ batchLoading ? '处理中...' : '批量完成并归档 (' + selectedIds.length + ')' }}
        </button>
        <button class="btn btn-warning" (click)="openBatchActionModal('return')"
          [disabled]="batchLoading || selectedIds.length === 0">
          批量退回补正
        </button>
      </div>
    </visit-list>

    <div class="modal-overlay" *ngIf="showBatchModal" (click.self)="closeBatchModal()">
      <div class="modal modal-lg">
        <h3>
          {{ batchAction === 'complete' ? '批量完成并归档' : '批量退回补正' }}
        </h3>
        <p style="font-size:13px;color:#6b7280;margin-top:-8px">
          <ng-container *ngIf="batchAction === 'complete'">
            归档要求：每条记录至少关联 <strong>2 份</strong>证据（走访照片、笔录、签字确认等）
          </ng-container>
          <ng-container *ngIf="batchAction === 'return'">
            退回将记录返回接警员补正，可选择性附证据说明问题
          </ng-container>
        </p>

        <div *ngIf="batchAction === 'return'" class="form-group full" style="margin-top:12px">
          <label>退回原因 *</label>
          <textarea [(ngModel)]="returnReason" rows="3" required
            placeholder="请说明需要补正的内容..."></textarea>
        </div>

        <div *ngIf="batchLoadingDetails" style="text-align:center;padding:30px;color:#6b7280">
          正在加载记录详情和附件...
        </div>

        <div *ngIf="!batchLoadingDetails" class="evidence-list">
          <div *ngFor="let item of batchItems" class="evidence-item">
            <div class="evidence-header">
              <strong>{{ item.record.visitor_name }}</strong>
              <span style="color:#6b7280;font-size:12px">
                - {{ item.record.visited_person }} · {{ item.record.visited_address }}
              </span>
              <span class="badge" [class.badge-warn]="needsEvidence && item.selectedEvidenceIds.length < minEvidence">
                已选 {{ item.selectedEvidenceIds.length }} / {{ item.attachments.length }}
                <span *ngIf="needsEvidence">（需 ≥ {{ minEvidence }}）</span>
              </span>
            </div>
            <div *ngIf="item.attachments.length === 0" class="no-evidence">
              ⚠️ 该记录暂未上传任何证据，请先在详情页上传
            </div>
            <div *ngIf="item.attachments.length > 0" class="evidence-checkboxes">
              <label *ngFor="let att of item.attachments" class="evidence-checkbox">
                <input type="checkbox" [checked]="isEvidenceSelected(item, att.id)"
                  (change)="toggleEvidence(item, att.id, $event)" />
                <span class="evidence-name">{{ att.file_name }}</span>
                <span class="evidence-type">{{ att.evidence_type }}</span>
              </label>
            </div>
          </div>
        </div>

        <div class="form-group full form-actions">
          <button type="button" class="btn btn-ghost" (click)="closeBatchModal()">取消</button>
          <button type="button"
            [class]="'btn ' + (batchAction === 'complete' ? 'btn-success' : 'btn-warning')"
            (click)="submitBatchAction()"
            [disabled]="batchLoading || !canSubmit">
            {{ batchLoading ? '处理中...' : '确认提交' }}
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
        <div class="result-list">
          <h5>逐条结果</h5>
          <table class="result-table">
            <thead>
              <tr><th>记录</th><th>状态</th><th>错误类型</th><th>错误信息</th></tr>
            </thead>
            <tbody>
              <tr *ngFor="let r of batchResult.results">
                <td><code>{{ r.record_id.slice(0,8) }}...</code></td>
                <td>
                  <span [class.success-tag]="r.success" [class.error-tag]="!r.success">
                    {{ r.success ? '✅ 成功' : '❌ 失败' }}
                  </span>
                </td>
                <td>{{ r.error_type || '-' }}</td>
                <td class="error-text">{{ r.error || '-' }}</td>
              </tr>
            </tbody>
          </table>
          <p style="font-size:12px;color:#6b7280;margin-top:8px">
            常见失败原因：版本冲突（他人已修改）、缺少证据（归档需至少2份）、状态冲突、越权操作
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
    .btn-success:hover { background: #059669; }
    .btn-warning { background: #f59e0b; color: #fff; }
    .btn-warning:hover { background: #d97706; }
    .btn-ghost { background: transparent; color: #6b7280; border: 1px solid #d1d5db; }
    .btn:disabled { opacity: 0.6; cursor: not-allowed; }
    .modal-overlay {
      position: fixed; inset: 0; background: rgba(0,0,0,0.5);
      display: flex; align-items: center; justify-content: center; z-index: 100;
    }
    .modal {
      background: #fff; border-radius: 10px; padding: 28px; width: 560px; max-height: 90vh; overflow-y: auto;
    }
    .modal-lg { width: 820px; }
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
    .evidence-list { display: flex; flex-direction: column; gap: 14px; max-height: 45vh; overflow-y: auto; }
    .evidence-item {
      padding: 14px; border: 1px solid #e5e7eb; border-radius: 8px; background: #fafafa;
    }
    .evidence-header {
      display: flex; align-items: center; gap: 10px; margin-bottom: 10px; font-size: 14px;
    }
    .badge {
      margin-left: auto; padding: 2px 10px; border-radius: 10px; font-size: 12px;
      background: #dcfce7; color: #166534;
    }
    .badge-warn { background: #fee2e2; color: #991b1b; }
    .no-evidence { color: #92400e; font-size: 13px; padding: 8px; background: #fef3c7; border-radius: 6px; }
    .evidence-checkboxes { display: flex; flex-direction: column; gap: 6px; }
    .evidence-checkbox {
      display: flex; align-items: center; gap: 10px; padding: 6px 10px;
      background: #fff; border: 1px solid #e5e7eb; border-radius: 6px; cursor: pointer; font-size: 13px;
    }
    .evidence-checkbox:hover { background: #eff6ff; }
    .evidence-name { flex: 1; color: #1f2937; }
    .evidence-type {
      padding: 2px 8px; border-radius: 4px; background: #e0e7ff; color: #3730a3; font-size: 11px;
    }
    .success-tag { color: #059669; font-weight: 600; }
    .error-tag { color: #dc2626; font-weight: 600; }
  `],
})
export class VerificationListComponent {
  records: PaginatedResponse<VisitRecord> | null = null;
  selectedIds: string[] = [];
  batchLoading = false;
  batchLoadingDetails = false;
  showBatchModal = false;
  batchAction: BatchActionType = 'complete';
  returnReason = '';
  batchResult: BatchProcessResult | null = null;

  batchItems: {
    record: VisitRecord;
    attachments: Attachment[];
    selectedEvidenceIds: string[];
  }[] = [];

  constructor(private visitService: VisitService, public auth: AuthService) {}

  get minEvidence(): number {
    return this.batchAction === 'complete' ? 2 : 0;
  }
  get needsEvidence(): boolean {
    return this.batchAction === 'complete';
  }
  get canSubmit(): boolean {
    if (this.batchAction === 'return' && !this.returnReason.trim()) return false;
    if (this.needsEvidence) {
      return this.batchItems.every((it) => it.selectedEvidenceIds.length >= this.minEvidence);
    }
    return true;
  }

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

  openBatchActionModal(action: BatchActionType) {
    if (this.selectedIds.length === 0 || !this.records) return;
    this.batchAction = action;
    this.returnReason = '';
    this.showBatchModal = true;
    this.batchLoadingDetails = true;
    this.batchItems = [];

    const selectedRecords = this.records.items.filter((r) => this.selectedIds.includes(r.id));
    forkJoin(
      selectedRecords.map((r) => this.visitService.getDetail(r.id))
    ).subscribe({
      next: (details) => {
        this.batchItems = details.map((d: VisitRecordDetail) => ({
          record: d.record,
          attachments: d.attachments,
          selectedEvidenceIds: [],
        }));
        this.batchLoadingDetails = false;
      },
      error: (e) => {
        this.batchLoadingDetails = false;
        alert('加载详情失败: ' + (e.error?.message || e.message));
        this.closeBatchModal();
      },
    });
  }

  closeBatchModal() {
    this.showBatchModal = false;
    this.batchItems = [];
    this.returnReason = '';
  }

  isEvidenceSelected(item: any, attId: string): boolean {
    return item.selectedEvidenceIds.includes(attId);
  }

  toggleEvidence(item: any, attId: string, event: Event) {
    const checked = (event.target as HTMLInputElement).checked;
    if (checked) {
      if (!item.selectedEvidenceIds.includes(attId)) {
        item.selectedEvidenceIds.push(attId);
      }
    } else {
      const idx = item.selectedEvidenceIds.indexOf(attId);
      if (idx !== -1) {
        item.selectedEvidenceIds.splice(idx, 1);
      }
    }
  }

  get canSubmit(): boolean {
    if (this.batchAction === 'return' && !this.returnReason.trim()) return false;
    if (this.needsEvidence) {
      return this.batchItems.every((it) => it.selectedEvidenceIds.length >= this.minEvidence);
    }
    return true;
  }

  submitBatchAction() {
    if (this.batchItems.length === 0 || !this.records) return;
    this.batchLoading = true;

    const recordIds = this.batchItems.map((it) => it.record.id);
    const versions = recordIds.map(
      (id) => this.records!.items.find((r) => r.id === id)?.version ?? 1
    );
    const evidenceIdsPerRecord = this.batchItems.map(
      (it) => [...it.selectedEvidenceIds]
    );
    const targetStatus: VisitStatus = this.batchAction === 'complete' ? 'closed' : 'pending_dispatch';
    const comment =
      this.batchAction === 'complete'
        ? '批量核验完成归档'
        : '退回补正: ' + this.returnReason;

    const req: BatchProcessRequest = {
      record_ids: recordIds,
      target_status: targetStatus,
      expected_versions: versions,
      evidence_ids_per_record: evidenceIdsPerRecord,
      comment,
    };
    this.visitService.batchProcess(req).subscribe({
      next: (r) => {
        this.batchLoading = false;
        this.closeBatchModal();
        this.batchResult = r;
        this.refresh();
      },
      error: (e) => {
        this.batchLoading = false;
        alert('批量处理失败: ' + (e.error?.message || e.message));
      },
    });
  }
}
