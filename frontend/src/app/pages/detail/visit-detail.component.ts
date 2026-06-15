import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { VisitService } from '../../services/visit.service';
import { AuthService } from '../../services/auth.service';
import {
  VisitRecordDetail,
  VisitStatus,
  VisitStatusDisplay,
  VisitStatusColor,
  RiskLevelDisplay,
  RiskLevelColor,
  VerificationStatusDisplay,
  RoleDisplay,
  UpdateStatusRequest,
  Attachment,
} from '../../models/types';

@Component({
  selector: 'app-visit-detail',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  template: `
    <div class="detail-container" *ngIf="detail">
      <div class="detail-header">
        <a routerLink=".." class="back-link">← 返回列表</a>
        <div class="record-tags">
          <span class="status-badge" [style.background]="VisitStatusColor[detail.record.status]">
            {{ VisitStatusDisplay[detail.record.status] }}
          </span>
          <span class="risk-tag"
            [style.color]="RiskLevelColor[detail.record.risk_level]"
            [style.border-color]="RiskLevelColor[detail.record.risk_level]">
            {{ RiskLevelDisplay[detail.record.risk_level] }}
          </span>
          <span class="ver-tag">{{ VerificationStatusDisplay[detail.record.verification_status] }}</span>
          <span *ngIf="detail.record.batch_id" class="batch-tag">#{{ detail.record.batch_id }}</span>
          <span *ngIf="detail.record.is_overdue" class="warn-tag overdue">超时逾期</span>
          <span *ngIf="detail.record.has_missing_materials" class="warn-tag missing">缺材料</span>
        </div>
        <div class="record-meta">
          <span>版本: v{{ detail.record.version }}</span>
          <span>来源: {{ detail.record.source }}</span>
          <span>创建: {{ detail.record.created_at | slice:0:19 }}</span>
          <span>更新: {{ detail.record.updated_at | slice:0:19 }}</span>
        </div>
      </div>

      <div class="detail-grid">
        <section class="card">
          <h3>走访基本信息</h3>
          <div class="info-grid">
            <div class="info-item">
              <div class="info-label">走访日期</div>
              <div class="info-value">{{ detail.record.visit_date | slice:0:19 }}</div>
            </div>
            <div class="info-item">
              <div class="info-label">走访人</div>
              <div class="info-value">
                {{ detail.record.visitor_name }}
                <span class="sub-text">{{ detail.record.visitor_id_card }}</span>
              </div>
            </div>
            <div class="info-item">
              <div class="info-label">被走访人</div>
              <div class="info-value">{{ detail.record.visited_person }}</div>
            </div>
            <div class="info-item">
              <div class="info-label">被走访地址</div>
              <div class="info-value">{{ detail.record.visited_address }}</div>
            </div>
            <div class="info-item">
              <div class="info-label">走访事由</div>
              <div class="info-value">{{ detail.record.visit_purpose }}</div>
            </div>
            <div class="info-item">
              <div class="info-label">当前处理人</div>
              <div class="info-value">{{ detail.record.current_handler_name || '—' }}</div>
            </div>
            <div class="info-item full">
              <div class="info-label">走访内容</div>
              <div class="info-value">{{ detail.record.visit_content }}</div>
            </div>
          </div>
        </section>

        <section class="card">
          <h3>处理链路（按顺序）</h3>
          <div class="timeline">
            <div class="timeline-item" *ngFor="let step of detail.processing_history">
              <div class="timeline-dot"></div>
              <div class="timeline-line" *ngIf="!isLast(step.sequence)"></div>
              <div class="timeline-content">
                <div class="timeline-header">
                  <span class="timeline-action">{{ step.action }}</span>
                  <span class="timeline-role">{{ RoleDisplay[step.handler_role] }} · {{ step.handler_name }}</span>
                  <span class="timeline-time">{{ step.created_at | slice:0:19 }}</span>
                </div>
                <div class="timeline-status">
                  <span class="mini-badge" [style.background]="VisitStatusColor[step.from_status]">
                    {{ VisitStatusDisplay[step.from_status] }}
                  </span>
                  →
                  <span class="mini-badge" [style.background]="VisitStatusColor[step.to_status]">
                    {{ VisitStatusDisplay[step.to_status] }}
                  </span>
                  <span class="seq-tag">第 {{ step.sequence }} 步</span>
                </div>
                <div class="timeline-comment" *ngIf="step.comment">
                  <strong>备注：</strong>{{ step.comment }}
                </div>
              </div>
            </div>
          </div>
        </section>

        <section class="card" *ngIf="detail.attachments.length > 0 || canAddEvidence">
          <h3>证据附件</h3>
          <div class="attachment-list">
            <div class="attachment-item" *ngFor="let att of detail.attachments">
              <span class="att-icon">📎</span>
              <span class="att-name">{{ att.file_name }}</span>
              <span class="att-type">{{ att.evidence_type }}</span>
              <span class="att-size">{{ (att.file_size / 1024).toFixed(1) }} KB</span>
              <span class="att-time">{{ att.uploaded_at | slice:0:16 }}</span>
            </div>
            <div *ngIf="detail.attachments.length === 0" class="empty-tip">暂未上传证据</div>
          </div>
          <div *ngIf="canAddEvidence" class="add-evidence">
            <input type="text" [(ngModel)]="newEvidenceName" placeholder="文件名（模拟）" />
            <select [(ngModel)]="newEvidenceType">
              <option value="走访通知书">走访通知书</option>
              <option value="登记凭证">登记凭证</option>
              <option value="现场照片">现场照片</option>
              <option value="签字确认单">签字确认单</option>
              <option value="其他">其他</option>
            </select>
            <button class="btn btn-primary" (click)="addEvidence()">上传证据</button>
          </div>
        </section>

        <section class="card" *ngIf="detail.exceptions.length > 0 || canRaiseException">
          <h3>异常原因</h3>
          <div class="exception-list">
            <div class="exception-item" *ngFor="let exc of detail.exceptions">
              <div class="exc-header">
                <span class="exc-type">{{ exc.exception_type }}</span>
                <span class="exc-status" [class.resolved]="exc.resolved">
                  {{ exc.resolved ? '已解决' : '待处理' }}
                </span>
                <span class="exc-reporter">{{ exc.reporter_name }} · {{ exc.created_at | slice:0:16 }}</span>
              </div>
              <div class="exc-reason">{{ exc.reason }}</div>
            </div>
          </div>
          <div *ngIf="canRaiseException" class="add-exception">
            <select [(ngModel)]="newExceptionType">
              <option>缺材料</option>
              <option>超时逾期</option>
              <option>退回补正</option>
              <option>线上线下冲突</option>
              <option>重复回填</option>
              <option>其他</option>
            </select>
            <input type="text" [(ngModel)]="newExceptionReason" placeholder="异常原因描述" />
            <button class="btn btn-warning" (click)="addException()">登记异常</button>
          </div>
        </section>

        <section class="card">
          <h3>审计备注</h3>
          <div class="audit-list">
            <div class="audit-item" *ngFor="let n of detail.audit_notes">
              <div class="audit-header">
                <strong>{{ n.operator_name }}</strong>
                <span>{{ n.created_at | slice:0:19 }}</span>
              </div>
              <div class="audit-note">{{ n.note }}</div>
            </div>
            <div *ngIf="detail.audit_notes.length === 0" class="empty-tip">暂无审计备注</div>
          </div>
          <div class="add-audit">
            <textarea [(ngModel)]="newAuditNote" rows="2" placeholder="输入审计备注..."></textarea>
            <button class="btn btn-ghost" (click)="addAuditNote()">添加备注</button>
          </div>
        </section>
      </div>

      <div class="action-bar" *ngIf="availableActions.length > 0">
        <div class="action-tip">
          当前状态：<strong>{{ VisitStatusDisplay[detail.record.status] }}</strong>
          · 您的角色：<strong>{{ RoleDisplay[auth.currentRole!] }}</strong>
        </div>
        <div class="action-buttons">
          <ng-container *ngFor="let action of availableActions">
            <button
              [class]="'btn btn-' + action.style"
              (click)="executeAction(action.status)"
              [disabled]="actionLoading"
            >
              {{ action.label }}
            </button>
          </ng-container>
        </div>
      </div>

      <div class="modal-overlay" *ngIf="showActionModal" (click.self)="cancelAction()">
        <div class="modal">
          <h3>{{ actionModalTitle }}</h3>
          <div class="form-group">
            <label>处理意见 *</label>
            <textarea [(ngModel)]="actionComment" rows="3" placeholder="请输入处理意见..."></textarea>
          </div>
          <div class="form-group" *ngIf="needsExceptionReason">
            <label>异常/退回原因 *</label>
            <textarea [(ngModel)]="actionExceptionReason" rows="3" placeholder="请说明异常或需要补正的具体内容..."></textarea>
          </div>
          <div class="form-group" *ngIf="needsEvidence">
            <label>需要选择证据（已选 {{ selectedEvidenceIds.length }} 份）</label>
            <div class="evidence-select">
              <label *ngFor="let att of detail!.attachments">
                <input type="checkbox"
                  [value]="att.id"
                  [checked]="selectedEvidenceIds.includes(att.id)"
                  (change)="toggleEvidence(att.id)" />
                {{ att.file_name }} ({{ att.evidence_type }})
              </label>
            </div>
          </div>
          <div *ngIf="actionError" class="action-error">{{ actionError }}</div>
          <div class="form-actions">
            <button class="btn btn-ghost" (click)="cancelAction()">取消</button>
            <button class="btn btn-primary" (click)="confirmAction()" [disabled]="actionLoading">
              {{ actionLoading ? '提交中...' : '确认提交' }}
            </button>
          </div>
        </div>
      </div>
    </div>
    <div *ngIf="!detail && !loadError" class="loading">加载中...</div>
    <div *ngIf="loadError" class="loading error">
      {{ loadError }}
      <a routerLink=".." class="back-link">返回列表</a>
    </div>
  `,
  styles: [`
    .detail-container { max-width: 1200px; margin: 0 auto; }
    .detail-header {
      background: #fff; padding: 20px 24px; border-radius: 8px;
      box-shadow: 0 1px 3px rgba(0,0,0,0.08); margin-bottom: 16px;
    }
    .back-link { color: #1e40af; text-decoration: none; font-size: 13px; display: inline-block; margin-bottom: 12px; }
    .record-tags { display: flex; gap: 8px; flex-wrap: wrap; margin-bottom: 10px; }
    .status-badge { padding: 4px 12px; border-radius: 10px; color: #fff; font-size: 13px; font-weight: 500; }
    .risk-tag { padding: 3px 10px; border: 1px solid; border-radius: 4px; font-size: 12px; font-weight: 500; }
    .ver-tag { padding: 3px 10px; background: #f3f4f6; color: #374151; border-radius: 4px; font-size: 12px; }
    .batch-tag { padding: 2px 8px; background: #f3f4f6; border-radius: 3px; font-family: monospace; font-size: 12px; }
    .warn-tag { padding: 2px 8px; border-radius: 3px; font-size: 11px; }
    .warn-tag.overdue { background: #fee2e2; color: #dc2626; }
    .warn-tag.missing { background: #fef3c7; color: #d97706; }
    .record-meta { display: flex; gap: 16px; color: #6b7280; font-size: 12px; }
    .detail-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
    .card { background: #fff; padding: 20px; border-radius: 8px; box-shadow: 0 1px 3px rgba(0,0,0,0.08); }
    .card.full { grid-column: 1 / -1; }
    .card h3 { margin: 0 0 16px; font-size: 15px; color: #111827; border-bottom: 1px solid #f3f4f6; padding-bottom: 10px; }
    .info-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
    .info-item.full { grid-column: 1 / -1; }
    .info-label { font-size: 12px; color: #6b7280; margin-bottom: 3px; }
    .info-value { font-size: 14px; color: #111827; }
    .sub-text { font-size: 12px; color: #9ca3af; margin-left: 6px; }
    .timeline { position: relative; padding-left: 28px; }
    .timeline-item { position: relative; padding-bottom: 20px; }
    .timeline-dot {
      position: absolute; left: -28px; top: 4px;
      width: 14px; height: 14px; border-radius: 50%;
      background: #1e40af; border: 3px solid #fff; box-shadow: 0 0 0 1px #bfdbfe;
    }
    .timeline-line {
      position: absolute; left: -22px; top: 18px; bottom: 0;
      width: 2px; background: #e5e7eb;
    }
    .timeline-header {
      display: flex; align-items: center; gap: 10px; flex-wrap: wrap; margin-bottom: 6px;
    }
    .timeline-action { font-weight: 600; color: #1e40af; font-size: 14px; }
    .timeline-role { font-size: 12px; color: #6b7280; }
    .timeline-time { font-size: 12px; color: #9ca3af; margin-left: auto; }
    .timeline-status { display: flex; align-items: center; gap: 6px; font-size: 12px; }
    .mini-badge { padding: 2px 8px; border-radius: 8px; color: #fff; font-size: 11px; }
    .seq-tag {
      margin-left: 12px;
      padding: 2px 8px; background: #f3f4f6; border-radius: 10px; font-size: 11px; color: #6b7280;
    }
    .timeline-comment { margin-top: 6px; font-size: 13px; color: #374151; background: #f9fafb; padding: 8px 10px; border-radius: 4px; }
    .attachment-list { display: flex; flex-direction: column; gap: 8px; margin-bottom: 12px; }
    .attachment-item {
      display: flex; align-items: center; gap: 10px;
      padding: 8px 12px; background: #f9fafb; border-radius: 6px; font-size: 13px;
    }
    .att-icon { font-size: 16px; }
    .att-name { flex: 1; }
    .att-type { padding: 2px 8px; background: #e0e7ff; color: #4338ca; border-radius: 4px; font-size: 11px; }
    .att-size { color: #6b7280; font-size: 12px; }
    .att-time { color: #9ca3af; font-size: 12px; }
    .empty-tip { padding: 20px; text-align: center; color: #9ca3af; font-size: 13px; }
    .add-evidence, .add-exception, .add-audit {
      display: flex; gap: 8px; margin-top: 12px; padding-top: 12px; border-top: 1px solid #f3f4f6;
    }
    .add-evidence input, .add-evidence select, .add-exception input, .add-exception select,
    .add-audit textarea {
      padding: 8px 10px; border: 1px solid #d1d5db; border-radius: 6px; font-size: 13px;
    }
    .add-evidence input, .add-exception input { flex: 1; }
    .add-audit textarea { flex: 1; min-height: 40px; }
    .exception-list { display: flex; flex-direction: column; gap: 10px; }
    .exception-item {
      padding: 12px; background: #fef2f2; border-left: 3px solid #ef4444; border-radius: 4px;
    }
    .exc-header { display: flex; align-items: center; gap: 10px; margin-bottom: 6px; }
    .exc-type { font-weight: 600; color: #991b1b; font-size: 13px; }
    .exc-status { font-size: 11px; padding: 2px 8px; border-radius: 10px; background: #fee2e2; color: #dc2626; }
    .exc-status.resolved { background: #d1fae5; color: #065f46; }
    .exc-reporter { font-size: 12px; color: #6b7280; margin-left: auto; }
    .exc-reason { font-size: 13px; color: #374151; }
    .audit-list { display: flex; flex-direction: column; gap: 10px; margin-bottom: 12px; }
    .audit-item { padding: 10px 12px; background: #f9fafb; border-radius: 4px; }
    .audit-header { display: flex; justify-content: space-between; font-size: 12px; color: #6b7280; margin-bottom: 4px; }
    .audit-note { font-size: 13px; color: #111827; }
    .action-bar {
      position: sticky; bottom: 0; margin-top: 16px;
      background: #fff; padding: 16px 24px; border-radius: 8px;
      box-shadow: 0 -2px 10px rgba(0,0,0,0.08);
      display: flex; justify-content: space-between; align-items: center; gap: 16px;
    }
    .action-tip { font-size: 13px; color: #6b7280; }
    .action-tip strong { color: #111827; }
    .action-buttons { display: flex; gap: 10px; }
    .btn { padding: 10px 20px; border-radius: 6px; font-size: 14px; border: none; cursor: pointer; font-weight: 500; }
    .btn-primary { background: #1e40af; color: #fff; }
    .btn-primary:hover { background: #1e3a8a; }
    .btn-success { background: #10b981; color: #fff; }
    .btn-warning { background: #f59e0b; color: #fff; }
    .btn-ghost { background: transparent; color: #6b7280; border: 1px solid #d1d5db; }
    .btn:disabled { opacity: 0.5; cursor: not-allowed; }
    .loading { padding: 60px; text-align: center; color: #6b7280; }
    .loading.error { color: #dc2626; }
    .loading .back-link { display: block; margin-top: 12px; }
    .modal-overlay {
      position: fixed; inset: 0; background: rgba(0,0,0,0.5);
      display: flex; align-items: center; justify-content: center; z-index: 100;
    }
    .modal {
      background: #fff; border-radius: 10px; padding: 28px; width: 520px;
    }
    .modal h3 { margin: 0 0 20px; }
    .form-group { display: flex; flex-direction: column; gap: 6px; margin-bottom: 14px; }
    .form-group label { font-size: 13px; color: #374151; font-weight: 500; }
    .form-group input, .form-group textarea, .form-group select {
      padding: 8px 10px; border: 1px solid #d1d5db; border-radius: 6px; font-size: 13px;
    }
    .evidence-select { display: flex; flex-direction: column; gap: 6px; padding: 10px; background: #f9fafb; border-radius: 6px; }
    .evidence-select label { display: flex; align-items: center; gap: 8px; font-weight: normal; font-size: 13px; }
    .action-error {
      padding: 10px 12px; background: #fef2f2; color: #dc2626;
      border-radius: 6px; font-size: 13px; margin-bottom: 14px;
    }
    .form-actions { display: flex; justify-content: flex-end; gap: 10px; margin-top: 16px; }
  `],
})
export class VisitDetailComponent implements OnInit {
  readonly VisitStatusDisplay = VisitStatusDisplay;
  readonly VisitStatusColor = VisitStatusColor;
  readonly RiskLevelDisplay = RiskLevelDisplay;
  readonly RiskLevelColor = RiskLevelColor;
  readonly VerificationStatusDisplay = VerificationStatusDisplay;
  readonly RoleDisplay = RoleDisplay;

  detail: VisitRecordDetail | null = null;
  loadError = '';
  availableActions: { status: VisitStatus; label: string; style: string }[] = [];

  showActionModal = false;
  actionModalTitle = '';
  pendingAction: VisitStatus | null = null;
  actionComment = '';
  actionExceptionReason = '';
  actionError = '';
  actionLoading = false;
  needsEvidence = false;
  needsExceptionReason = false;
  selectedEvidenceIds: string[] = [];

  newEvidenceName = '';
  newEvidenceType = '现场照片';
  newExceptionType = '缺材料';
  newExceptionReason = '';
  newAuditNote = '';

  constructor(
    private route: ActivatedRoute,
    private visitService: VisitService,
    public auth: AuthService
  ) {}

  ngOnInit() {
    const id = this.route.snapshot.params['id'];
    this.loadDetail(id);
  }

  loadDetail(id: string) {
    this.visitService.getDetail(id).subscribe({
      next: (d) => {
        this.detail = d;
        this.computeActions();
      },
      error: (e) => {
        this.loadError = e.error?.message || '加载失败，请检查权限';
      },
    });
  }

  computeActions() {
    if (!this.detail) return;
    const actions: { status: VisitStatus; label: string; style: string }[] = [];
    const { status } = this.detail.record;
    const role = this.auth.currentRole;

    if (role === 'dispatcher' && status === 'pending_dispatch') {
      actions.push({ status: 'processing', label: '派发给民警处理', style: 'primary' });
    }
    if (role === 'police_officer' && status === 'processing' &&
        this.detail.record.current_handler_id === this.auth.currentUser?.id) {
      actions.push({ status: 'closed', label: '核验完成归档', style: 'success' });
      actions.push({ status: 'pending_dispatch', label: '退回接警员补正', style: 'warning' });
    }
    this.availableActions = actions;
  }

  isLast(seq: number): boolean {
    if (!this.detail) return true;
    return seq === this.detail.processing_history.length;
  }

  get canAddEvidence(): boolean {
    if (!this.detail) return false;
    const role = this.auth.currentRole;
    const s = this.detail.record.status;
    return (role === 'dispatcher' && s === 'pending_dispatch') ||
           (role === 'police_officer' && s === 'processing' &&
            this.detail.record.current_handler_id === this.auth.currentUser?.id);
  }

  get canRaiseException(): boolean {
    return this.canAddEvidence;
  }

  addEvidence() {
    if (!this.detail || !this.newEvidenceName.trim()) return;
    this.visitService.addAttachment(this.detail.record.id, {
      file_name: this.newEvidenceName,
      file_type: 'image/jpeg',
      file_size: 1024 * (Math.floor(Math.random() * 500) + 10),
      evidence_type: this.newEvidenceType,
    }).subscribe({
      next: () => {
        this.newEvidenceName = '';
        this.loadDetail(this.detail!.record.id);
      },
      error: (e) => alert('上传失败: ' + (e.error?.message || e.message)),
    });
  }

  toggleEvidence(id: string) {
    const idx = this.selectedEvidenceIds.indexOf(id);
    if (idx >= 0) this.selectedEvidenceIds.splice(idx, 1);
    else this.selectedEvidenceIds.push(id);
  }

  addException() {
    if (!this.detail || !this.newExceptionReason.trim()) return;
    this.visitService.addException(this.detail.record.id, {
      exception_type: this.newExceptionType,
      reason: this.newExceptionReason,
    }).subscribe({
      next: () => {
        this.newExceptionReason = '';
        this.loadDetail(this.detail!.record.id);
      },
      error: (e) => alert('登记失败: ' + (e.error?.message || e.message)),
    });
  }

  addAuditNote() {
    if (!this.detail || !this.newAuditNote.trim()) return;
    this.visitService.addAuditNote(this.detail.record.id, {
      note: this.newAuditNote,
    }).subscribe({
      next: () => {
        this.newAuditNote = '';
        this.loadDetail(this.detail!.record.id);
      },
      error: (e) => alert('添加失败: ' + (e.error?.message || e.message)),
    });
  }

  executeAction(target: VisitStatus) {
    if (!this.detail) return;
    this.pendingAction = target;
    this.selectedEvidenceIds = [];
    this.actionComment = '';
    this.actionExceptionReason = '';
    this.actionError = '';
    const statusMap: Record<string, string> = {
      processing: '派发走访记录',
      closed: '核验完成并归档',
      pending_dispatch: '退回补正',
    };
    this.actionModalTitle = statusMap[target] || '状态变更';
    this.needsEvidence = target !== 'pending_dispatch' && target !== 'processing' || target === 'processing';
    this.needsEvidence = (target === 'processing') || (target === 'closed');
    this.needsExceptionReason = target === 'pending_dispatch';
    this.showActionModal = true;
  }

  cancelAction() {
    this.showActionModal = false;
    this.pendingAction = null;
  }

  confirmAction() {
    if (!this.detail || !this.pendingAction) return;
    if (this.needsExceptionReason && !this.actionExceptionReason.trim()) {
      this.actionError = '请填写退回/异常原因';
      return;
    }
    if (this.needsEvidence && this.selectedEvidenceIds.length === 0 && this.pendingAction === 'processing') {
      this.actionError = '派发前需上传并选择至少1份证据（走访通知书或登记凭证）';
      return;
    }
    if (this.needsEvidence && this.selectedEvidenceIds.length < 2 && this.pendingAction === 'closed') {
      this.actionError = '归档需上传并选择至少2份证据（现场照片、签字确认单等）';
      return;
    }

    this.actionLoading = true;
    this.actionError = '';

    const req: UpdateStatusRequest = {
      target_status: this.pendingAction,
      expected_version: this.detail.record.version,
      comment: this.actionComment || undefined,
      evidence_ids: this.selectedEvidenceIds.length > 0 ? this.selectedEvidenceIds : undefined,
      exception_reason: this.actionExceptionReason || undefined,
    };

    this.visitService.updateStatus(this.detail.record.id, req).subscribe({
      next: () => {
        this.actionLoading = false;
        this.showActionModal = false;
        this.pendingAction = null;
        this.loadDetail(this.detail!.record.id);
      },
      error: (e) => {
        this.actionLoading = false;
        const err = e.error;
        if (err?.detail) {
          if (err.detail.actor) {
            this.actionError = `状态冲突：当前状态为 ${err.detail.current}，期望 ${err.detail.expected}，需 ${err.detail.actor} 补正`;
          } else if (err.detail.evidence) {
            this.actionError = `缺少必填证据：${err.detail.evidence}`;
          } else {
            this.actionError = err.message || '操作失败';
          }
        } else {
          this.actionError = err?.message || e.message || '操作失败，请刷新后重试';
        }
        if (e.status === 409 && !this.actionError) {
          this.actionError = '记录已被其他用户修改，请刷新页面后重试（版本冲突）';
        }
      },
    });
  }
}
