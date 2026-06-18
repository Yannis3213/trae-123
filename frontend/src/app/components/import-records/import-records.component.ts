import { Component, OnInit } from '@angular/core';
import { Router, ActivatedRoute } from '@angular/router';
import { ImportRecord, ImportDetail } from '../../models';
import { DeliveryService, ImportDetailResponse } from '../../services/delivery.service';
import { HttpErrorResponse } from '@angular/common/http';

@Component({
  selector: 'app-import-records',
  template: `
    <ng-container *ngIf="!detailRecord">
      <div class="page-header">
        <h2 class="page-title">导入记录</h2>
      </div>

      <div *ngIf="message" class="alert" [ngClass]="messageType">{{ message }}</div>

      <div class="card">
        <div *ngIf="records.length === 0" class="empty-state">暂无导入记录</div>
        <table *ngIf="records.length > 0">
          <thead>
            <tr>
              <th>批次号</th>
              <th>文件名</th>
              <th>导入时间</th>
              <th>导入人</th>
              <th>总计</th>
              <th>成功</th>
              <th>失败</th>
              <th>重试次数</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            <tr *ngFor="let r of records">
              <td><a [routerLink]="['/import-records', r.id]"><strong>{{ r.batchNo }}</strong></a></td>
              <td>{{ r.fileName || '-' }}</td>
              <td>{{ formatDateTime(r.importedAt) }}</td>
              <td>{{ r.importedBy }}</td>
              <td>{{ r.totalCount }}</td>
              <td><span class="badge badge-completed">{{ r.successCount }}</span></td>
              <td><span class="badge badge-failed">{{ r.failureCount }}</span></td>
              <td>{{ r.retryCount }}</td>
              <td>
                <div class="flex gap-2">
                  <button class="btn-primary" style="padding: 4px 10px; font-size: 12px;"
                          [routerLink]="['/import-records', r.id]">查看详情</button>
                  <button *ngIf="r.failureCount > 0" class="btn-warning" style="padding: 4px 10px; font-size: 12px;"
                          (click)="doRetry(r.id)">重试失败项</button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </ng-container>

    <ng-container *ngIf="detailRecord">
      <div class="page-header">
        <div class="flex" style="align-items: center; gap: 16px;">
          <button class="btn-secondary" (click)="backToList()" style="padding: 6px 12px;">&larr; 返回列表</button>
          <h2 class="page-title" style="margin: 0;">导入记录详情：{{ detailRecord.record.batchNo }}</h2>
        </div>
        <button *ngIf="detailRecord.record.failureCount > 0" class="btn-warning"
                (click)="doRetry(detailRecord.record.id)">重试失败项</button>
      </div>

      <div *ngIf="message" class="alert" [ngClass]="messageType">{{ message }}</div>

      <div class="card">
        <h3 class="section-title">批次概览</h3>
        <div class="detail-grid">
          <div class="detail-item">
            <div class="detail-label">批次号</div>
            <div class="detail-value">{{ detailRecord.record.batchNo }}</div>
          </div>
          <div class="detail-item">
            <div class="detail-label">文件名</div>
            <div class="detail-value">{{ detailRecord.record.fileName || '-' }}</div>
          </div>
          <div class="detail-item">
            <div class="detail-label">导入时间</div>
            <div class="detail-value">{{ formatDateTime(detailRecord.record.importedAt) }}</div>
          </div>
          <div class="detail-item">
            <div class="detail-label">导入人</div>
            <div class="detail-value">{{ detailRecord.record.importedBy }}</div>
          </div>
          <div class="detail-item">
            <div class="detail-label">总计</div>
            <div class="detail-value">{{ detailRecord.record.totalCount }}</div>
          </div>
          <div class="detail-item">
            <div class="detail-label">成功</div>
            <div class="detail-value" style="color: #16a34a;">{{ detailRecord.record.successCount }}</div>
          </div>
          <div class="detail-item">
            <div class="detail-label">失败</div>
            <div class="detail-value" style="color: #dc2626;">{{ detailRecord.record.failureCount }}</div>
          </div>
          <div class="detail-item">
            <div class="detail-label">重试次数</div>
            <div class="detail-value">{{ detailRecord.record.retryCount }}</div>
          </div>
        </div>
      </div>

      <div class="card">
        <h3 class="section-title">导入明细（{{ detailRecord.details.length }} 条）</h3>
        <div style="overflow-x: auto;">
          <table>
            <thead>
              <tr>
                <th>行号</th>
                <th>订单号</th>
                <th>结果类型</th>
                <th>状态</th>
                <th>是否重试</th>
                <th>错误信息</th>
                <th>处理时间</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              <tr *ngFor="let d of detailRecord.details">
                <td>{{ d.rowIndex }}</td>
                <td>
                  <a *ngIf="d.deliveryId" [routerLink]="['/delivery', d.deliveryId]">{{ d.orderNo }}</a>
                  <span *ngIf="!d.deliveryId">{{ d.orderNo }}</span>
                </td>
                <td>
                  <span class="badge" [ngClass]="{
                    'badge-completed': d.resultType === '新增',
                    'badge-pending': d.resultType === '覆盖',
                    'badge-failed': d.resultType === '冲突'
                  }">{{ d.resultType }}</span>
                </td>
                <td>
                  <span *ngIf="d.success" class="badge badge-completed">成功</span>
                  <span *ngIf="!d.success" class="badge badge-failed">失败</span>
                </td>
                <td>
                  <span *ngIf="d.isRetry" class="badge badge-pending">是</span>
                  <span *ngIf="!d.isRetry" class="text-muted">否</span>
                </td>
                <td style="color: #6b7280; max-width: 300px;">{{ d.errorMessage || '-' }}</td>
                <td>{{ formatDateTime(d.processedAt) }}</td>
                <td>
                  <a *ngIf="d.deliveryId" [routerLink]="['/delivery', d.deliveryId]"
                     class="btn-primary" style="padding: 4px 10px; font-size: 12px; text-decoration: none;">查看单据</a>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <div *ngIf="retryResult" class="card">
        <h3 class="section-title">重试结果</h3>
        <div class="alert-info alert" style="margin-bottom: 12px;">
          重试处理完成：成功 {{ retryResult.record.successCount }} 条，失败 {{ retryResult.record.failureCount }} 条
        </div>
        <p class="text-muted mb-4">批次号：<a [routerLink]="['/import-records', retryResult.record.id]">{{ retryResult.record.batchNo }}</a></p>
        <button class="btn-secondary" (click)="retryResult = null; loadDetail(detailRecord!.record.id);">关闭结果，刷新当前记录</button>
      </div>
    </ng-container>
  `
})
export class ImportRecordsComponent implements OnInit {
  records: ImportRecord[] = [];
  detailRecord: ImportDetailResponse | null = null;
  retryResult: ImportDetailResponse | null = null;
  message = '';
  messageType = '';

  constructor(
    private deliveryService: DeliveryService,
    private router: Router,
    private route: ActivatedRoute
  ) {}

  ngOnInit(): void {
    this.route.params.subscribe(params => {
      const id = params['id'];
      if (id) {
        this.loadDetail(id);
      } else {
        this.detailRecord = null;
        this.retryResult = null;
        this.loadList();
      }
    });
  }

  loadList(): void {
    this.deliveryService.getImportRecords().subscribe({
      next: (records) => this.records = records
    });
  }

  loadDetail(id: string): void {
    this.deliveryService.getImportRecordDetails(id).subscribe({
      next: (res) => this.detailRecord = res,
      error: () => {
        this.showMessage('加载详情失败', 'alert-error');
      }
    });
  }

  backToList(): void {
    this.detailRecord = null;
    this.retryResult = null;
    this.router.navigate(['/import-records']);
    this.loadList();
  }

  doRetry(id: string): void {
    if (!confirm('确定要重试该批次中所有失败的导入项吗？重试会保留原记录，并创建新的重试批次。')) return;

    this.deliveryService.retryImport(id).subscribe({
      next: (result) => {
        this.retryResult = result;
        this.showMessage(`重试完成：成功 ${result.record.successCount} 条，失败 ${result.record.failureCount} 条`, 'alert-success');
      },
      error: (err: HttpErrorResponse) => {
        this.showMessage(err.error?.error || '重试失败', 'alert-error');
      }
    });
  }

  formatDateTime(dateStr: string): string {
    return new Date(dateStr).toLocaleString('zh-CN');
  }

  showMessage(msg: string, type: string): void {
    this.message = msg;
    this.messageType = type;
    setTimeout(() => {
      this.message = '';
    }, 3000);
  }
}
