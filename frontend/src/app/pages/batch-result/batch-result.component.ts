import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { ApiService } from '../../api.service';
import {
  BatchDetail,
  BatchItemEnriched,
  ERROR_TYPE_MAP,
  ROLE_MAP,
} from '../../models';

@Component({
  selector: 'app-batch-result',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div style="margin-bottom: 16px;">
      <button (click)="goBack()">← 返回列表</button>
    </div>

    <div *ngIf="loading" class="empty">加载中...</div>
    <div *ngIf="error" class="alert alert-danger">{{ error }}</div>

    <ng-container *ngIf="data && !error">
      <div class="card" style="margin-bottom: 16px;">
        <div class="card-header">
          <div class="card-title">批次信息：{{ data.batch.batch_no }}</div>
        </div>
        <div class="card-body">
          <div class="info-grid">
            <div class="info-item"><div class="info-label">批次号</div><div class="info-value">{{ data.batch.batch_no }}</div></div>
            <div class="info-item"><div class="info-label">创建人</div><div class="info-value">{{ data.batch.created_by_name || '-' }}</div></div>
            <div class="info-item"><div class="info-label">创建时间</div><div class="info-value">{{ data.batch.created_at ? (data.batch.created_at | slice:0:19) : '-' }}</div></div>
            <div class="info-item"><div class="info-label">总计</div><div class="info-value">{{ data.batch.total_count || 0 }} 条</div></div>
            <div class="info-item"><div class="info-label">成功</div><div class="info-value" style="color: #059669;">{{ data.batch.success_count || 0 }} 条（新增 {{ data.batch.new_count || 0 }}，覆盖 {{ data.batch.overwrite_count || 0 }}）</div></div>
            <div class="info-item"><div class="info-label">失败</div><div class="info-value" style="color: #dc2626;">{{ data.batch.fail_count || 0 }} 条（冲突 {{ data.batch.conflict_count || 0 }}）</div></div>
          </div>
          <div *ngIf="data.role_retry_allowed || data.role_supplement_allowed" style="margin-top: 12px; padding-top: 12px; border-top: 1px solid #e5e7eb;">
            <span style="color: #6b7280; font-size: 13px;">角色权限：</span>
            <span *ngIf="data.role_retry_allowed" class="badge badge-success" style="margin-right: 6px;">可重试</span>
            <span *ngIf="data.role_supplement_allowed" class="badge" style="background: #f59e0b; color: #fff;">可补正</span>
          </div>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <div class="card-title">处理明细</div>
        </div>
        <div class="card-body">
          <table>
            <thead>
              <tr>
                <th>行号</th>
                <th>单据号</th>
                <th>处理结果</th>
                <th>结果说明</th>
                <th>规则说明</th>
                <th>错误类型</th>
                <th>错误信息</th>
                <th>重试次数</th>
                <th>最近重试</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              <tr *ngIf="data.items.length === 0"><td colspan="10" class="empty">暂无明细</td></tr>
              <tr *ngFor="let it of data.items" class="batch-item-row">
                <td>{{ it.row_index || '-' }}</td>
                <td>
                  <a *ngIf="it.status === 'success' && it.form_no" (click)="goToForm(it.form_no!)" style="cursor: pointer;">{{ it.form_no }}</a>
                  <span *ngIf="it.status !== 'success' || !it.form_no">{{ it.form_no || '-' }}</span>
                </td>
                <td>
                  <span class="badge" [class.badge-success]="it.status === 'success'" [class.badge-danger]="it.status === 'fail'">
                    {{ it.status === 'success' ? '成功' : '失败' }}
                  </span>
                </td>
                <td>{{ it.result || '-' }}</td>
                <td style="max-width: 260px;">
                  <span *ngIf="it.rule_description" [style.color]="it.status === 'success' ? '#059669' : '#d97706'">
                    {{ it.rule_description }}
                  </span>
                  <span *ngIf="!it.rule_description">-</span>
                </td>
                <td>
                  <span *ngIf="it.error_type" class="badge badge-danger">
                    {{ ERROR_TYPE_MAP[it.error_type] || it.error_type }}
                  </span>
                  <span *ngIf="!it.error_type">-</span>
                </td>
                <td>{{ it.error_message || '-' }}</td>
                <td>{{ it.retry_count || 0 }}</td>
                <td>{{ it.last_retry_at ? (it.last_retry_at | slice:0:19) : '-' }}</td>
                <td>
                  <button *ngIf="it.status === 'success' && it.form_no" class="sm" (click)="goToForm(it.form_no!)">查看单据</button>
                  <ng-container *ngIf="it.status === 'fail'">
                    <button *ngIf="it.can_retry" class="sm warning" [disabled]="retrying[it.id]" (click)="retryItem(it)">重试</button>
                    <button *ngIf="it.can_supplement" class="sm" style="margin-left: 4px; background: #f59e0b; color: #fff;" (click)="openSupplement(it)">补正</button>
                    <span *ngIf="!it.can_retry && !it.can_supplement" style="font-size: 12px; color: #9ca3af;">无权限</span>
                  </ng-container>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <div class="card" style="margin-top: 16px;">
        <div class="card-header">
          <div class="card-title">批次审计备注</div>
        </div>
        <div class="card-body">
          <div *ngIf="data.audit_notes.length === 0" class="empty">暂无审计备注</div>
          <div *ngFor="let a of data.audit_notes" style="border-bottom: 1px solid #f3f4f6; padding: 10px 0;">
            <div style="display: flex; justify-content: space-between;">
              <div>
                <b>{{ a.created_by_name || '-' }}</b>
                <span *ngIf="a.created_by_role" class="role-tag" style="margin-left: 6px;">
                  {{ ROLE_MAP[a.created_by_role] || a.created_by_role }}
                </span>
              </div>
              <div style="font-size: 12px; color: #6b7280;">{{ a.created_at ? (a.created_at | slice:0:19) : '' }}</div>
            </div>
            <div style="margin-top: 6px; font-size: 13px; color: #374151;">{{ a.note }}</div>
          </div>
        </div>
      </div>
    </ng-container>

    <div *ngIf="supplementVisible" class="modal-mask" (click)="closeSupplement()">
      <div class="modal" (click)="$event.stopPropagation()">
        <div class="modal-header">批量导入补正 — 行 {{ supplementItem?.row_index }}</div>
        <div class="modal-body">
          <div style="margin-bottom: 12px;">
            <div style="font-weight: 600; margin-bottom: 4px;">原错误信息</div>
            <div style="padding: 8px; background: #fef2f2; border-left: 3px solid #dc2626; font-size: 13px; color: #991b1b;">
              {{ supplementItem?.error_message || '-' }}
            </div>
          </div>
          <div style="margin-bottom: 12px;">
            <label class="form-label">员工姓名 *</label>
            <input type="text" [(ngModel)]="supplementForm.employee_name" class="form-input" placeholder="请输入员工姓名">
          </div>
          <div style="margin-bottom: 12px;">
            <label class="form-label">员工工号 *</label>
            <input type="text" [(ngModel)]="supplementForm.employee_id" class="form-input" placeholder="请输入员工工号">
          </div>
          <div style="margin-bottom: 12px;">
            <label class="form-label">补正说明</label>
            <textarea [(ngModel)]="supplementForm.remark" class="form-input" rows="3" placeholder="请填写补正说明"></textarea>
          </div>
          <div *ngIf="supplementError" class="alert alert-danger" style="margin-top: 8px;">{{ supplementError }}</div>
        </div>
        <div class="modal-footer">
          <button class="btn-secondary" (click)="closeSupplement()">取消</button>
          <button class="btn-primary" (click)="submitSupplement()" [disabled]="submitting">
            {{ submitting ? '提交中...' : '提交补正并重试' }}
          </button>
        </div>
      </div>
    </div>
  `,
})
export class BatchResultComponent implements OnInit {
  data: BatchDetail | null = null;
  loading = true;
  error = '';
  retrying: Record<number, boolean> = {};
  ERROR_TYPE_MAP = ERROR_TYPE_MAP;
  ROLE_MAP = ROLE_MAP;

  supplementVisible = false;
  supplementItem: BatchItemEnriched | null = null;
  supplementForm: any = { employee_name: '', employee_id: '', remark: '' };
  supplementError = '';
  submitting = false;

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private api: ApiService
  ) {}

  ngOnInit() {
    this.route.params.subscribe((p) => {
      if (p['batchId']) this.loadBatch(p['batchId']);
    });
  }

  loadBatch(id: string) {
    this.loading = true;
    this.error = '';
    this.api.getBatchDetail(id).subscribe({
      next: (d) => {
        this.data = d;
        this.loading = false;
      },
      error: (e) => {
        this.loading = false;
        this.error = e.error?.error || '加载批次失败';
      },
    });
  }

  goBack() {
    this.router.navigate(['/forms']);
  }

  goToForm(formNo: string) {
    this.router.navigate(['/forms', formNo]);
  }

  retryItem(it: BatchItemEnriched) {
    if (!this.data || this.retrying[it.id]) return;
    this.retrying[it.id] = true;
    const batchId = this.route.snapshot.params['batchId'];
    this.api.retryBatchItem(batchId, it.id, {}).subscribe({
      next: (resp) => {
        this.retrying[it.id] = false;
        alert(resp.message);
        this.loadBatch(batchId);
      },
      error: (e) => {
        this.retrying[it.id] = false;
        alert(e.error?.error || '重试失败');
      },
    });
  }

  openSupplement(it: BatchItemEnriched) {
    this.supplementItem = it;
    this.supplementForm = { employee_name: '', employee_id: '', remark: '' };
    this.supplementError = '';
    this.supplementVisible = true;
  }

  closeSupplement() {
    this.supplementVisible = false;
    this.supplementItem = null;
  }

  submitSupplement() {
    if (!this.supplementItem || !this.data) return;
    if (!this.supplementForm.employee_name || !this.supplementForm.employee_id) {
      this.supplementError = '请填写员工姓名和员工工号';
      return;
    }
    this.submitting = true;
    this.supplementError = '';
    const batchId = this.route.snapshot.params['batchId'];
    const body = {
      employee_name: this.supplementForm.employee_name,
      employee_id: this.supplementForm.employee_id,
      remark: this.supplementForm.remark,
    };
    this.retrying[this.supplementItem.id] = true;
    this.api.retryBatchItem(batchId, this.supplementItem.id, body).subscribe({
      next: (resp) => {
        this.submitting = false;
        this.closeSupplement();
        alert(resp.message);
        this.loadBatch(batchId);
      },
      error: (e) => {
        this.submitting = false;
        this.supplementError = e.error?.error || '补正重试失败';
      },
    });
  }
}
