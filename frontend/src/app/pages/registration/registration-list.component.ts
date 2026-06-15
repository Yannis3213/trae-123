import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { VisitListComponent } from '../../components/visit-list.component';
import { VisitService } from '../../services/visit.service';
import { AuthService } from '../../services/auth.service';
import {
  VisitRecord,
  VisitStatus,
  RiskLevel,
  VisitRecordQuery,
  PaginatedResponse,
  CreateVisitRecordRequest,
  BatchImportRequest,
  BatchImportResult,
  BatchItemResult,
  BatchProcessRequest,
  BatchProcessResult,
  Attachment,
  VisitRecordDetail,
} from '../../models/types';
import { forkJoin } from 'rxjs';

@Component({
  selector: 'app-registration-list',
  standalone: true,
  imports: [CommonModule, FormsModule, VisitListComponent],
  template: `
    <visit-list
      title="走访记录登记"
      description="接警员录入或批量导入走访记录，派发至民警处理"
      [statuses]="['pending_dispatch', 'processing', 'closed']"
      [defaultStatus]="'pending_dispatch'"
      [showCheckbox]="true"
      [showBatchActions]="true"
      [canSelect]="canDispatch"
      [data]="records"
      (dataChange)="onQuery($event)"
      (selectionChange)="onSelection($event)"
    >
      <div actions>
        <button class="btn btn-primary" (click)="showCreateModal = true">+ 新增走访</button>
        <button class="btn btn-success" (click)="showImportModal = true">批量导入</button>
      </div>
      <div batch-actions>
        <button class="btn btn-primary" (click)="openBatchDispatchModal()" [disabled]="batchLoading || selectedIds.length === 0">
          {{ batchLoading ? '处理中...' : '批量派发 (' + selectedIds.length + ')' }}
        </button>
      </div>
    </visit-list>

    <div class="modal-overlay" *ngIf="showCreateModal" (click.self)="closeCreate()">
      <div class="modal">
        <h3>新增走访记录</h3>
        <form class="form-grid" (ngSubmit)="submitCreate()" #f="ngForm">
          <div class="form-group">
            <label>走访日期 *</label>
            <input type="datetime-local" name="visit_date" [(ngModel)]="createForm.visit_date" required />
          </div>
          <div class="form-group">
            <label>走访人姓名 *</label>
            <input type="text" name="visitor_name" [(ngModel)]="createForm.visitor_name" required />
          </div>
          <div class="form-group">
            <label>走访人身份证 *</label>
            <input type="text" name="visitor_id_card" [(ngModel)]="createForm.visitor_id_card" required minlength="15" />
          </div>
          <div class="form-group">
            <label>被走访人 *</label>
            <input type="text" name="visited_person" [(ngModel)]="createForm.visited_person" required />
          </div>
          <div class="form-group full">
            <label>被走访地址 *</label>
            <input type="text" name="visited_address" [(ngModel)]="createForm.visited_address" required />
          </div>
          <div class="form-group">
            <label>走访事由 *</label>
            <input type="text" name="visit_purpose" [(ngModel)]="createForm.visit_purpose" required />
          </div>
          <div class="form-group">
            <label>风险等级</label>
            <select name="risk_level" [(ngModel)]="createForm.risk_level">
              <option [ngValue]="undefined">无</option>
              <option value="low">低风险</option>
              <option value="medium">中风险</option>
              <option value="high">高风险</option>
              <option value="critical">紧急风险</option>
            </select>
          </div>
          <div class="form-group full">
            <label>走访内容 *</label>
            <textarea name="visit_content" [(ngModel)]="createForm.visit_content" rows="3" required></textarea>
          </div>
          <div class="form-group full form-actions">
            <button type="button" class="btn btn-ghost" (click)="closeCreate()">取消</button>
            <button type="submit" class="btn btn-primary" [disabled]="createLoading">
              {{ createLoading ? '提交中...' : '提交登记' }}
            </button>
          </div>
          <div class="form-group full" *ngIf="createError" style="color:#dc2626;font-size:13px">
            {{ createError }}
          </div>
        </form>
      </div>
    </div>

    <div class="modal-overlay" *ngIf="showImportModal" (click.self)="closeImport()">
      <div class="modal modal-lg">
        <h3>批量导入走访记录</h3>
        <div class="form-group">
          <label>批次号（留空自动生成）</label>
          <input type="text" [(ngModel)]="importBatchId" placeholder="如 BATCH-20250101-001" />
        </div>
        <div class="form-group">
          <label>数据来源 *</label>
          <input type="text" [(ngModel)]="importSource" required placeholder="如：离线台账、社区报送、上级交办" />
        </div>
        <div class="form-group">
          <label>导入数据（JSON格式）*</label>
          <textarea
            [(ngModel)]="importJsonText"
            rows="10"
            placeholder='[
  {
    "visit_date": "2025-06-01T10:00:00Z",
    "visitor_name": "张三",
    "visitor_id_card": "110101199001011234",
    "visited_person": "李四",
    "visited_address": "东城区XX街道XX号",
    "visit_purpose": "日常走访",
    "visit_content": "入户走访，了解生活情况",
    "risk_level": "low"
  }
]'
          ></textarea>
          <p style="font-size:12px;color:#6b7280;margin-top:4px">
            提示：试用时可准备四类记录：正常流转、缺材料、超时逾期、退回补正
          </p>
        </div>
        <div class="form-group full form-actions">
          <button type="button" class="btn btn-ghost" (click)="closeImport()">取消</button>
          <button type="button" class="btn btn-success" (click)="submitImport()" [disabled]="importLoading">
            {{ importLoading ? '导入中...' : '开始导入' }}
          </button>
        </div>

        <div *ngIf="importResult" class="import-result">
          <h4>导入结果</h4>
          <div class="result-summary">
            <span class="summary-item">总计: <strong>{{ importResult.total }}</strong></span>
            <span class="summary-item success">成功: <strong>{{ importResult.success }}</strong></span>
            <span class="summary-item error">失败: <strong>{{ importResult.failed }}</strong></span>
            <span class="summary-item">批次号: <code>#{{ importResult.batch_id }}</code></span>
          </div>
          <div class="result-list" *ngIf="importResult.results.some(r => !r.success)">
            <h5>失败明细（可重试）</h5>
            <table class="result-table">
              <thead>
                <tr><th>序号</th><th>错误类型</th><th>错误信息</th></tr>
              </thead>
              <tbody>
                <tr *ngFor="let r of importResult.results.filter(x => !x.success)">
                  <td>{{ r.index + 1 }}</td>
                  <td>{{ r.error_type }}</td>
                  <td class="error-text">{{ r.error }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>

    <div class="modal-overlay" *ngIf="showBatchDispatchModal" (click.self)="closeBatchDispatch()">
      <div class="modal modal-lg">
        <h3>批量派发 - 选择关联证据</h3>
        <p style="font-size:13px;color:#6b7280;margin-top:-8px">
          派发要求：每条记录至少关联 <strong>1 份</strong>证据（走访现场照片、笔录等）
        </p>

        <div *ngIf="batchDispatchLoading" style="text-align:center;padding:30px;color:#6b7280">
          正在加载记录详情和附件...
        </div>

        <div *ngIf="!batchDispatchLoading" class="dispatch-evidence-list">
          <div *ngFor="let item of batchDispatchItems" class="dispatch-evidence-item">
            <div class="dispatch-evidence-header">
              <strong>{{ item.record.visitor_name }}</strong>
              <span style="color:#6b7280;font-size:12px">
                - {{ item.record.visited_person }} · {{ item.record.visited_address }}
              </span>
              <span class="badge" [class.badge-warn]="item.selectedEvidenceIds.length < 1">
                已选 {{ item.selectedEvidenceIds.length }} / {{ item.attachments.length }}
              </span>
            </div>
            <div *ngIf="item.attachments.length === 0" class="no-evidence">
              ⚠️ 该记录暂未上传任何证据，请先在详情页上传后再派发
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
          <button type="button" class="btn btn-ghost" (click)="closeBatchDispatch()">取消</button>
          <button type="button" class="btn btn-primary" (click)="submitBatchDispatch()"
            [disabled]="batchLoading || !canSubmitDispatch">
            {{ batchLoading ? '派发中...' : '确认批量派发' }}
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
    .btn-ghost { background: transparent; color: #6b7280; border: 1px solid #d1d5db; }
    .btn-primary:disabled, .btn-success:disabled { opacity: 0.6; cursor: not-allowed; }
    .modal-overlay {
      position: fixed; inset: 0; background: rgba(0,0,0,0.5);
      display: flex; align-items: center; justify-content: center; z-index: 100;
    }
    .modal {
      background: #fff; border-radius: 10px; padding: 28px; width: 560px; max-height: 90vh; overflow-y: auto;
    }
    .modal-lg { width: 820px; }
    .modal h3 { margin: 0 0 20px; }
    .form-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
    .form-group { display: flex; flex-direction: column; gap: 6px; }
    .form-group.full { grid-column: 1 / -1; }
    .form-group label { font-size: 13px; color: #374151; font-weight: 500; }
    .form-group input, .form-group select, .form-group textarea {
      padding: 8px 10px; border: 1px solid #d1d5db; border-radius: 6px; font-size: 13px;
    }
    .form-actions { display: flex; justify-content: flex-end; gap: 10px; margin-top: 20px; }
    .import-result {
      margin-top: 20px; padding: 16px; background: #f9fafb; border-radius: 8px;
    }
    .import-result h4 { margin: 0 0 12px; font-size: 15px; }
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
    .dispatch-evidence-list { display: flex; flex-direction: column; gap: 14px; max-height: 50vh; overflow-y: auto; }
    .dispatch-evidence-item {
      padding: 14px; border: 1px solid #e5e7eb; border-radius: 8px; background: #fafafa;
    }
    .dispatch-evidence-header {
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
export class RegistrationListComponent {
  records: PaginatedResponse<VisitRecord> | null = null;
  selectedIds: string[] = [];
  showCreateModal = false;
  showImportModal = false;
  showBatchDispatchModal = false;
  createLoading = false;
  importLoading = false;
  batchLoading = false;
  batchDispatchLoading = false;
  createError = '';

  createForm: Partial<CreateVisitRecordRequest> = {
    visit_date: new Date().toISOString().slice(0, 16),
    risk_level: undefined,
    source: 'manual',
  };
  importBatchId = '';
  importSource = 'offline_ledger';
  importJsonText = '';
  importResult: BatchImportResult | null = null;
  batchResult: BatchProcessResult | null = null;

  batchDispatchItems: {
    record: VisitRecord;
    attachments: Attachment[];
    selectedEvidenceIds: string[];
  }[] = [];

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

  canDispatch = (record: VisitRecord): boolean => {
    return record.status === 'pending_dispatch';
  };

  refresh() {
    this.onQuery({ status: 'pending_dispatch', page: 1, page_size: 20 });
  }

  closeCreate() {
    this.showCreateModal = false;
    this.createError = '';
  }

  submitCreate() {
    if (!this.createForm.visit_date || !this.createForm.visitor_name || !this.createForm.visitor_id_card ||
        !this.createForm.visited_person || !this.createForm.visited_address ||
        !this.createForm.visit_purpose || !this.createForm.visit_content) {
      this.createError = '请填写所有必填项';
      return;
    }
    this.createLoading = true;
    this.createError = '';
    this.visitService.create(this.createForm as CreateVisitRecordRequest).subscribe({
      next: () => {
        this.createLoading = false;
        this.closeCreate();
        this.refresh();
      },
      error: (e) => {
        this.createLoading = false;
        this.createError = e.error?.message || '提交失败';
      },
    });
  }

  closeImport() {
    this.showImportModal = false;
    this.importResult = null;
  }

  submitImport() {
    if (!this.importSource) return;
    let items: any[];
    try {
      items = JSON.parse(this.importJsonText);
      if (!Array.isArray(items)) throw new Error('需为数组');
    } catch (e) {
      alert('JSON 格式错误: ' + (e as Error).message);
      return;
    }
    this.importLoading = true;
    const req: BatchImportRequest = {
      batch_id: this.importBatchId || undefined,
      source: this.importSource,
      items: items,
    };
    this.visitService.batchImport(req).subscribe({
      next: (r) => {
        this.importLoading = false;
        this.importResult = r;
        this.refresh();
      },
      error: (e) => {
        this.importLoading = false;
        alert('导入失败: ' + (e.error?.message || e.message));
      },
    });
  }

  openBatchDispatchModal() {
    if (this.selectedIds.length === 0 || !this.records) return;
    this.showBatchDispatchModal = true;
    this.batchDispatchLoading = true;
    this.batchDispatchItems = [];

    const selectedRecords = this.records.items.filter((r) => this.selectedIds.includes(r.id));
    forkJoin(
      selectedRecords.map((r) => this.visitService.getDetail(r.id))
    ).subscribe({
      next: (details) => {
        this.batchDispatchItems = details.map((d: VisitRecordDetail) => ({
          record: d.record,
          attachments: d.attachments,
          selectedEvidenceIds: [],
        }));
        this.batchDispatchLoading = false;
      },
      error: (e) => {
        this.batchDispatchLoading = false;
        alert('加载详情失败: ' + (e.error?.message || e.message));
        this.closeBatchDispatch();
      },
    });
  }

  closeBatchDispatch() {
    this.showBatchDispatchModal = false;
    this.batchDispatchItems = [];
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

  get canSubmitDispatch(): boolean {
    return this.batchDispatchItems.every((it) => it.selectedEvidenceIds.length >= 1);
  }

  submitBatchDispatch() {
    if (this.batchDispatchItems.length === 0 || !this.records) return;
    this.batchLoading = true;

    const recordIds = this.batchDispatchItems.map((it) => it.record.id);
    const versions = recordIds.map(
      (id) => this.records!.items.find((r) => r.id === id)?.version ?? 1
    );
    const evidenceIdsPerRecord = this.batchDispatchItems.map(
      (it) => [...it.selectedEvidenceIds]
    );

    const req: BatchProcessRequest = {
      record_ids: recordIds,
      target_status: 'processing',
      expected_versions: versions,
      evidence_ids_per_record: evidenceIdsPerRecord,
      comment: '批量派发',
    };
    this.visitService.batchProcess(req).subscribe({
      next: (r) => {
        this.batchLoading = false;
        this.closeBatchDispatch();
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
