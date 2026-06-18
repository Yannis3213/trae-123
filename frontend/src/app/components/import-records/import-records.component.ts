import { Component, OnInit } from '@angular/core';
import { Router, ActivatedRoute } from '@angular/router';
import { ImportRecord, ImportDetail } from '../../models';
import { DeliveryService, ImportDetailResponse } from '../../services/delivery.service';
import { HttpErrorResponse } from '@angular/common/http';

interface Correction {
  detailId: string;
  storeName: string;
  totalAmount: number;
  responsiblePerson: string;
  priority: string;
  deadline: string;
  currentHandler: string;
  loadingDetail: string;
  signDetail: string;
  differenceNote: string;
  auditRemark: string;
}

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
        <button *ngIf="failedDetails.length > 0" class="btn-warning"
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

      <div *ngIf="failedDetails.length > 0" class="card">
        <h3 class="section-title">失败项补正（共 {{ failedDetails.length }} 条）</h3>
        <div class="alert-info alert" style="margin-bottom: 16px;">
          <p style="margin: 0; font-weight: 600;">补正说明：</p>
          <p style="margin: 4px 0 0 0; font-size: 13px; color: #4b5563;">
            下方表格中可直接编辑失败项的字段（配送装车、门店签收、差异反馈、审计备注等），点击「重试失败项」按钮后，系统将合并原始行数据和您的补正内容重新处理。
          </p>
        </div>
        <div style="overflow-x: auto;">
          <table>
            <thead>
              <tr>
                <th>行号</th>
                <th>订单号</th>
                <th>失败原因</th>
                <th>门店</th>
                <th>配送装车</th>
                <th>门店签收</th>
                <th>差异反馈</th>
                <th>审计备注</th>
              </tr>
            </thead>
            <tbody>
              <tr *ngFor="let d of failedDetails">
                <td>{{ d.rowIndex }}</td>
                <td><strong>{{ d.orderNo }}</strong></td>
                <td style="color: #dc2626; max-width: 200px;">{{ d.errorMessage }}</td>
                <td>
                  <input [(ngModel)]="correctionsMap[d.id].storeName" 
                         style="width: 120px;" placeholder="门店名称">
                </td>
                <td>
                  <input [(ngModel)]="correctionsMap[d.id].loadingDetail" 
                         style="width: 160px;" placeholder="装车信息">
                </td>
                <td>
                  <input [(ngModel)]="correctionsMap[d.id].signDetail" 
                         style="width: 160px;" placeholder="签收信息">
                </td>
                <td>
                  <input [(ngModel)]="correctionsMap[d.id].differenceNote" 
                         style="width: 160px;" placeholder="差异说明">
                </td>
                <td>
                  <input [(ngModel)]="correctionsMap[d.id].auditRemark" 
                         style="width: 140px;" placeholder="审计备注">
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <div class="mt-4 flex gap-2" style="margin-top: 16px;">
          <button class="btn-secondary" (click)="clearCorrections()">清空补正</button>
          <button class="btn-primary" (click)="doRetry(detailRecord.record.id)">
            {{ retrying ? '重试中...' : '重试失败项（带补正）' }}
          </button>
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
              <tr *ngFor="let d of detailRecord.details" 
                  [style.background]="!d.success ? '#fef2f2' : ''">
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
        <h3 class="section-title">重试结果（新批次：{{ retryResult.record.batchNo }}）</h3>
        <div class="alert-success alert" style="margin-bottom: 16px;">
          <p style="margin: 0; font-weight: 600;">
            重试处理完成：成功 {{ retryResult.record.successCount }} 条，失败 {{ retryResult.record.failureCount }} 条
          </p>
          <p style="margin: 4px 0 0 0; font-size: 13px;">
            批次号：<a [routerLink]="['/import-records', retryResult.record.id]">{{ retryResult.record.batchNo }}</a>
            &nbsp;|&nbsp;
            <a href="javascript:void(0)" (click)="refreshOriginal()">点此刷新原批次记录</a>
          </p>
        </div>

        <div *ngIf="failedDetails.length > 0" style="margin-bottom: 16px;">
          <h4 style="margin: 0 0 12px 0; font-size: 14px; color: #374151;">失败项补正前后对比</h4>
          <div style="overflow-x: auto;">
            <table>
              <thead>
                <tr>
                  <th>订单号</th>
                  <th>原状态</th>
                  <th>原处理人</th>
                  <th>补正后状态</th>
                  <th>补正后处理人</th>
                  <th>结果</th>
                </tr>
              </thead>
              <tbody>
                <tr *ngFor="let oldDetail of failedDetails">
                  <td><strong>{{ oldDetail.orderNo }}</strong></td>
                  <td><span class="badge badge-failed">导入失败</span></td>
                  <td>-</td>
                  <ng-container *ngIf="getRetryDetail(oldDetail.orderNo) as newDetail">
                    <td>
                      <span *ngIf="newDetail.success" class="badge badge-completed">待核验</span>
                      <span *ngIf="!newDetail.success" class="badge badge-failed">导入失败</span>
                    </td>
                    <td>{{ getCorrectedHandler(newDetail) || '-' }}</td>
                    <td>
                      <span *ngIf="newDetail.success" class="badge badge-completed">补正成功</span>
                      <span *ngIf="!newDetail.success" class="badge badge-failed">{{ newDetail.errorMessage }}</span>
                    </td>
                  </ng-container>
                  <ng-container *ngIf="!getRetryDetail(oldDetail.orderNo)">
                    <td>-</td><td>-</td><td>未处理</td>
                  </ng-container>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <div class="flex gap-2">
          <button class="btn-secondary" (click)="closeRetryResult()">关闭结果</button>
          <button class="btn-primary" (click)="goToRetryBatch()">查看新批次详情</button>
        </div>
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
  retrying = false;
  correctionsMap: { [key: string]: Correction } = {};

  get failedDetails(): ImportDetail[] {
    return this.detailRecord?.details?.filter(d => !d.success) || [];
  }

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
        this.correctionsMap = {};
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
      next: (res) => {
        this.detailRecord = res;
        this.initCorrections(res.details);
      },
      error: () => {
        this.showMessage('加载详情失败', 'alert-error');
      }
    });
  }

  initCorrections(details: ImportDetail[]): void {
    this.correctionsMap = {};
    details.filter(d => !d.success).forEach(d => {
      this.correctionsMap[d.id] = {
        detailId: d.id,
        storeName: '',
        totalAmount: 0,
        responsiblePerson: '',
        priority: '',
        deadline: '',
        currentHandler: '',
        loadingDetail: '',
        signDetail: '',
        differenceNote: '',
        auditRemark: ''
      };
    });
  }

  clearCorrections(): void {
    this.failedDetails.forEach(d => {
      this.correctionsMap[d.id] = {
        detailId: d.id,
        storeName: '',
        totalAmount: 0,
        responsiblePerson: '',
        priority: '',
        deadline: '',
        currentHandler: '',
        loadingDetail: '',
        signDetail: '',
        differenceNote: '',
        auditRemark: ''
      };
    });
  }

  backToList(): void {
    this.detailRecord = null;
    this.retryResult = null;
    this.correctionsMap = {};
    this.router.navigate(['/import-records']);
    this.loadList();
  }

  doRetry(id: string): void {
    if (!confirm('确定要重试该批次中所有失败的导入项吗？重试会保留原记录，并创建新的重试批次。您填写的补正内容会被一同提交。')) return;

    this.retrying = true;
    const corrections = Object.values(this.correctionsMap).filter(c =>
      c.storeName || c.totalAmount > 0 || c.responsiblePerson || c.priority ||
      c.deadline || c.currentHandler || c.loadingDetail || c.signDetail ||
      c.differenceNote || c.auditRemark
    );

    this.deliveryService.retryImport(id, corrections).subscribe({
      next: (result) => {
        this.retrying = false;
        this.retryResult = result;
        this.showMessage(`重试完成：成功 ${result.record.successCount} 条，失败 ${result.record.failureCount} 条`, 'alert-success');
      },
      error: (err: HttpErrorResponse) => {
        this.retrying = false;
        this.showMessage(err.error?.error || '重试失败', 'alert-error');
      }
    });
  }

  getRetryDetail(orderNo: string): ImportDetail | undefined {
    return this.retryResult?.details?.find(d => d.orderNo === orderNo);
  }

  getCorrectedHandler(detail: ImportDetail): string {
    if (!detail.rawRowData) return '';
    try {
      const raw = JSON.parse(detail.rawRowData);
      return raw.currentHandler || '';
    } catch {
      return '';
    }
  }

  refreshOriginal(): void {
    if (this.detailRecord?.record?.id) {
      this.loadDetail(this.detailRecord.record.id);
    }
  }

  closeRetryResult(): void {
    this.retryResult = null;
    this.refreshOriginal();
  }

  goToRetryBatch(): void {
    if (this.retryResult?.record?.id) {
      this.router.navigate(['/import-records', this.retryResult.record.id]);
    }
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
