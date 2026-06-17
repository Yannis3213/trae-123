import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { ApiService } from '../../api.service';
import {
  BatchDetail,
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
                <th>错误类型</th>
                <th>错误信息</th>
                <th>重试次数</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              <tr *ngIf="data.items.length === 0"><td colspan="8" class="empty">暂无明细</td></tr>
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
                <td>
                  <span *ngIf="it.error_type" class="badge badge-danger">
                    {{ ERROR_TYPE_MAP[it.error_type] || it.error_type }}
                  </span>
                  <span *ngIf="!it.error_type">-</span>
                </td>
                <td>{{ it.error_message || '-' }}</td>
                <td>{{ it.retry_count || 0 }}</td>
                <td>
                  <button *ngIf="it.status === 'success' && it.form_no" class="sm" (click)="goToForm(it.form_no!)">查看单据</button>
                  <button *ngIf="it.status === 'fail'" class="sm warning" [disabled]="retrying[it.id]" (click)="retryItem(it)">重试</button>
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
  `,
})
export class BatchResultComponent implements OnInit {
  data: BatchDetail | null = null;
  loading = true;
  error = '';
  retrying: Record<number, boolean> = {};
  ERROR_TYPE_MAP = ERROR_TYPE_MAP;
  ROLE_MAP = ROLE_MAP;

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
    this.router.navigate(['/forms']);
  }

  retryItem(it: any) {
    if (!this.data || this.retrying[it.id]) return;
    this.retrying[it.id] = true;
    const batchId = this.route.snapshot.params['batchId'];
    this.api.retryBatchItem(batchId, it.id).subscribe({
      next: () => {
        this.retrying[it.id] = false;
        this.loadBatch(batchId);
      },
      error: (e) => {
        this.retrying[it.id] = false;
        alert(e.error?.error || '重试失败');
      },
    });
  }
}
