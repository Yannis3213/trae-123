import { html, css, LitElement } from 'lit';
import { customElement, state, property } from 'lit/decorators.js';
import { reportsApi, auditApi, correctionsApi } from '../services/api';
import { authStore } from '../store/auth';
import {
  formatDate,
  formatDateTime,
  formatFileSize,
  getStatusText,
  getStatusClass,
  getActionText,
  getRoleText,
  getStageText,
  getFileIcon,
} from '../utils/format';
import type { ProgressReportDetail, AuditLog, Correction, Attachment, StatusUpdateRequest, CorrectionRequest } from '../types';
import '../styles/global.css';

@customElement('report-detail')
export class ReportDetail extends LitElement {
  @property({ type: Number })
  reportId: number = 0;

  @state()
  private report: ProgressReportDetail | null = null;

  @state()
  private auditLogs: AuditLog[] = [];

  @state()
  private corrections: Correction[] = [];

  @state()
  private loading = false;

  @state()
  private error = '';

  @state()
  private actionLoading = '';

  @state()
  private showRejectModal = false;

  @state()
  private rejectComment = '';

  @state()
  private rejectAnomalyReason = '';

  @state()
  private rejectAttachmentIds: number[] = [];

  @state()
  private showCorrectionModal = false;

  @state()
  private correctionReason = '';

  @state()
  private correctionContent = '';

  @state()
  private correctionAnomalyReason = '';

  @state()
  private correctionAttachmentIds: number[] = [];

  @state()
  private showResolveModal = false;

  @state()
  private resolveContent = '';

  @state()
  private resolveAttachmentIds: number[] = [];

  @state()
  private selectedCorrectionId: number | null = null;

  @state()
  private uploadingAttachment = false;

  @state()
  private activeTab: 'info' | 'attachments' | 'corrections' | 'audit' = 'info';

  static styles = css`
    .back-btn {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      color: #1890ff;
      cursor: pointer;
      margin-bottom: 16px;
      font-size: 14px;
    }

    .back-btn:hover {
      text-decoration: underline;
    }

    .detail-header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      margin-bottom: 24px;
      padding-bottom: 16px;
      border-bottom: 1px solid #f0f0f0;
    }

    .detail-title {
      font-size: 20px;
      font-weight: 600;
      color: #1a1a1a;
      margin-bottom: 8px;
    }

    .detail-meta {
      font-size: 14px;
      color: #666;
      display: flex;
      gap: 16px;
      align-items: center;
      flex-wrap: wrap;
    }

    .status-tag {
      display: inline-block;
      padding: 4px 12px;
      font-size: 14px;
      border-radius: 4px;
      font-weight: 500;
    }

    .status-draft {
      background: #f5f5f5;
      color: #666;
    }

    .status-pending {
      background: #e6f7ff;
      color: #1890ff;
    }

    .status-reviewed {
      background: #f6ffed;
      color: #52c41a;
    }

    .status-archived {
      background: #f0f0f0;
      color: #666;
    }

    .status-synced {
      background: #e6fffb;
      color: #13c2c2;
    }

    .status-correction {
      background: #fff7e6;
      color: #fa8c16;
    }

    .business-line-tag {
      display: inline-block;
      padding: 2px 8px;
      font-size: 12px;
      border-radius: 4px;
      background: #f0f5ff;
      color: #1890ff;
    }

    .action-buttons {
      display: flex;
      gap: 12px;
      flex-wrap: wrap;
    }

    .btn {
      padding: 8px 16px;
      font-size: 14px;
      border: 1px solid #d9d9d9;
      border-radius: 4px;
      cursor: pointer;
      background: #fff;
    }

    .btn-sm {
      padding: 4px 12px;
      font-size: 13px;
    }

    .btn-primary {
      background: #1890ff;
      color: #fff;
      border-color: #1890ff;
    }

    .btn-primary:hover {
      background: #40a9ff;
    }

    .btn-danger {
      background: #ff4d4f;
      color: #fff;
      border-color: #ff4d4f;
    }

    .btn-danger:hover {
      background: #ff7875;
    }

    .btn-warning {
      background: #faad14;
      color: #fff;
      border-color: #faad14;
    }

    .btn-warning:hover {
      background: #ffc53d;
    }

    .btn:disabled {
      opacity: 0.5;
      cursor: not-allowed;
    }

    .tabs {
      display: flex;
      gap: 4px;
      border-bottom: 1px solid #f0f0f0;
      margin-bottom: 16px;
    }

    .tab-item {
      padding: 10px 20px;
      cursor: pointer;
      font-size: 14px;
      color: #666;
      border-bottom: 2px solid transparent;
      margin-bottom: -1px;
    }

    .tab-item.active {
      color: #1890ff;
      border-bottom-color: #1890ff;
      font-weight: 500;
    }

    .tab-item:hover {
      color: #1890ff;
    }

    .card {
      background: #fff;
      border-radius: 8px;
      box-shadow: 0 1px 3px rgba(0, 0, 0, 0.1);
      padding: 24px;
      margin-bottom: 24px;
    }

    .section-title {
      font-size: 16px;
      font-weight: 600;
      margin-bottom: 16px;
      padding-bottom: 8px;
      border-bottom: 1px solid #f0f0f0;
      display: flex;
      justify-content: space-between;
      align-items: center;
    }

    .detail-grid {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 12px 24px;
    }

    .detail-item {
      display: flex;
      gap: 8px;
    }

    .detail-label {
      color: #666;
      min-width: 100px;
      flex-shrink: 0;
    }

    .detail-value {
      color: #333;
      flex: 1;
      word-break: break-word;
    }

    .content-block {
      line-height: 1.8;
      color: #333;
    }

    .timeline {
      position: relative;
      padding-left: 24px;
    }

    .timeline::before {
      content: '';
      position: absolute;
      left: 6px;
      top: 0;
      bottom: 0;
      width: 2px;
      background: #e8e8e8;
    }

    .timeline-item {
      position: relative;
      margin-bottom: 16px;
      padding-bottom: 4px;
    }

    .timeline-item::before {
      content: '';
      position: absolute;
      left: -22px;
      top: 6px;
      width: 10px;
      height: 10px;
      border-radius: 50%;
      background: #1890ff;
      border: 2px solid #fff;
      box-shadow: 0 0 0 2px #1890ff;
    }

    .timeline-time {
      font-size: 12px;
      color: #999;
      margin-bottom: 4px;
    }

    .timeline-content {
      font-size: 14px;
      color: #333;
    }

    .timeline-user {
      font-weight: 500;
      color: #1890ff;
    }

    .timeline-remark {
      margin-top: 4px;
      padding: 8px 12px;
      background: #f5f5f5;
      border-radius: 4px;
      font-size: 13px;
      color: #666;
    }

    .alert {
      padding: 12px 16px;
      border-radius: 4px;
      margin-bottom: 16px;
    }

    .alert-warning {
      background: #fffbe6;
      border: 1px solid #ffe58f;
      color: #d48806;
    }

    .alert-error {
      background: #fff2f0;
      border: 1px solid #ffccc7;
      color: #cf1322;
    }

    .alert-info {
      background: #e6f7ff;
      border: 1px solid #91d5ff;
      color: #0050b3;
    }

    .loading,
    .empty {
      text-align: center;
      padding: 48px;
      color: #999;
    }

    .error {
      background: #fff2f0;
      border: 1px solid #ffccc7;
      color: #cf1322;
      padding: 12px 16px;
      border-radius: 4px;
      margin-bottom: 16px;
    }

    .modal-overlay {
      position: fixed;
      top: 0;
      left: 0;
      right: 0;
      bottom: 0;
      background: rgba(0, 0, 0, 0.5);
      display: flex;
      align-items: center;
      justify-content: center;
      z-index: 1000;
    }

    .modal {
      background: #fff;
      border-radius: 8px;
      width: 90%;
      max-width: 600px;
      max-height: 80vh;
      overflow-y: auto;
    }

    .modal-header {
      padding: 16px 24px;
      border-bottom: 1px solid #f0f0f0;
      display: flex;
      justify-content: space-between;
      align-items: center;
    }

    .modal-title {
      font-size: 16px;
      font-weight: 600;
    }

    .modal-close {
      background: none;
      border: none;
      font-size: 20px;
      cursor: pointer;
      color: #999;
    }

    .modal-body {
      padding: 24px;
    }

    .modal-footer {
      padding: 16px 24px;
      border-top: 1px solid #f0f0f0;
      display: flex;
      justify-content: flex-end;
      gap: 12px;
    }

    .form-item {
      margin-bottom: 16px;
    }

    .form-label {
      display: block;
      margin-bottom: 6px;
      font-size: 14px;
      font-weight: 500;
      color: #333;
    }

    .form-label .required {
      color: #ff4d4f;
      margin-right: 4px;
    }

    .form-input,
    .form-textarea,
    .form-select {
      width: 100%;
      padding: 8px 12px;
      font-size: 14px;
      border: 1px solid #d9d9d9;
      border-radius: 4px;
      font-family: inherit;
      box-sizing: border-box;
    }

    .form-textarea {
      min-height: 100px;
      resize: vertical;
    }

    .attachment-section {
      margin-bottom: 16px;
    }

    .stage-group-title {
      font-size: 15px;
      font-weight: 500;
      color: #333;
      margin-bottom: 12px;
      padding-left: 10px;
      border-left: 3px solid #1890ff;
    }

    .upload-area {
      border: 2px dashed #d9d9d9;
      border-radius: 8px;
      padding: 20px;
      text-align: center;
      cursor: pointer;
      transition: all 0.2s;
      margin-bottom: 16px;
    }

    .upload-area:hover {
      border-color: #1890ff;
      background: #e6f7ff;
    }

    .upload-area.disabled {
      opacity: 0.5;
      cursor: not-allowed;
    }

    .upload-icon {
      font-size: 28px;
      color: #8c8c8c;
      margin-bottom: 6px;
    }

    .upload-hint {
      color: #8c8c8c;
      font-size: 13px;
    }

    .attachment-list {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }

    .attachment-item {
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 12px;
      background: #fafafa;
      border: 1px solid #f0f0f0;
      border-radius: 6px;
      transition: all 0.2s;
    }

    .attachment-item:hover {
      background: #f5f5f5;
    }

    .attachment-item.selected {
      background: #e6f7ff;
      border-color: #1890ff;
    }

    .attachment-icon {
      width: 40px;
      height: 40px;
      display: flex;
      align-items: center;
      justify-content: center;
      background: #e6f7ff;
      border-radius: 6px;
      font-size: 18px;
      color: #1890ff;
      flex-shrink: 0;
    }

    .attachment-info {
      flex: 1;
      min-width: 0;
    }

    .attachment-name {
      font-size: 14px;
      color: #262626;
      margin-bottom: 2px;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .attachment-meta {
      font-size: 12px;
      color: #8c8c8c;
    }

    .attachment-stage-tag {
      display: inline-block;
      padding: 2px 8px;
      background: #f0f5ff;
      color: #1890ff;
      border-radius: 4px;
      font-size: 12px;
      margin-right: 8px;
    }

    .attachment-actions {
      display: flex;
      gap: 8px;
      flex-shrink: 0;
    }

    .attachment-download {
      color: #1890ff;
      cursor: pointer;
      padding: 4px 8px;
      font-size: 13px;
      text-decoration: none;
    }

    .attachment-download:hover {
      background: #e6f7ff;
      border-radius: 4px;
    }

    .attachment-delete {
      color: #ff4d4f;
      cursor: pointer;
      padding: 4px 8px;
      font-size: 13px;
    }

    .attachment-delete:hover {
      background: #fff1f0;
      border-radius: 4px;
    }

    .attachment-checkbox {
      cursor: pointer;
    }

    .correction-item {
      padding: 16px;
      border: 1px solid #f0f0f0;
      border-radius: 6px;
      margin-bottom: 16px;
    }

    .correction-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 12px;
    }

    .correction-no {
      font-weight: 600;
      color: #333;
    }

    .correction-status {
      font-size: 12px;
      padding: 2px 8px;
      border-radius: 4px;
    }

    .correction-pending {
      background: #fff7e6;
      color: #fa8c16;
    }

    .correction-resolved {
      background: #f6ffed;
      color: #52c41a;
    }

    .correction-reason {
      font-size: 14px;
      color: #333;
      margin-bottom: 8px;
      font-weight: 500;
    }

    .correction-content {
      font-size: 13px;
      color: #666;
      background: #f5f5f5;
      padding: 8px 12px;
      border-radius: 4px;
      margin-bottom: 8px;
    }

    .correction-anomaly {
      font-size: 13px;
      color: #d48806;
      background: #fffbe6;
      padding: 8px 12px;
      border-radius: 4px;
      margin-bottom: 8px;
    }

    .correction-resolved-content {
      font-size: 13px;
      color: #52c41a;
      background: #f6ffed;
      padding: 8px 12px;
      border-radius: 4px;
      margin-bottom: 8px;
    }

    .correction-meta {
      font-size: 12px;
      color: #999;
      margin-top: 8px;
      display: flex;
      gap: 16px;
      flex-wrap: wrap;
    }

    .correction-attachments {
      margin-top: 12px;
      padding-top: 12px;
      border-top: 1px dashed #f0f0f0;
    }

    .correction-attachments-title {
      font-size: 13px;
      font-weight: 500;
      color: #666;
      margin-bottom: 8px;
    }

    .stage-flow {
      display: flex;
      gap: 8px;
      align-items: center;
      margin-bottom: 20px;
      padding: 16px;
      background: #fafafa;
      border-radius: 8px;
    }

    .stage-node {
      flex: 1;
      text-align: center;
      padding: 8px;
      border-radius: 6px;
      position: relative;
    }

    .stage-node.active {
      background: #e6f7ff;
      color: #1890ff;
      font-weight: 500;
    }

    .stage-node.completed {
      background: #f6ffed;
      color: #52c41a;
    }

    .stage-arrow {
      color: #d9d9d9;
      font-size: 18px;
    }

    .hidden-input {
      display: none;
    }

    .previous-stage-card {
      background: #fafafa;
      border-left: 4px solid #1890ff;
      padding: 16px;
      border-radius: 0 6px 6px 0;
      margin-bottom: 16px;
    }

    .previous-stage-title {
      font-size: 14px;
      font-weight: 500;
      color: #1890ff;
      margin-bottom: 8px;
    }

    .previous-stage-content {
      font-size: 13px;
      color: #666;
      line-height: 1.6;
    }

    .checkbox-label {
      display: flex;
      align-items: center;
      gap: 6px;
      cursor: pointer;
      font-size: 13px;
      color: #666;
      margin-bottom: 8px;
    }
  `;

  connectedCallback() {
    super.connectedCallback();
    this.loadData();
  }

  updated(changedProperties: Map<string, unknown>) {
    if (changedProperties.has('reportId') && this.reportId) {
      this.loadData();
    }
  }

  private async loadData() {
    if (!this.reportId) return;
    this.loading = true;
    this.error = '';
    try {
      const [report, logs, corrections] = await Promise.all([
        reportsApi.get(this.reportId),
        auditApi.getReportLogs(this.reportId),
        correctionsApi.getReportCorrections(this.reportId),
      ]);
      this.report = report;
      this.auditLogs = logs;
      this.corrections = corrections;
    } catch (err) {
      this.error = err instanceof Error ? err.message : '加载失败';
    } finally {
      this.loading = false;
    }
  }

  private getAttachmentsByStage(stage: string): Attachment[] {
    return this.report?.attachments?.filter(a => a.stage === stage) || [];
  }

  private getPreviousStage(): string | null {
    const stages = ['registration', 'verification', 'archiving'];
    if (!this.report) return null;
    const currentIdx = stages.indexOf(this.report.business_line);
    if (currentIdx <= 0) return null;
    return stages[currentIdx - 1];
  }

  private getCurrentStage(): string {
    return this.report?.business_line || 'registration';
  }

  private canUploadAtCurrentStage(): boolean {
    const role = authStore.getRole();
    const allowedRoles: Record<string, string[]> = {
      registration: ['progress_registrar'],
      verification: ['review_supervisor'],
      archiving: ['review_chief'],
    };
    const stage = this.getCurrentStage();
    return allowedRoles[stage]?.includes(role) || false;
  }

  private async handleFileSelect(e: Event) {
    const target = e.target as HTMLInputElement;
    const files = target.files;
    if (files && files.length > 0) {
      await this.uploadAttachments(Array.from(files));
    }
    target.value = '';
  }

  private async uploadAttachments(files: File[]) {
    this.uploadingAttachment = true;
    const stage = this.getCurrentStage();
    try {
      for (const file of files) {
        await reportsApi.uploadAttachment(this.reportId, file, stage);
      }
      await this.loadData();
    } catch (err) {
      alert(err instanceof Error ? err.message : '上传失败');
    } finally {
      this.uploadingAttachment = false;
    }
  }

  private async deleteAttachment(id: number) {
    if (!confirm('确定要删除该附件吗？')) return;
    try {
      await reportsApi.deleteAttachment(id);
      await this.loadData();
    } catch (err) {
      alert(err instanceof Error ? err.message : '删除失败');
    }
  }

  private downloadAttachment(id: number) {
    window.open(reportsApi.downloadAttachment(id), '_blank');
  }

  private toggleAttachmentSelection(attachmentId: number, field: 'reject' | 'correction' | 'resolve') {
    let ids: number[];
    if (field === 'reject') {
      ids = [...this.rejectAttachmentIds];
    } else if (field === 'correction') {
      ids = [...this.correctionAttachmentIds];
    } else {
      ids = [...this.resolveAttachmentIds];
    }

    const idx = ids.indexOf(attachmentId);
    if (idx >= 0) {
      ids.splice(idx, 1);
    } else {
      ids.push(attachmentId);
    }

    if (field === 'reject') {
      this.rejectAttachmentIds = ids;
    } else if (field === 'correction') {
      this.correctionAttachmentIds = ids;
    } else {
      this.resolveAttachmentIds = ids;
    }
  }

  private handleBack() {
    this.dispatchEvent(new CustomEvent('back'));
  }

  private handleEdit() {
    this.dispatchEvent(new CustomEvent('edit-report', { detail: { id: this.reportId } }));
  }

  private async handleSubmit() {
    if (!this.report) return;
    this.actionLoading = 'submit';
    try {
      await reportsApi.submit(this.reportId);
      this.dispatchEvent(new CustomEvent('status-changed'));
    } catch (err) {
      alert(err instanceof Error ? err.message : '操作失败');
    } finally {
      this.actionLoading = '';
    }
  }

  private async handleReview() {
    if (!this.report) return;
    this.actionLoading = 'review';
    try {
      await reportsApi.review(this.reportId, '审核通过');
      this.dispatchEvent(new CustomEvent('status-changed'));
    } catch (err) {
      alert(err instanceof Error ? err.message : '操作失败');
    } finally {
      this.actionLoading = '';
    }
  }

  private openRejectModal() {
    this.rejectComment = '';
    this.rejectAnomalyReason = '';
    this.rejectAttachmentIds = [];
    this.showRejectModal = true;
  }

  private closeRejectModal() {
    this.showRejectModal = false;
    this.rejectComment = '';
    this.rejectAnomalyReason = '';
    this.rejectAttachmentIds = [];
  }

  private async handleReject() {
    if (!this.report) return;
    if (!this.rejectComment.trim()) {
      alert('请填写退回原因');
      return;
    }
    this.actionLoading = 'reject';
    try {
      const data: StatusUpdateRequest = {
        comment: this.rejectComment,
        anomaly_reason: this.rejectAnomalyReason || undefined,
        attachment_ids: this.rejectAttachmentIds.length > 0 ? this.rejectAttachmentIds : undefined,
      };
      await reportsApi.reject(this.reportId, data);
      this.closeRejectModal();
      this.dispatchEvent(new CustomEvent('status-changed'));
    } catch (err) {
      alert(err instanceof Error ? err.message : '操作失败');
    } finally {
      this.actionLoading = '';
    }
  }

  private async handleArchive() {
    if (!this.report) return;
    this.actionLoading = 'archive';
    try {
      await reportsApi.archive(this.reportId, '复核归档');
      this.dispatchEvent(new CustomEvent('status-changed'));
    } catch (err) {
      alert(err instanceof Error ? err.message : '操作失败');
    } finally {
      this.actionLoading = '';
    }
  }

  private async handleSync() {
    if (!this.report) return;
    this.actionLoading = 'sync';
    try {
      await reportsApi.sync(this.reportId, '已同步');
      this.loadData();
    } catch (err) {
      alert(err instanceof Error ? err.message : '操作失败');
    } finally {
      this.actionLoading = '';
    }
  }

  private openCorrectionModal() {
    this.correctionReason = '';
    this.correctionContent = '';
    this.correctionAnomalyReason = '';
    this.correctionAttachmentIds = [];
    this.showCorrectionModal = true;
  }

  private closeCorrectionModal() {
    this.showCorrectionModal = false;
    this.correctionReason = '';
    this.correctionContent = '';
    this.correctionAnomalyReason = '';
    this.correctionAttachmentIds = [];
  }

  private async handleCreateCorrection() {
    if (!this.report || !this.correctionReason.trim()) {
      alert('请填写补正原因');
      return;
    }
    this.actionLoading = 'correction';
    try {
      const data: CorrectionRequest = {
        reason: this.correctionReason,
        content: this.correctionContent || undefined,
        anomaly_reason: this.correctionAnomalyReason || undefined,
        attachment_ids: this.correctionAttachmentIds.length > 0 ? this.correctionAttachmentIds : undefined,
      };
      await correctionsApi.create(this.reportId, data);
      this.closeCorrectionModal();
      this.loadData();
    } catch (err) {
      alert(err instanceof Error ? err.message : '操作失败');
    } finally {
      this.actionLoading = '';
    }
  }

  private openResolveModal(correctionId: number) {
    this.selectedCorrectionId = correctionId;
    this.resolveContent = '';
    this.resolveAttachmentIds = [];
    this.showResolveModal = true;
  }

  private closeResolveModal() {
    this.showResolveModal = false;
    this.selectedCorrectionId = null;
    this.resolveContent = '';
    this.resolveAttachmentIds = [];
  }

  private async handleResolveCorrection() {
    if (!this.selectedCorrectionId) return;
    if (!this.resolveContent.trim()) {
      alert('请填写补正内容说明');
      return;
    }
    this.actionLoading = 'resolve';
    try {
      const data: CorrectionRequest = {
        reason: '补正完成',
        content: this.resolveContent,
        attachment_ids: this.resolveAttachmentIds.length > 0 ? this.resolveAttachmentIds : undefined,
      };
      await correctionsApi.resolve(this.selectedCorrectionId, data);
      this.closeResolveModal();
      this.loadData();
    } catch (err) {
      alert(err instanceof Error ? err.message : '操作失败');
    } finally {
      this.actionLoading = '';
    }
  }

  private renderStageFlow() {
    const stages = [
      { key: 'registration', label: '进度报告登记' },
      { key: 'verification', label: '过程核验' },
      { key: 'archiving', label: '复核归档' },
    ];
    const current = this.getCurrentStage();
    const status = this.report?.status || 'pending_review';

    const getNodeClass = (stage: string) => {
      const currentIdx = stages.findIndex(s => s.key === current);
      const stageIdx = stages.findIndex(s => s.key === stage);
      if (status === 'archived' || status === 'synced') {
        return 'completed';
      }
      if (stageIdx < currentIdx) return 'completed';
      if (stageIdx === currentIdx) return 'active';
      return '';
    };

    return html`
      <div class="stage-flow">
        ${stages.map((s, idx) => html`
          <div class="stage-node ${getNodeClass(s.key)}">
            ${s.label}
          </div>
          ${idx < stages.length - 1 ? html`<div class="stage-arrow">→</div>` : ''}
        `)}
      </div>
    `;
  }

  private renderAttachmentList(attachments: Attachment[], showCheckbox?: boolean, checkboxField?: 'reject' | 'correction' | 'resolve', selectedIds?: number[]) {
    if (attachments.length === 0) {
      return html`<div class="empty" style="padding: 24px;">暂无附件</div>`;
    }

    return html`
      <div class="attachment-list">
        ${attachments.map(att => {
          const isSelected = selectedIds?.includes(att.id);
          return html`
            <div class="attachment-item ${isSelected ? 'selected' : ''}">
              ${showCheckbox && checkboxField ? html`
                <input
                  type="checkbox"
                  class="attachment-checkbox"
                  ?checked=${isSelected}
                  @change=${() => this.toggleAttachmentSelection(att.id, checkboxField)}
                />
              ` : ''}
              <div class="attachment-icon">${getFileIcon(att.file_type)}</div>
              <div class="attachment-info">
                <div class="attachment-name">${att.file_name}</div>
                <div class="attachment-meta">
                  <span class="attachment-stage-tag">${getStageText(att.stage)}</span>
                  ${formatFileSize(att.file_size || 0)} · ${formatDateTime(att.created_at)}
                </div>
              </div>
              <div class="attachment-actions">
                <a
                  class="attachment-download"
                  href="javascript:void(0)"
                  @click=${() => this.downloadAttachment(att.id)}
                >
                  下载
                </a>
                ${att.uploaded_by === authStore.getUser()?.id || authStore.getRole() === 'review_chief' ? html`
                  <div class="attachment-delete" @click=${() => this.deleteAttachment(att.id)}>
                    删除
                  </div>
                ` : ''}
              </div>
            </div>
          `;
        })}
      </div>
    `;
  }

  private renderAttachmentSection() {
    const prevStage = this.getPreviousStage();
    const currentStage = this.getCurrentStage();
    const canUpload = this.canUploadAtCurrentStage();

    return html`
      ${prevStage ? html`
        <div class="attachment-section">
          <div class="stage-group-title">上一环节材料（${getStageText(prevStage)}）</div>
          ${this.renderAttachmentList(this.getAttachmentsByStage(prevStage))}
        </div>
      ` : ''}

      <div class="attachment-section">
        <div class="stage-group-title">当前环节材料（${getStageText(currentStage)}）</div>
        ${this.renderAttachmentList(this.getAttachmentsByStage(currentStage))}
        ${canUpload ? html`
          <div
            class="upload-area ${this.uploadingAttachment ? 'disabled' : ''}"
            @click=${() => this.uploadingAttachment ? null : this.shadowRoot?.querySelector('#detailFileInput')?.dispatchEvent(new MouseEvent('click'))}
          >
            <div class="upload-icon">📎</div>
            <div class="upload-hint">
              ${this.uploadingAttachment ? '上传中...' : '点击上传当前环节证据材料'}
            </div>
          </div>
          <input
            type="file"
            id="detailFileInput"
            class="hidden-input"
            multiple
            @change=${this.handleFileSelect}
            ?disabled=${this.uploadingAttachment}
          />
        ` : ''}
      </div>

      ${['registration', 'verification', 'archiving'].filter(s => s !== prevStage && s !== currentStage).map(stage => {
        const atts = this.getAttachmentsByStage(stage);
        if (atts.length === 0) return '';
        return html`
          <div class="attachment-section">
            <div class="stage-group-title">${getStageText(stage)}材料</div>
            ${this.renderAttachmentList(atts)}
          </div>
        `;
      })}
    `;
  }

  private renderCorrections() {
    if (this.corrections.length === 0) {
      return html`<div class="empty" style="padding: 24px;">暂无补正记录</div>`;
    }

    return html`
      ${this.corrections.map(c => html`
        <div class="correction-item">
          <div class="correction-header">
            <span class="correction-no">${c.correction_no}</span>
            <div style="display:flex; gap:8px; align-items:center;">
              <span class="attachment-stage-tag">${getStageText(c.stage)}</span>
              <span class="correction-status correction-${c.status}">
                ${c.status === 'pending' ? '待处理' : '已完成'}
              </span>
            </div>
          </div>
          <div class="correction-reason">补正原因：${c.reason}</div>
          ${c.content ? html`
            <div class="correction-content">
              补正说明：${c.content}
            </div>
          ` : ''}
          ${c.anomaly_reason ? html`
            <div class="correction-anomaly">
              ⚠️ 异常原因：${c.anomaly_reason}
            </div>
          ` : ''}
          ${c.resolved_content ? html`
            <div class="correction-resolved-content">
              ✅ 补正内容：${c.resolved_content}
            </div>
          ` : ''}
          ${c.attachments && c.attachments.length > 0 ? html`
            <div class="correction-attachments">
              <div class="correction-attachments-title">补正相关附件：</div>
              ${this.renderAttachmentList(c.attachments)}
            </div>
          ` : ''}
          <div class="correction-meta">
            <span>发起时间：${formatDate(c.raised_at)}</span>
            ${c.resolved_at ? html`<span>完成时间：${formatDate(c.resolved_at)}</span>` : ''}
          </div>
          ${authStore.canResolveCorrection() && c.status === 'pending' ? html`
            <button
              class="btn btn-primary btn-sm"
              style="margin-top: 12px;"
              @click=${() => this.openResolveModal(c.id)}
              ?disabled=${this.actionLoading === 'resolve'}
            >
              完成补正
            </button>
          ` : ''}
        </div>
      `)}
    `;
  }

  private renderAuditLog() {
    if (this.auditLogs.length === 0) {
      return html`<div class="empty" style="padding: 24px;">暂无审计记录</div>`;
    }

    return html`
      <div class="timeline">
        ${this.auditLogs.map(log => html`
          <div class="timeline-item">
            <div class="timeline-time">${formatDate(log.created_at)}</div>
            <div class="timeline-content">
              <span class="timeline-user">${log.user?.full_name || '未知用户'}</span>
              <span> (${getRoleText(log.user?.role || '')}) </span>
              <span>${getActionText(log.action)}</span>
              ${log.old_status ? html`
                <span style="color: #999;">
                  （${getStatusText(log.old_status)} → ${getStatusText(log.new_status || '')}）
                </span>
              ` : ''}
            </div>
            ${log.remark ? html`<div class="timeline-remark">${log.remark}</div>` : ''}
          </div>
        `)}
      </div>
    `;
  }

  render() {
    if (this.loading) {
      return html`<div class="loading">加载中...</div>`;
    }

    if (this.error) {
      return html`
        <div class="error">${this.error}</div>
        <div class="back-btn" @click=${this.handleBack}>← 返回列表</div>
      `;
    }

    if (!this.report) {
      return html`<div class="empty">未找到报告</div>`;
    }

    const report = this.report;
    const role = authStore.getRole();
    const canEdit = authStore.canEditReport(report.status) && report.business_line === 'registration';
    const canSubmit = authStore.canSubmitReport(report.status, report.business_line);
    const canReview = authStore.canReview(report.status, report.business_line);
    const canReject = authStore.canReject(report.status, report.business_line);
    const canArchive = authStore.canArchive(report.status, report.business_line, report.is_overdue);
    const canSync = authStore.canSync(report.status);
    const canCreateCorrection = authStore.canCreateCorrection(report.business_line);
    const canResolveCorrection = authStore.canResolveCorrection();
    const isChiefRepresentative = role === 'chief_representative';

    return html`
      <div class="back-btn" @click=${this.handleBack}>← 返回列表</div>

      ${report.is_overdue ? html`
        <div class="alert alert-error">
          ⚠️ 该报告已逾期，逾期原因：${report.overdue_reason || '未填写'}
          ${role === 'review_chief' ? html`<br>逾期单据不能直接归档，请先处理逾期问题` : ''}
        </div>
      ` : ''}

      ${isChiefRepresentative ? html`
        <div class="alert alert-info">
          👁️ 总监代表视图：可查看完整状态链路和所有环节操作记录
        </div>
      ` : ''}

      <div class="card">
        <div class="detail-header">
          <div>
            <h1 class="detail-title">${report.project_name}</h1>
            <div class="detail-meta">
              <span>报告编号：${report.report_no}</span>
              <span>报告期：${report.report_period}</span>
              <span class="business-line-tag">${getStageText(report.business_line)}</span>
              <span class="status-tag ${getStatusClass(report.status)}">
                ${getStatusText(report.status)}
              </span>
            </div>
          </div>
          <div class="action-buttons">
            ${canEdit ? html`
              <button class="btn btn-primary" @click=${this.handleEdit}>
                编辑
              </button>
            ` : ''}
            ${canSubmit ? html`
              <button
                class="btn btn-primary"
                @click=${this.handleSubmit}
                ?disabled=${this.actionLoading === 'submit'}
              >
                ${this.actionLoading === 'submit' ? '提交中...' : '提交审核'}
              </button>
            ` : ''}
            ${canReview ? html`
              <button
                class="btn btn-primary"
                @click=${this.handleReview}
                ?disabled=${this.actionLoading === 'review'}
              >
                ${this.actionLoading === 'review' ? '审核中...' : '审核通过'}
              </button>
              <button
                class="btn btn-warning"
                @click=${this.openRejectModal}
                ?disabled=${this.actionLoading === 'reject'}
              >
                退回补正
              </button>
            ` : ''}
            ${canReject ? html`
              <button
                class="btn btn-warning"
                @click=${this.openRejectModal}
                ?disabled=${this.actionLoading === 'reject'}
              >
                退回补正
              </button>
            ` : ''}
            ${canCreateCorrection ? html`
              <button
                class="btn btn-warning"
                @click=${this.openCorrectionModal}
                ?disabled=${this.actionLoading === 'correction'}
              >
                发起补正
              </button>
            ` : ''}
            ${canArchive ? html`
              <button
                class="btn btn-primary"
                @click=${this.handleArchive}
                ?disabled=${this.actionLoading === 'archive'}
              >
                ${this.actionLoading === 'archive' ? '归档中...' : '复核归档'}
              </button>
            ` : ''}
            ${canSync ? html`
              <button
                class="btn btn-primary"
                @click=${this.handleSync}
                ?disabled=${this.actionLoading === 'sync'}
              >
                ${this.actionLoading === 'sync' ? '同步中...' : '同步'}
              </button>
            ` : ''}
          </div>
        </div>

        ${this.renderStageFlow()}

        <div class="tabs">
          <div class="tab-item ${this.activeTab === 'info' ? 'active' : ''}" @click=${() => this.activeTab = 'info'}>
            基本信息
          </div>
          <div class="tab-item ${this.activeTab === 'attachments' ? 'active' : ''}" @click=${() => this.activeTab = 'attachments'}>
            证据材料 ${report.attachments?.length ? `(${report.attachments.length})` : ''}
          </div>
          <div class="tab-item ${this.activeTab === 'corrections' ? 'active' : ''}" @click=${() => this.activeTab = 'corrections'}>
            补正记录 ${this.corrections.length ? `(${this.corrections.length})` : ''}
          </div>
          <div class="tab-item ${this.activeTab === 'audit' ? 'active' : ''}" @click=${() => this.activeTab = 'audit'}>
            审计轨迹
          </div>
        </div>

        ${this.activeTab === 'info' ? html`
          <div>
            <div class="detail-section">
              <h3 class="section-title">基本信息</h3>
              <div class="detail-grid">
                <div class="detail-item">
                  <span class="detail-label">建设单位：</span>
                  <span class="detail-value">${report.construction_unit || '-'}</span>
                </div>
                <div class="detail-item">
                  <span class="detail-label">监理单位：</span>
                  <span class="detail-value">${report.supervision_unit || '-'}</span>
                </div>
                <div class="detail-item">
                  <span class="detail-label">总进度：</span>
                  <span class="detail-value">${report.total_progress || '-'}</span>
                </div>
                <div class="detail-item">
                  <span class="detail-label">质量状况：</span>
                  <span class="detail-value">${report.quality_status || '-'}</span>
                </div>
                <div class="detail-item">
                  <span class="detail-label">安全状况：</span>
                  <span class="detail-value">${report.safety_status || '-'}</span>
                </div>
                <div class="detail-item">
                  <span class="detail-label">投资状况：</span>
                  <span class="detail-value">${report.investment_status || '-'}</span>
                </div>
              </div>
            </div>

            ${report.content ? html`
              <div class="detail-section">
                <h3 class="section-title">报告内容</h3>
                <div class="content-block">${report.content}</div>
              </div>
            ` : ''}

            ${report.anomaly_reason ? html`
              <div class="detail-section">
                <h3 class="section-title">异常原因</h3>
                <div class="alert alert-warning">${report.anomaly_reason}</div>
              </div>
            ` : ''}

            ${report.review_comment ? html`
              <div class="detail-section">
                <h3 class="section-title">审核意见</h3>
                <div class="content-block">${report.review_comment}</div>
              </div>
            ` : ''}

            ${report.archive_comment ? html`
              <div class="detail-section">
                <h3 class="section-title">归档意见</h3>
                <div class="content-block">${report.archive_comment}</div>
              </div>
            ` : ''}
          </div>
        ` : ''}

        ${this.activeTab === 'attachments' ? html`
          <div>
            ${this.renderAttachmentSection()}
          </div>
        ` : ''}

        ${this.activeTab === 'corrections' ? html`
          <div>
            ${this.renderCorrections()}
          </div>
        ` : ''}

        ${this.activeTab === 'audit' ? html`
          <div>
            ${this.renderAuditLog()}
          </div>
        ` : ''}
      </div>

      <!-- 退回补正弹窗 -->
      ${this.showRejectModal ? html`
        <div class="modal-overlay" @click=${this.closeRejectModal}>
          <div class="modal" @click=${(e: Event) => e.stopPropagation()}>
            <div class="modal-header">
              <span class="modal-title">退回补正</span>
              <button class="modal-close" @click=${this.closeRejectModal}>×</button>
            </div>
            <div class="modal-body">
              <div class="form-item">
                <label class="form-label">
                  <span class="required">*</span>补正原因
                </label>
                <textarea
                  class="form-textarea"
                  .value=${this.rejectComment}
                  @input=${(e: Event) => this.rejectComment = (e.target as HTMLTextAreaElement).value}
                  placeholder="请输入退回原因..."
                ></textarea>
              </div>
              <div class="form-item">
                <label class="form-label">异常原因</label>
                <textarea
                  class="form-textarea"
                  .value=${this.rejectAnomalyReason}
                  @input=${(e: Event) => this.rejectAnomalyReason = (e.target as HTMLTextAreaElement).value}
                  placeholder="请输入异常原因（选填）..."
                ></textarea>
              </div>
              ${report.attachments && report.attachments.length > 0 ? html`
                <div class="form-item">
                  <label class="form-label">选择相关附件</label>
                  <label class="checkbox-label">
                    请勾选与本次退回补正相关的附件：
                  </label>
                  ${this.renderAttachmentList(report.attachments, true, 'reject', this.rejectAttachmentIds)}
                </div>
              ` : ''}
            </div>
            <div class="modal-footer">
              <button class="btn" @click=${this.closeRejectModal}>取消</button>
              <button
                class="btn btn-warning"
                @click=${this.handleReject}
                ?disabled=${this.actionLoading === 'reject'}
              >
                ${this.actionLoading === 'reject' ? '提交中...' : '确认退回'}
              </button>
            </div>
          </div>
        </div>
      ` : ''}

      <!-- 发起补正弹窗 -->
      ${this.showCorrectionModal ? html`
        <div class="modal-overlay" @click=${this.closeCorrectionModal}>
          <div class="modal" @click=${(e: Event) => e.stopPropagation()}>
            <div class="modal-header">
              <span class="modal-title">发起补正</span>
              <button class="modal-close" @click=${this.closeCorrectionModal}>×</button>
            </div>
            <div class="modal-body">
              <div class="form-item">
                <label class="form-label">
                  <span class="required">*</span>补正原因
                </label>
                <input
                  type="text"
                  class="form-input"
                  .value=${this.correctionReason}
                  @input=${(e: Event) => this.correctionReason = (e.target as HTMLInputElement).value}
                  placeholder="请输入补正原因"
                />
              </div>
              <div class="form-item">
                <label class="form-label">补正说明</label>
                <textarea
                  class="form-textarea"
                  .value=${this.correctionContent}
                  @input=${(e: Event) => this.correctionContent = (e.target as HTMLTextAreaElement).value}
                  placeholder="请详细说明需要补正的内容..."
                ></textarea>
              </div>
              <div class="form-item">
                <label class="form-label">异常原因</label>
                <textarea
                  class="form-textarea"
                  .value=${this.correctionAnomalyReason}
                  @input=${(e: Event) => this.correctionAnomalyReason = (e.target as HTMLTextAreaElement).value}
                  placeholder="请输入异常原因（选填）..."
                ></textarea>
              </div>
              ${report.attachments && report.attachments.length > 0 ? html`
                <div class="form-item">
                  <label class="form-label">选择相关附件</label>
                  <label class="checkbox-label">
                    请勾选与本次补正相关的附件：
                  </label>
                  ${this.renderAttachmentList(report.attachments, true, 'correction', this.correctionAttachmentIds)}
                </div>
              ` : ''}
            </div>
            <div class="modal-footer">
              <button class="btn" @click=${this.closeCorrectionModal}>取消</button>
              <button
                class="btn btn-warning"
                @click=${this.handleCreateCorrection}
                ?disabled=${this.actionLoading === 'correction'}
              >
                ${this.actionLoading === 'correction' ? '提交中...' : '确认发起'}
              </button>
            </div>
          </div>
        </div>
      ` : ''}

      <!-- 完成补正弹窗 -->
      ${this.showResolveModal ? html`
        <div class="modal-overlay" @click=${this.closeResolveModal}>
          <div class="modal" @click=${(e: Event) => e.stopPropagation()}>
            <div class="modal-header">
              <span class="modal-title">完成补正</span>
              <button class="modal-close" @click=${this.closeResolveModal}>×</button>
            </div>
            <div class="modal-body">
              <div class="form-item">
                <label class="form-label">
                  <span class="required">*</span>补正内容说明
                </label>
                <textarea
                  class="form-textarea"
                  .value=${this.resolveContent}
                  @input=${(e: Event) => this.resolveContent = (e.target as HTMLTextAreaElement).value}
                  placeholder="请填写补正后的内容说明，需详细描述完成情况..."
                ></textarea>
              </div>
              ${report.attachments && report.attachments.length > 0 ? html`
                <div class="form-item">
                  <label class="form-label">选择补正附件</label>
                  <label class="checkbox-label">
                    请勾选与本次补正相关的附件（可在证据材料页先上传）：
                  </label>
                  ${this.renderAttachmentList(report.attachments, true, 'resolve', this.resolveAttachmentIds)}
                </div>
              ` : ''}
            </div>
            <div class="modal-footer">
              <button class="btn" @click=${this.closeResolveModal}>取消</button>
              <button
                class="btn btn-primary"
                @click=${this.handleResolveCorrection}
                ?disabled=${this.actionLoading === 'resolve'}
              >
                ${this.actionLoading === 'resolve' ? '提交中...' : '确认完成'}
              </button>
            </div>
          </div>
        </div>
      ` : ''}
    `;
  }
}
