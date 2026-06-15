import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { RequisitionService } from '../../services/requisition.service';
import { AuthService } from '../../services/auth.service';
import { StatusTagComponent } from '../../components/status-tag/status-tag.component';
import { WarningBadgeComponent } from '../../components/warning-badge/warning-badge.component';
import { EvidenceCardComponent } from '../../components/evidence-card/evidence-card.component';
import { TimelineComponent } from '../../components/timeline/timeline.component';
import { ModalComponent } from '../../components/modal/modal.component';
import { WarehouseEvidenceFormComponent } from '../../components/evidence-forms/warehouse-evidence-form.component';
import { RequisitionEvidenceFormComponent } from '../../components/evidence-forms/requisition-evidence-form.component';
import { VerificationEvidenceFormComponent } from '../../components/evidence-forms/verification-evidence-form.component';
import {
  Requisition,
  FeedStockInEvidence,
  BatchRequisitionEvidence,
  ConsumptionCheckEvidence,
  OperationTrace,
  ExceptionLog,
  FailureReason
} from '../../models/requisition.model';
import { UserRole } from '../../models/user.model';

type EvidenceModalType = 'feedStockIn' | 'batchRequisition' | 'consumptionCheck' | null;

@Component({
  selector: 'app-requisition-detail',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    StatusTagComponent,
    WarningBadgeComponent,
    EvidenceCardComponent,
    TimelineComponent,
    ModalComponent,
    WarehouseEvidenceFormComponent,
    RequisitionEvidenceFormComponent,
    VerificationEvidenceFormComponent
  ],
  template: `
    <div class="requisition-detail" *ngIf="requisition; else loading">
      <div class="detail-header">
        <button class="btn-back" (click)="goBack()">
          <span>←</span>
          <span>返回列表</span>
        </button>
        <h2 class="detail-title">领用单详情</h2>
      </div>

      <div class="info-card">
        <div class="info-header">
          <div class="info-title">
            <span class="no">{{ requisition.requisitionNo }}</span>
            <app-status-tag [status]="requisition.status"></app-status-tag>
            <app-warning-badge [level]="requisition.warningLevel"></app-warning-badge>
          </div>
        </div>
        <div class="info-grid">
          <div class="info-item">
            <span class="info-label">饲料类型</span>
            <span class="info-value">{{ requisition.feedType }}</span>
          </div>
          <div class="info-item">
            <span class="info-label">数量</span>
            <span class="info-value">{{ requisition.quantity }} kg</span>
          </div>
          <div class="info-item">
            <span class="info-label">责任人</span>
            <span class="info-value">{{ requisition.responsiblePerson }}</span>
          </div>
          <div class="info-item">
            <span class="info-label">截止时间</span>
            <span class="info-value">{{ requisition.deadline }}</span>
          </div>
        </div>
      </div>

      <div class="section-title">证据摘要</div>
      <div class="evidence-cards">
        <app-evidence-card
          title="饲料入库证据"
          icon="📦"
          [hasEvidence]="!!requisition.feedStockIn?.hasEvidence"
          [editable]="canEditEvidence"
          (view)="openEvidenceModal('feedStockIn')"
        >
          <div class="evidence-summary" *ngIf="requisition.feedStockIn">
            <div class="summary-row">
              <span class="summary-label">入库单号</span>
              <span class="summary-value">{{ requisition.feedStockIn.stockInNo }}</span>
            </div>
            <div class="summary-row">
              <span class="summary-label">供应商</span>
              <span class="summary-value">{{ requisition.feedStockIn.supplier }}</span>
            </div>
            <div class="summary-row">
              <span class="summary-label">数量</span>
              <span class="summary-value">{{ requisition.feedStockIn.quantity }} {{ requisition.feedStockIn.unit || 'kg' }}</span>
            </div>
          </div>
        </app-evidence-card>

        <app-evidence-card
          title="批次领用证据"
          icon="📋"
          [hasEvidence]="!!requisition.batchRequisition?.hasEvidence"
          [editable]="canEditEvidence"
          (view)="openEvidenceModal('batchRequisition')"
        >
          <div class="evidence-summary" *ngIf="requisition.batchRequisition">
            <div class="summary-row">
              <span class="summary-label">批次号</span>
              <span class="summary-value">{{ requisition.batchRequisition.batchNo }}</span>
            </div>
            <div class="summary-row">
              <span class="summary-label">栏舍</span>
              <span class="summary-value">{{ requisition.batchRequisition.pens }}</span>
            </div>
            <div class="summary-row">
              <span class="summary-label">数量</span>
              <span class="summary-value">{{ requisition.batchRequisition.quantity }} {{ requisition.batchRequisition.unit || 'kg' }}</span>
            </div>
          </div>
        </app-evidence-card>

        <app-evidence-card
          title="消耗核对证据"
          icon="✅"
          [hasEvidence]="!!requisition.consumptionCheck?.hasEvidence"
          [editable]="canEditEvidence"
          (view)="openEvidenceModal('consumptionCheck')"
        >
          <div class="evidence-summary" *ngIf="requisition.consumptionCheck">
            <div class="summary-row">
              <span class="summary-label">核对日期</span>
              <span class="summary-value">{{ requisition.consumptionCheck.checkDate }}</span>
            </div>
            <div class="summary-row">
              <span class="summary-label">核对结果</span>
              <span
                class="summary-value"
                [class.normal]="requisition.consumptionCheck.checkResult === 'PASS'"
                [class.abnormal]="requisition.consumptionCheck.checkResult === 'FAIL'"
              >
                {{ requisition.consumptionCheck.checkResult === 'PASS' ? '通过' : '不通过' }}
              </span>
            </div>
            <div class="summary-row">
              <span class="summary-label">差异</span>
              <span class="summary-value">{{ requisition.consumptionCheck.difference }} kg</span>
            </div>
          </div>
        </app-evidence-card>
      </div>

      <div class="action-section" *ngIf="canShowActions">
        <div class="section-title">操作</div>
        <div class="action-buttons">
          <ng-container *ngIf="canEditEvidence">
            <button class="btn btn-default" (click)="openEvidenceModal('feedStockIn')">
              编辑入库
            </button>
            <button class="btn btn-default" (click)="openEvidenceModal('batchRequisition')">
              编辑领用
            </button>
            <button class="btn btn-default" (click)="openEvidenceModal('consumptionCheck')">
              编辑核对
            </button>
          </ng-container>
          <button
            *ngIf="canVerify"
            class="btn btn-primary"
            (click)="openVerifyModal()"
          >
            核验
          </button>
          <button
            *ngIf="canArchive"
            class="btn btn-primary"
            (click)="openArchiveModal()"
          >
            归档
          </button>
        </div>
      </div>

      <div class="failure-section" *ngIf="requisition.status === 'VERIFY_FAILED' && failureReason">
        <div class="section-title">失败原因</div>
        <div class="failure-card">
          <div class="failure-header">
            <span class="failure-icon">⚠️</span>
            <span class="failure-title">{{ failureReason.reason }}</span>
          </div>
          <div class="failure-body">
            <p>{{ failureReason.detail }}</p>
            <div class="failure-meta">
              <span>处理人：{{ failureReason.operator }}</span>
              <span>处理时间：{{ formatDateTime(failureReason.time) }}</span>
            </div>
          </div>
        </div>
      </div>

      <div class="detail-grid">
        <div class="detail-col">
          <div class="section-title">处理轨迹</div>
          <div class="timeline-card">
            <app-timeline [logs]="traces"></app-timeline>
          </div>
        </div>
        <div class="detail-col">
          <div class="section-title">附件</div>
          <div class="attachments-card">
            <div class="attachments-list" *ngIf="requisition.attachments?.length; else noAttachments">
              <div class="attachment-item" *ngFor="let file of requisition.attachments">
                <span class="file-icon">📄</span>
                <span class="file-name">{{ file.name }}</span>
              </div>
            </div>
            <ng-template #noAttachments>
              <div class="empty-content">
                <span class="empty-icon">📎</span>
                <span class="empty-text">暂无附件</span>
              </div>
            </ng-template>
          </div>

          <div class="section-title" style="margin-top: 16px;">异常日志</div>
          <div class="exception-card">
            <div class="exception-list" *ngIf="exceptions?.length; else noExceptions">
              <div class="exception-item" *ngFor="let log of exceptions">
                <div class="exception-header">
                  <span class="exception-type" [class]="'level-' + log.level">{{ log.type }}</span>
                  <span class="exception-time">{{ formatDateTime(log.time) }}</span>
                </div>
                <div class="exception-message">{{ log.message }}</div>
              </div>
            </div>
            <ng-template #noExceptions>
              <div class="empty-content">
                <span class="empty-icon">✅</span>
                <span class="empty-text">暂无异常日志</span>
              </div>
            </ng-template>
            <div class="exception-tip" *ngIf="exceptions?.length">
              * 异常日志仅作为参考证据，不替代真实处理结果
            </div>
          </div>
        </div>
      </div>

      <app-modal
        [visible]="evidenceModalVisible"
        [title]="evidenceModalTitle"
        size="large"
        [showFooter]="false"
        (close)="closeEvidenceModal()"
      >
        <ng-container *ngIf="requisition">
          <app-warehouse-evidence-form
            *ngIf="evidenceModalType === 'feedStockIn'"
            [evidence]="requisition.feedStockIn"
            [editable]="canEditEvidence"
            (save)="onSaveFeedStockIn($event)"
            (cancel)="closeEvidenceModal()"
          ></app-warehouse-evidence-form>
          <app-requisition-evidence-form
            *ngIf="evidenceModalType === 'batchRequisition'"
            [evidence]="requisition.batchRequisition"
            [editable]="canEditEvidence"
            (save)="onSaveBatchRequisition($event)"
            (cancel)="closeEvidenceModal()"
          ></app-requisition-evidence-form>
          <app-verification-evidence-form
            *ngIf="evidenceModalType === 'consumptionCheck'"
            [evidence]="requisition.consumptionCheck"
            [editable]="canEditEvidence"
            (save)="onSaveConsumptionCheck($event)"
            (cancel)="closeEvidenceModal()"
          ></app-verification-evidence-form>
        </ng-container>
      </app-modal>

      <app-modal
        [visible]="showIncompleteModal"
        title="证据不完整"
        [cancelText]="'知道了'"
        [confirmText]="'去完善'"
        (close)="showIncompleteModal = false"
        (cancel)="showIncompleteModal = false"
        (confirm)="showIncompleteModal = false"
      >
        <div class="incomplete-content">
          <div class="incomplete-icon">⚠️</div>
          <p class="incomplete-title">当前证据不完整，无法继续操作</p>
          <p class="incomplete-desc">请先完善以下证据：</p>
          <ul class="missing-list">
            <li *ngFor="let item of missingEvidence">
              <span class="missing-icon">❌</span>
              {{ item }}
            </li>
          </ul>
        </div>
      </app-modal>

      <app-modal
        [visible]="verifyModalVisible"
        title="核验确认"
        (close)="verifyModalVisible = false"
        (cancel)="verifyModalVisible = false"
        (confirm)="onVerify(verifyResult)"
      >
        <div class="verify-content">
          <p>确定要核验此领用单吗？</p>
          <div class="verify-options">
            <label class="radio-label">
              <input type="radio" [(ngModel)]="verifyResult" [value]="true" />
              <span>核验通过</span>
            </label>
            <label class="radio-label">
              <input type="radio" [(ngModel)]="verifyResult" [value]="false" />
              <span>核验不通过</span>
            </label>
          </div>
          <div class="form-group" *ngIf="verifyResult === false">
            <label class="form-label">不通过原因</label>
            <textarea
              class="form-textarea"
              [(ngModel)]="verifyReason"
              placeholder="请输入不通过原因"
              rows="3"
            ></textarea>
          </div>
        </div>
      </app-modal>

      <app-modal
        [visible]="archiveModalVisible"
        title="归档确认"
        (close)="archiveModalVisible = false"
        (cancel)="archiveModalVisible = false"
        (confirm)="onArchive()"
      >
        <div class="archive-content">
          <p>确定要归档此领用单吗？归档后将无法修改。</p>
        </div>
      </app-modal>
    </div>

    <ng-template #loading>
      <div class="loading-container">
        <div class="loading">加载中...</div>
      </div>
    </ng-template>
  `,
  styles: [`
    .requisition-detail {
      display: flex;
      flex-direction: column;
      gap: 16px;
    }
    .detail-header {
      display: flex;
      align-items: center;
      gap: 16px;
    }
    .btn-back {
      display: flex;
      align-items: center;
      gap: 4px;
      background: none;
      border: none;
      color: #1890ff;
      font-size: 14px;
      cursor: pointer;
      padding: 6px 12px;
      border-radius: 4px;
      transition: background 0.3s;
    }
    .btn-back:hover {
      background: #e6f7ff;
    }
    .detail-title {
      font-size: 20px;
      font-weight: 600;
      color: #262626;
      margin: 0;
    }
    .info-card {
      background: #fff;
      border-radius: 8px;
      padding: 20px;
    }
    .info-header {
      margin-bottom: 16px;
      padding-bottom: 16px;
      border-bottom: 1px solid #f0f0f0;
    }
    .info-title {
      display: flex;
      align-items: center;
      gap: 12px;
    }
    .no {
      font-size: 18px;
      font-weight: 600;
      color: #262626;
    }
    .info-grid {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 16px;
    }
    .info-item {
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    .info-label {
      font-size: 13px;
      color: #8c8c8c;
    }
    .info-value {
      font-size: 14px;
      color: #262626;
      font-weight: 500;
    }
    .section-title {
      font-size: 16px;
      font-weight: 600;
      color: #262626;
      margin: 8px 0;
    }
    .evidence-cards {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 16px;
    }
    .evidence-summary {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .summary-row {
      display: flex;
      justify-content: space-between;
      font-size: 13px;
    }
    .summary-label {
      color: #8c8c8c;
    }
    .summary-value {
      color: #262626;
      font-weight: 500;
    }
    .summary-value.normal {
      color: #52c41a;
    }
    .summary-value.abnormal {
      color: #ff4d4f;
    }
    .action-section {
      background: #fff;
      border-radius: 8px;
      padding: 20px;
    }
    .action-buttons {
      display: flex;
      gap: 12px;
      flex-wrap: wrap;
    }
    .btn {
      padding: 8px 20px;
      border-radius: 6px;
      font-size: 14px;
      cursor: pointer;
      border: 1px solid transparent;
      transition: all 0.3s;
    }
    .btn-default {
      background: #fff;
      border-color: #d9d9d9;
      color: #262626;
    }
    .btn-default:hover {
      border-color: #1890ff;
      color: #1890ff;
    }
    .btn-primary {
      background: #1890ff;
      border-color: #1890ff;
      color: #fff;
    }
    .btn-primary:hover:not([disabled]) {
      background: #40a9ff;
      border-color: #40a9ff;
    }
    .failure-section {
      background: #fff;
      border-radius: 8px;
      padding: 20px;
    }
    .failure-card {
      background: #fff1f0;
      border: 1px solid #ffa39e;
      border-radius: 8px;
      overflow: hidden;
    }
    .failure-header {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 12px 16px;
      background: #fff1f0;
      border-bottom: 1px solid #ffa39e;
    }
    .failure-icon {
      font-size: 18px;
    }
    .failure-title {
      font-size: 14px;
      font-weight: 600;
      color: #cf1322;
    }
    .failure-body {
      padding: 16px;
    }
    .failure-body p {
      margin: 0 0 12px 0;
      font-size: 14px;
      color: #262626;
      line-height: 1.6;
    }
    .failure-meta {
      display: flex;
      gap: 24px;
      font-size: 13px;
      color: #8c8c8c;
    }
    .detail-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 16px;
    }
    .detail-col {
      display: flex;
      flex-direction: column;
    }
    .timeline-card,
    .attachments-card,
    .exception-card {
      background: #fff;
      border-radius: 8px;
      padding: 16px;
      flex: 1;
    }
    .attachments-list {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .attachment-item {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 10px 12px;
      background: #fafafa;
      border-radius: 6px;
    }
    .file-icon {
      font-size: 16px;
    }
    .file-name {
      font-size: 13px;
      color: #262626;
    }
    .empty-content {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 8px;
      padding: 32px 0;
    }
    .empty-icon {
      font-size: 32px;
      opacity: 0.3;
    }
    .empty-text {
      font-size: 13px;
      color: #bfbfbf;
    }
    .exception-list {
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    .exception-item {
      padding: 12px;
      background: #fafafa;
      border-radius: 6px;
    }
    .exception-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 6px;
    }
    .exception-type {
      font-size: 12px;
      padding: 2px 8px;
      border-radius: 4px;
      font-weight: 500;
    }
    .exception-type.level-warning {
      background: #fffbe6;
      color: #faad14;
    }
    .exception-type.level-error {
      background: #fff1f0;
      color: #ff4d4f;
    }
    .exception-type.level-info {
      background: #e6f7ff;
      color: #1890ff;
    }
    .exception-time {
      font-size: 12px;
      color: #8c8c8c;
    }
    .exception-message {
      font-size: 13px;
      color: #595959;
    }
    .exception-tip {
      margin-top: 12px;
      padding-top: 12px;
      border-top: 1px dashed #f0f0f0;
      font-size: 12px;
      color: #bfbfbf;
    }
    .loading-container {
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 100px 0;
    }
    .loading {
      color: #8c8c8c;
      font-size: 14px;
    }
    .incomplete-content {
      text-align: center;
      padding: 16px 0;
    }
    .incomplete-icon {
      font-size: 48px;
      margin-bottom: 16px;
    }
    .incomplete-title {
      font-size: 16px;
      font-weight: 600;
      color: #262626;
      margin: 0 0 8px 0;
    }
    .incomplete-desc {
      font-size: 14px;
      color: #8c8c8c;
      margin: 0 0 16px 0;
    }
    .missing-list {
      list-style: none;
      padding: 0;
      margin: 0;
      text-align: left;
      max-width: 300px;
      margin: 0 auto;
    }
    .missing-list li {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 8px 12px;
      background: #fff1f0;
      border-radius: 4px;
      margin-bottom: 8px;
      font-size: 13px;
      color: #cf1322;
    }
    .missing-icon {
      font-size: 12px;
    }
    .verify-content p {
      margin: 0 0 16px 0;
      font-size: 14px;
      color: #262626;
    }
    .verify-options {
      display: flex;
      gap: 24px;
      margin-bottom: 16px;
    }
    .radio-label {
      display: flex;
      align-items: center;
      gap: 6px;
      cursor: pointer;
      font-size: 14px;
    }
    .form-group {
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    .form-label {
      font-size: 13px;
      color: #595959;
      font-weight: 500;
    }
    .form-textarea {
      padding: 8px 12px;
      border: 1px solid #d9d9d9;
      border-radius: 6px;
      font-size: 14px;
      transition: all 0.3s;
      font-family: inherit;
      resize: vertical;
      min-height: 80px;
    }
    .form-textarea:focus {
      outline: none;
      border-color: #1890ff;
      box-shadow: 0 0 0 2px rgba(24, 144, 255, 0.2);
    }
    .archive-content p {
      margin: 0;
      font-size: 14px;
      color: #262626;
    }
    @media (max-width: 1024px) {
      .info-grid {
        grid-template-columns: repeat(2, 1fr);
      }
      .evidence-cards {
        grid-template-columns: 1fr;
      }
      .detail-grid {
        grid-template-columns: 1fr;
      }
    }
  `]
})
export class RequisitionDetailComponent implements OnInit {
  requisition: Requisition | null = null;
  traces: OperationTrace[] = [];
  exceptions: ExceptionLog[] = [];
  failureReason: FailureReason | null = null;
  loading = true;

  evidenceModalVisible = false;
  evidenceModalType: EvidenceModalType = null;

  showIncompleteModal = false;
  missingEvidence: string[] = [];

  verifyModalVisible = false;
  verifyResult = true;
  verifyReason = '';

  archiveModalVisible = false;

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private requisitionService: RequisitionService,
    private authService: AuthService
  ) {}

  get canEditEvidence(): boolean {
    return this.authService.hasRole('CARER') &&
           this.requisition?.status !== 'VERIFY_COMPLETED' &&
           this.requisition?.status !== 'VERIFY_FAILED';
  }

  get canVerify(): boolean {
    return this.authService.hasRole('VET_MANAGER') &&
           this.requisition?.status === 'PENDING_VERIFY';
  }

  get canArchive(): boolean {
    return this.authService.hasRole('FARM_MANAGER') &&
           this.requisition?.status === 'VERIFY_COMPLETED';
  }

  get canShowActions(): boolean {
    return this.canEditEvidence || this.canVerify || this.canArchive;
  }

  get evidenceModalTitle(): string {
    switch (this.evidenceModalType) {
      case 'feedStockIn': return '饲料入库证据';
      case 'batchRequisition': return '批次领用证据';
      case 'consumptionCheck': return '消耗核对证据';
      default: return '证据详情';
    }
  }

  ngOnInit(): void {
    const idParam = this.route.snapshot.params['id'];
    if (idParam) {
      const id = Number(idParam);
      if (!isNaN(id)) {
        this.loadDetail(id);
      }
    }
  }

  loadDetail(id: number): void {
    this.loading = true;
    this.requisitionService.getById(id).subscribe(data => {
      this.requisition = data;
      this.traces = data.traces || [];
      this.exceptions = data.exceptions || [];
      this.failureReason = data.failureReason || this.extractFailureReason(data.traces || []);
      this.loading = false;
    });
  }

  extractFailureReason(traces: OperationTrace[]): FailureReason | null {
    const failedTrace = traces.find(t => t.action.includes('不通过') || t.action.includes('失败'));
    if (failedTrace) {
      return {
        reason: '核验不通过',
        detail: failedTrace.remark || '未提供具体原因',
        time: failedTrace.time,
        operator: failedTrace.operator
      };
    }
    return null;
  }

  goBack(): void {
    this.router.navigate(['/requisitions']);
  }

  formatDateTime(time: string): string {
    const date = new Date(time);
    return date.toLocaleString('zh-CN', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  openEvidenceModal(type: EvidenceModalType): void {
    if (!type) return;
    this.evidenceModalType = type;
    this.evidenceModalVisible = true;
  }

  closeEvidenceModal(): void {
    this.evidenceModalVisible = false;
    this.evidenceModalType = null;
  }

  onSaveFeedStockIn(data: Partial<FeedStockInEvidence>): void {
    if (!this.requisition) return;
    this.requisitionService.saveStockIn(this.requisition.id, data).subscribe(() => {
      this.closeEvidenceModal();
      this.loadDetail(this.requisition!.id);
    });
  }

  onSaveBatchRequisition(data: Partial<BatchRequisitionEvidence>): void {
    if (!this.requisition) return;
    this.requisitionService.saveBatchRequisition(this.requisition.id, data).subscribe(() => {
      this.closeEvidenceModal();
      this.loadDetail(this.requisition!.id);
    });
  }

  onSaveConsumptionCheck(data: Partial<ConsumptionCheckEvidence>): void {
    if (!this.requisition) return;
    this.requisitionService.saveConsumptionCheck(this.requisition.id, data).subscribe(() => {
      this.closeEvidenceModal();
      this.loadDetail(this.requisition!.id);
    });
  }

  checkEvidenceCompleteness(): Promise<boolean> {
    return new Promise((resolve) => {
      if (!this.requisition) {
        resolve(false);
        return;
      }
      this.requisitionService.checkEvidenceCompleteness(this.requisition.id).subscribe(result => {
        if (!result.complete) {
          this.missingEvidence = result.missing;
          this.showIncompleteModal = true;
          resolve(false);
        } else {
          resolve(true);
        }
      });
    });
  }

  async openVerifyModal(): Promise<void> {
    const complete = await this.checkEvidenceCompleteness();
    if (complete) {
      this.verifyResult = true;
      this.verifyReason = '';
      this.verifyModalVisible = true;
    }
  }

  onVerify(passed: boolean): void {
    if (!this.requisition) return;
    const remark = passed ? undefined : this.verifyReason;
    this.requisitionService.verify(this.requisition.id, passed, remark).subscribe(() => {
      this.verifyModalVisible = false;
      this.loadDetail(this.requisition!.id);
    });
  }

  openArchiveModal(): void {
    this.archiveModalVisible = true;
  }

  onArchive(): void {
    if (!this.requisition) return;
    this.requisitionService.archive(this.requisition.id).subscribe(() => {
      this.archiveModalVisible = false;
      this.loadDetail(this.requisition!.id);
    });
  }
}
