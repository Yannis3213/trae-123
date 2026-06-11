import { LitElement, html, css } from 'lit';
import { customElement, property, state, consume } from 'lit/decorators.js';
import { Task } from '@lit/task';
import dayjs from 'dayjs';
import { inspectionApi, attachmentApi } from '../utils/api';
import { storeContext } from '../utils/store';
import type { Store } from '../utils/store';
import type {
  Inspection,
  Attachment,
  ProcessingRecord,
  ExceptionReason,
  AuditNote,
  UserRole,
  InspectionResult,
} from '../types/inspection';
import {
  STATUS_LABELS,
  WARNING_LABELS,
  EXCEPTION_TYPE_LABELS,
  ROLE_LABELS,
  RESULT_LABELS,
} from '../types/inspection';
import '../components/status-badge';
import '../components/warning-badge';
import '../components/evidence-upload';

@customElement('detail-page')
export class DetailPage extends LitElement {
  @consume({ context: storeContext, subscribe: true })
  @property({ attribute: false })
  store!: Store;

  @property({ type: String })
  id = '';

  @state()
  private detail: Inspection | null = null;

  @state()
  private showActionModal = false;

  @state()
  private actionType: 'submit' | 'verify' | 'review' | 'return' | null = null;

  @state()
  private actionRemark = '';

  @state()
  private actionResult: InspectionResult = 'normal';

  @state()
  private actionAbnormalReason = '';

  @state()
  private actionAbnormalDetail = '';

  private loadTask = new Task(this, {
    task: async ([id, _refreshCounter]: [string, number]) => {
      if (!id) return null;
      const data = await inspectionApi.getInspectionDetail(id);
      this.detail = data;
      return data;
    },
    args: () => [this.id, this.store?.getState().refreshCounter ?? 0] as const,
  });

  static styles = css`
    .page-container {
      padding: 24px;
      min-height: 100vh;
      background: #f0f2f5;
    }
    .page-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 24px;
    }
    .page-title {
      font-size: 20px;
      font-weight: 600;
      color: #303133;
      margin: 0;
    }
    .btn {
      padding: 8px 16px;
      border-radius: 4px;
      border: none;
      cursor: pointer;
      font-size: 14px;
      transition: all 0.3s;
    }
    .btn-default {
      background: #fff;
      border: 1px solid #dcdfe6;
      color: #606266;
    }
    .btn-default:hover {
      border-color: #409eff;
      color: #409eff;
    }
    .btn-primary {
      background: #409eff;
      color: #fff;
    }
    .btn-primary:hover {
      background: #66b1ff;
    }
    .btn-success {
      background: #67c23a;
      color: #fff;
    }
    .btn-success:hover {
      background: #85ce61;
    }
    .btn-warning {
      background: #e6a23c;
      color: #fff;
    }
    .btn-warning:hover {
      background: #ebb563;
    }
    .btn-danger {
      background: #f56c6c;
      color: #fff;
    }
    .btn-danger:hover {
      background: #f78989;
    }
    .btn:disabled {
      opacity: 0.6;
      cursor: not-allowed;
    }
    .detail-card {
      background: #fff;
      border-radius: 8px;
      padding: 24px;
      box-shadow: 0 2px 4px rgba(0, 0, 0, 0.05);
      margin-bottom: 24px;
    }
    .info-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding-bottom: 16px;
      border-bottom: 1px solid #ebeef5;
      margin-bottom: 24px;
    }
    .info-title {
      font-size: 18px;
      font-weight: 600;
      color: #303133;
    }
    .info-tags {
      display: flex;
      gap: 8px;
      align-items: center;
    }
    .section {
      margin-bottom: 24px;
    }
    .section:last-child {
      margin-bottom: 0;
    }
    .section-title {
      font-size: 16px;
      font-weight: 600;
      color: #303133;
      margin-bottom: 16px;
      padding-left: 12px;
      border-left: 4px solid #409eff;
    }
    .info-grid {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 16px;
    }
    .info-item {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .info-item.full-width {
      grid-column: 1 / -1;
    }
    .info-label {
      font-size: 13px;
      color: #909399;
    }
    .info-value {
      font-size: 14px;
      color: #303133;
      line-height: 1.6;
    }
    .info-value.empty {
      color: #c0c4cc;
    }
    .info-value.result-normal {
      color: #67c23a;
      font-weight: 500;
    }
    .info-value.result-abnormal {
      color: #f56c6c;
      font-weight: 500;
    }
    .evidence-group {
      margin-bottom: 20px;
    }
    .evidence-group:last-child {
      margin-bottom: 0;
    }
    .evidence-group-title {
      font-size: 14px;
      font-weight: 500;
      color: #606266;
      margin-bottom: 12px;
    }
    .evidence-list {
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
    }
    .evidence-item {
      width: 120px;
      border-radius: 6px;
      overflow: hidden;
      border: 1px solid #dcdfe6;
      background: #f5f7fa;
      display: flex;
      flex-direction: column;
    }
    .evidence-item-thumb {
      width: 120px;
      height: 120px;
      display: flex;
      align-items: center;
      justify-content: center;
      position: relative;
    }
    .evidence-item-thumb img {
      width: 100%;
      height: 100%;
      object-fit: cover;
    }
    .evidence-item-thumb .file-icon {
      font-size: 32px;
      color: #909399;
    }
    .evidence-item-name {
      padding: 4px 6px;
      font-size: 12px;
      color: #606266;
      background: #fff;
      border-top: 1px solid #ebeef5;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      text-align: center;
    }
    .evidence-delete-btn {
      position: absolute;
      top: 4px;
      right: 4px;
      width: 24px;
      height: 24px;
      border-radius: 50%;
      background: rgba(245, 108, 108, 0.9);
      color: #fff;
      border: none;
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 14px;
      line-height: 1;
      z-index: 2;
    }
    .evidence-delete-btn:hover {
      background: rgba(245, 108, 108, 1);
    }
    .upload-section {
      margin-top: 20px;
      padding-top: 20px;
      border-top: 1px dashed #ebeef5;
    }
    .evidence-empty {
      padding: 20px;
      text-align: center;
      color: #c0c4cc;
      font-size: 13px;
      background: #fafafa;
      border-radius: 4px;
    }
    .timeline {
      position: relative;
      padding-left: 24px;
    }
    .timeline::before {
      content: '';
      position: absolute;
      left: 6px;
      top: 8px;
      bottom: 8px;
      width: 2px;
      background: #ebeef5;
    }
    .timeline-item {
      position: relative;
      padding-bottom: 20px;
    }
    .timeline-item:last-child {
      padding-bottom: 0;
    }
    .timeline-dot {
      position: absolute;
      left: -24px;
      top: 4px;
      width: 14px;
      height: 14px;
      border-radius: 50%;
      background: #409eff;
      border: 3px solid #fff;
      box-shadow: 0 0 0 2px #ebeef5;
    }
    .timeline-dot.success {
      background: #67c23a;
    }
    .timeline-dot.warning {
      background: #e6a23c;
    }
    .timeline-dot.danger {
      background: #f56c6c;
    }
    .timeline-header {
      display: flex;
      align-items: center;
      gap: 8px;
      margin-bottom: 4px;
      flex-wrap: wrap;
    }
    .timeline-action {
      font-size: 14px;
      font-weight: 500;
      color: #303133;
    }
    .timeline-meta {
      font-size: 12px;
      color: #909399;
    }
    .timeline-status {
      font-size: 12px;
      color: #606266;
      margin-bottom: 4px;
    }
    .timeline-remark {
      font-size: 13px;
      color: #606266;
      line-height: 1.6;
      background: #f5f7fa;
      padding: 8px 12px;
      border-radius: 4px;
    }
    .exception-list {
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    .exception-item {
      padding: 16px;
      border: 1px solid #ebeef5;
      border-radius: 6px;
      background: #fafafa;
    }
    .exception-item.resolved {
      border-color: #67c23a;
      background: #f0f9eb;
    }
    .exception-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 8px;
      flex-wrap: wrap;
      gap: 8px;
    }
    .exception-type {
      display: inline-block;
      padding: 2px 8px;
      border-radius: 4px;
      font-size: 12px;
      font-weight: 500;
      background: #f56c6c;
      color: #fff;
    }
    .exception-type.resolved {
      background: #67c23a;
    }
    .exception-meta {
      font-size: 12px;
      color: #909399;
    }
    .exception-desc {
      font-size: 14px;
      color: #303133;
      line-height: 1.6;
    }
    .audit-list {
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    .audit-item {
      padding: 16px;
      border: 1px solid #ebeef5;
      border-radius: 6px;
      background: #fafafa;
    }
    .audit-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 8px;
      flex-wrap: wrap;
      gap: 8px;
    }
    .audit-operator {
      font-size: 14px;
      font-weight: 500;
      color: #303133;
    }
    .audit-note-type {
      display: inline-block;
      padding: 2px 8px;
      border-radius: 4px;
      font-size: 12px;
      background: #ecf5ff;
      color: #409eff;
      margin-right: 8px;
    }
    .audit-time {
      font-size: 12px;
      color: #909399;
    }
    .audit-content {
      font-size: 14px;
      color: #606266;
      line-height: 1.6;
    }
    .action-bar {
      display: flex;
      gap: 12px;
      justify-content: flex-end;
      padding: 16px 24px;
      background: #fff;
      border-radius: 8px;
      box-shadow: 0 2px 4px rgba(0, 0, 0, 0.05);
    }
    .loading {
      padding: 60px 0;
      text-align: center;
      color: #909399;
    }
    .spinner {
      display: inline-block;
      width: 32px;
      height: 32px;
      border: 3px solid #ebeef5;
      border-top-color: #409eff;
      border-radius: 50%;
      animation: spin 1s linear infinite;
    }
    @keyframes spin {
      to { transform: rotate(360deg); }
    }
    .empty-state {
      padding: 40px;
      text-align: center;
      color: #909399;
      font-size: 14px;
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
    .modal-content {
      background: #fff;
      border-radius: 8px;
      width: 560px;
      display: flex;
      flex-direction: column;
      max-height: 90vh;
    }
    .modal-header {
      padding: 16px 24px;
      border-bottom: 1px solid #ebeef5;
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    .modal-title {
      font-size: 16px;
      font-weight: 600;
      color: #303133;
      margin: 0;
    }
    .close-btn {
      background: none;
      border: none;
      font-size: 20px;
      cursor: pointer;
      color: #909399;
    }
    .close-btn:hover {
      color: #409eff;
    }
    .modal-body {
      padding: 24px;
      overflow-y: auto;
      flex: 1;
    }
    .form-item {
      display: flex;
      flex-direction: column;
      gap: 8px;
      margin-bottom: 16px;
    }
    .form-item:last-child {
      margin-bottom: 0;
    }
    .form-label {
      font-size: 14px;
      color: #606266;
    }
    .form-label .required {
      color: #f56c6c;
      margin-right: 4px;
    }
    .result-options {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 12px;
    }
    .result-option {
      padding: 12px 8px;
      border: 2px solid #dcdfe6;
      border-radius: 6px;
      cursor: pointer;
      text-align: center;
      transition: all 0.3s;
      font-size: 13px;
    }
    .result-option:hover {
      border-color: #409eff;
    }
    .result-option.selected {
      border-color: #409eff;
      background: #ecf5ff;
      color: #409eff;
      font-weight: 500;
    }
    .result-option.normal.selected {
      border-color: #67c23a;
      background: #f0f9eb;
      color: #67c23a;
    }
    .result-option.lack_feed.selected {
      border-color: #e6a23c;
      background: #fdf6ec;
      color: #e6a23c;
    }
    .result-option.overdue.selected {
      border-color: #f56c6c;
      background: #fef0f0;
      color: #f56c6c;
    }
    .result-option.returned.selected {
      border-color: #f56c6c;
      background: #fef0f0;
      color: #f56c6c;
    }
    .form-select,
    .form-textarea,
    .form-input {
      padding: 8px 12px;
      border: 1px solid #dcdfe6;
      border-radius: 4px;
      font-size: 14px;
      outline: none;
      font-family: inherit;
    }
    .form-select:focus,
    .form-textarea:focus,
    .form-input:focus {
      border-color: #409eff;
    }
    .form-textarea {
      resize: vertical;
      min-height: 100px;
    }
    .form-input {
      min-height: auto;
      height: 36px;
    }
    .modal-footer {
      padding: 16px 24px;
      border-top: 1px solid #ebeef5;
      display: flex;
      justify-content: flex-end;
      gap: 12px;
    }
    .version-badge {
      display: inline-block;
      padding: 2px 8px;
      border-radius: 4px;
      font-size: 12px;
      background: #909399;
      color: #fff;
      margin-left: 8px;
    }
    .attachments-count-badge {
      display: inline-block;
      padding: 2px 8px;
      border-radius: 10px;
      font-size: 12px;
      background: #ecf5ff;
      color: #409eff;
      margin-left: 8px;
    }
  `;

  render() {
    return html`
      <div class="page-container">
        <div class="page-header">
          <h1 class="page-title">巡检单详情</h1>
          <button class="btn btn-default" @click="${this.goBack}">
            ← 返回列表
          </button>
        </div>

        ${this.loadTask.render({
          pending: () => html`
            <div class="loading">
              <div class="spinner"></div>
              <div style="margin-top: 12px;">加载中...</div>
            </div>
          `,
          complete: () => (this.detail ? this.renderDetail() : ''),
          error: (err: unknown) => html`
            <div style="padding: 40px; text-align: center; color: #f56c6c;">
              加载失败：${(err as Error).message}
            </div>
          `,
        })}

        ${this.showActionModal ? this.renderActionModal() : ''}
      </div>
    `;
  }

  private renderDetail() {
    if (!this.detail) return '';
    const item = this.detail;

    return html`
      ${this.renderBasicInfo(item)}
      ${this.renderInspectionContent(item)}
      ${this.renderAttachments(item)}
      ${this.renderProcessingRecords(item.processingRecords)}
      ${this.renderExceptionReasons(item.exceptionReasons)}
      ${this.renderAuditNotes(item.auditNotes)}
      ${this.renderActionBar(item)}
    `;
  }

  private renderBasicInfo(item: Inspection) {
    return html`
      <div class="detail-card">
        <div class="info-header">
          <div class="info-title">
            ${item.inspectionNo}
            <span class="version-badge">v${item.version}</span>
            ${item.attachmentsCount > 0
              ? html`<span class="attachments-count-badge">附件 ${item.attachmentsCount}</span>`
              : ''}
          </div>
          <div class="info-tags">
            <status-badge status="${item.status}"></status-badge>
            <warning-badge type="${item.warningStatus}"></warning-badge>
            ${item.result
              ? html`<span
                  class="info-value ${item.result === 'normal' ? 'result-normal' : 'result-abnormal'}"
                  style="font-size: 13px;"
                >
                  结果：${RESULT_LABELS[item.result]}
                </span>`
              : ''}
          </div>
        </div>

        <div class="section">
          <div class="section-title">基本信息</div>
          <div class="info-grid">
            <div class="info-item">
              <span class="info-label">巡检单号</span>
              <span class="info-value">${item.inspectionNo}</span>
            </div>
            <div class="info-item">
              <span class="info-label">畜舍编号</span>
              <span class="info-value">${item.barnNo}</span>
            </div>
            <div class="info-item">
              <span class="info-label">状态</span>
              <span class="info-value">${STATUS_LABELS[item.status]}</span>
            </div>
            <div class="info-item">
              <span class="info-label">预警状态</span>
              <span class="info-value">${WARNING_LABELS[item.warningStatus]}</span>
            </div>
            <div class="info-item">
              <span class="info-label">版本号</span>
              <span class="info-value">${item.version}</span>
            </div>
            <div class="info-item">
              <span class="info-label">剩余天数</span>
              <span class="info-value">
                ${item.remainingDays > 0
                  ? `${item.remainingDays}天`
                  : '已逾期'}
              </span>
            </div>
            <div class="info-item">
              <span class="info-label">巡检人</span>
              <span class="info-value">${item.inspectorName}</span>
            </div>
            <div class="info-item">
              <span class="info-label">兽医主管</span>
              <span class="info-value ${!item.vetSupervisorName ? 'empty' : ''}">
                ${item.vetSupervisorName || '-'}
              </span>
            </div>
            <div class="info-item">
              <span class="info-label">场长</span>
              <span class="info-value ${!item.farmManagerName ? 'empty' : ''}">
                ${item.farmManagerName || '-'}
              </span>
            </div>
            <div class="info-item">
              <span class="info-label">当前处理人</span>
              <span class="info-value ${!item.currentHandlerName ? 'empty' : ''}">
                ${item.currentHandlerName || '-'}
                ${item.currentHandlerRole ? `(${item.currentHandlerRole})` : ''}
              </span>
            </div>
            <div class="info-item">
              <span class="info-label">巡检日期</span>
              <span class="info-value">
                ${dayjs(item.inspectionDate).format('YYYY-MM-DD')}
              </span>
            </div>
            <div class="info-item">
              <span class="info-label">截止日期</span>
              <span class="info-value">
                ${dayjs(item.dueDate).format('YYYY-MM-DD')}
              </span>
            </div>
            <div class="info-item">
              <span class="info-label">创建时间</span>
              <span class="info-value">
                ${dayjs(item.createdAt).format('YYYY-MM-DD HH:mm:ss')}
              </span>
            </div>
            <div class="info-item">
              <span class="info-label">更新时间</span>
              <span class="info-value">
                ${dayjs(item.updatedAt).format('YYYY-MM-DD HH:mm:ss')}
              </span>
            </div>
            <div class="info-item">
              <span class="info-label">提交时间</span>
              <span class="info-value ${!item.submittedAt ? 'empty' : ''}">
                ${item.submittedAt ? dayjs(item.submittedAt).format('YYYY-MM-DD HH:mm:ss') : '-'}
              </span>
            </div>
            <div class="info-item">
              <span class="info-label">核验时间</span>
              <span class="info-value ${!item.verifiedAt ? 'empty' : ''}">
                ${item.verifiedAt ? dayjs(item.verifiedAt).format('YYYY-MM-DD HH:mm:ss') : '-'}
              </span>
            </div>
            <div class="info-item">
              <span class="info-label">复核时间</span>
              <span class="info-value ${!item.reviewedAt ? 'empty' : ''}">
                ${item.reviewedAt ? dayjs(item.reviewedAt).format('YYYY-MM-DD HH:mm:ss') : '-'}
              </span>
            </div>
            ${item.abnormalReason
              ? html`
                  <div class="info-item full-width">
                    <span class="info-label">异常原因</span>
                    <span class="info-value">${item.abnormalReason}</span>
                  </div>
                `
              : ''}
            ${item.abnormalDetail
              ? html`
                  <div class="info-item full-width">
                    <span class="info-label">异常详情</span>
                    <span class="info-value">${item.abnormalDetail}</span>
                  </div>
                `
              : ''}
          </div>
        </div>
      </div>
    `;
  }

  private renderInspectionContent(item: Inspection) {
    const hasContent =
      item.content || item.feedCheck || item.waterCheck || item.healthCheck || item.environmentCheck;

    if (!hasContent) return '';

    return html`
      <div class="detail-card">
        <div class="section">
          <div class="section-title">巡检内容</div>
          <div class="info-grid">
            ${item.content
              ? html`
                  <div class="info-item full-width">
                    <span class="info-label">巡检内容</span>
                    <span class="info-value">${item.content}</span>
                  </div>
                `
              : ''}
            ${item.feedCheck
              ? html`
                  <div class="info-item full-width">
                    <span class="info-label">饲料检查</span>
                    <span class="info-value">${item.feedCheck}</span>
                  </div>
                `
              : ''}
            ${item.waterCheck
              ? html`
                  <div class="info-item full-width">
                    <span class="info-label">饮水检查</span>
                    <span class="info-value">${item.waterCheck}</span>
                  </div>
                `
              : ''}
            ${item.healthCheck
              ? html`
                  <div class="info-item full-width">
                    <span class="info-label">健康检查</span>
                    <span class="info-value">${item.healthCheck}</span>
                  </div>
                `
              : ''}
            ${item.environmentCheck
              ? html`
                  <div class="info-item full-width">
                    <span class="info-label">环境检查</span>
                    <span class="info-value">${item.environmentCheck}</span>
                  </div>
                `
              : ''}
          </div>
        </div>
      </div>
    `;
  }

  private async handleDeleteAttachment(attId: number) {
    if (!confirm('确定要删除该附件吗？')) return;
    try {
      await attachmentApi.deleteAttachment(attId);
      this.store.refreshData();
    } catch (error) {
      console.error('删除附件失败:', error);
      alert('删除失败：' + (error as Error).message);
    }
  }

  private renderAttachments(item: Inspection) {
    const attachments = item.attachments || [];
    const grouped: Record<string, Attachment[]> = {
      '登记证据': [],
      '核验证据': [],
      '复核证据': [],
    };

    if (attachments.length > 0) {
      attachments.forEach((att) => {
        const type = att.evidenceType || '登记证据';
        if (!grouped[type]) grouped[type] = [];
        grouped[type].push(att);
      });
    }

    const hasAny = Object.values(grouped).some((arr) => arr.length > 0);

    const userRole = this.store.getState().user?.role as UserRole;
    const status = item.status;

    type UploadConfig = {
      evidenceType: '登记证据' | '核验证据' | '复核证据';
      hint: string;
    };
    let uploadConfig: UploadConfig | null = null;

    if (status !== '已归档') {
      if ((status === '草稿' || status === '已退回') && userRole === '饲养员') {
        uploadConfig = {
          evidenceType: '登记证据',
          hint: '📝 登记证据（提交前必须上传）',
        };
      } else if ((status === '待核验' || status === '核验中') && userRole === '兽医主管') {
        uploadConfig = {
          evidenceType: '核验证据',
          hint: '🔍 核验证据（核验前必须上传）',
        };
      } else if (status === '待复核' && userRole === '场长') {
        uploadConfig = {
          evidenceType: '复核证据',
          hint: '📋 复核证据（复核前必须上传）',
        };
      }
    }

    return html`
      <div class="detail-card">
        <div class="section">
          <div class="section-title">证据附件</div>
          ${hasAny
            ? Object.entries(grouped).map(([type, items]) => {
                if (items.length === 0) return '';
                return html`
                  <div class="evidence-group">
                    <div class="evidence-group-title">${type} (${items.length})</div>
                    <div class="evidence-list">
                      ${items.map(
                        (att) => html`
                          <div class="evidence-item" title="${att.fileName}">
                            <div class="evidence-item-thumb">
                              <button
                                class="evidence-delete-btn"
                                title="删除附件"
                                @click="${() => this.handleDeleteAttachment(att.id)}"
                              >
                                ×
                              </button>
                              ${att.fileType?.startsWith('image/')
                                ? html`<img src="${att.filePath}" alt="${att.fileName}" />`
                                : html`<span class="file-icon">📄</span>`}
                            </div>
                            <div class="evidence-item-name">${att.fileName}</div>
                          </div>
                        `
                      )}
                    </div>
                  </div>
                `;
              })
            : html`<div class="evidence-empty">暂无附件</div>`}

          ${uploadConfig
            ? html`
                <div class="upload-section">
                  <div style="margin-bottom:8px;color:#909399;font-size:13px;">
                    ${uploadConfig.hint}
                  </div>
                  <evidence-upload
                    .inspectionId="${item.id}"
                    .evidenceType="${uploadConfig.evidenceType}"
                    .value="${grouped[uploadConfig.evidenceType].map((a) => a.filePath)}"
                    .attachments="${grouped[uploadConfig.evidenceType].map((a) => ({
                      id: a.id,
                      filePath: a.filePath,
                      fileName: a.fileName,
                      fileType: a.fileType,
                    }))}"
                    @change="${async () => {
                      this.store.refreshData();
                    }}"
                  ></evidence-upload>
                </div>
              `
            : ''}
        </div>
      </div>
    `;
  }

  private renderProcessingRecords(records: ProcessingRecord[]) {
    if (!records || records.length === 0) {
      return html`
        <div class="detail-card">
          <div class="section">
            <div class="section-title">处理记录</div>
            <div class="empty-state">暂无处理记录</div>
          </div>
        </div>
      `;
    }

    const sortedRecords = [...records].sort(
      (a, b) => new Date(b.processedAt).getTime() - new Date(a.processedAt).getTime()
    );

    return html`
      <div class="detail-card">
        <div class="section">
          <div class="section-title">处理记录</div>
          <div class="timeline">
            ${sortedRecords.map((record, index) => {
              const isLast = index === sortedRecords.length - 1;
              const dotClass = this.getTimelineDotClass(record.action);
              return html`
                <div class="timeline-item" style="${isLast ? 'padding-bottom: 0;' : ''}">
                  <div class="timeline-dot ${dotClass}"></div>
                  <div class="timeline-header">
                    <span class="timeline-action">${record.action}</span>
                    <span class="timeline-meta">
                      ${ROLE_LABELS[record.handlerRole as UserRole] || record.handlerRole}
                      · v${record.version}
                    </span>
                  </div>
                  <div class="timeline-meta">
                    ${dayjs(record.processedAt).format('YYYY-MM-DD HH:mm:ss')}
                  </div>
                  ${record.fromStatus && record.toStatus
                    ? html`
                        <div class="timeline-status">
                          状态变化：${record.fromStatus} → ${record.toStatus}
                        </div>
                      `
                    : ''}
                  ${record.remark
                    ? html`<div class="timeline-remark">${record.remark}</div>`
                    : ''}
                </div>
              `;
            })}
          </div>
        </div>
      </div>
    `;
  }

  private getTimelineDotClass(action: string): string {
    if (action.includes('退回') || action.includes('拒绝')) return 'danger';
    if (action.includes('核验') || action.includes('提交')) return 'warning';
    if (action.includes('通过') || action.includes('归档') || action.includes('复核')) return 'success';
    return '';
  }

  private renderExceptionReasons(exceptions: ExceptionReason[]) {
    if (!exceptions || exceptions.length === 0) {
      return html`
        <div class="detail-card">
          <div class="section">
            <div class="section-title">异常原因</div>
            <div class="empty-state">暂无异常原因</div>
          </div>
        </div>
      `;
    }

    return html`
      <div class="detail-card">
        <div class="section">
          <div class="section-title">异常原因</div>
          <div class="exception-list">
            ${exceptions.map(
              (exp) => html`
                <div class="exception-item ${exp.resolved ? 'resolved' : ''}">
                  <div class="exception-header">
                    <span class="exception-type ${exp.resolved ? 'resolved' : ''}">
                      ${EXCEPTION_TYPE_LABELS[exp.exceptionType] || exp.exceptionType}
                      ${exp.resolved ? '·已解决' : ''}
                    </span>
                    <span class="exception-meta">
                      上报人ID：${exp.reportedBy} · ${dayjs(exp.createdAt).format('YYYY-MM-DD HH:mm')}
                      ${exp.resolved && exp.resolvedAt
                        ? ` · 解决时间 ${dayjs(exp.resolvedAt).format('YYYY-MM-DD HH:mm')}`
                        : ''}
                      ${exp.resolverId ? ` · 解决人ID：${exp.resolverId}` : ''}
                    </span>
                  </div>
                  <div class="exception-desc">${exp.description}</div>
                </div>
              `
            )}
          </div>
        </div>
      </div>
    `;
  }

  private renderAuditNotes(notes: AuditNote[]) {
    if (!notes || notes.length === 0) {
      return html`
        <div class="detail-card">
          <div class="section">
            <div class="section-title">审计备注</div>
            <div class="empty-state">暂无审计备注</div>
          </div>
        </div>
      `;
    }

    return html`
      <div class="detail-card">
        <div class="section">
          <div class="section-title">审计备注</div>
          <div class="audit-list">
            ${notes.map(
              (note) => html`
                <div class="audit-item">
                  <div class="audit-header">
                    <div>
                      ${note.noteType
                        ? html`<span class="audit-note-type">${note.noteType}</span>`
                        : ''}
                      <span class="audit-operator">操作人ID：${note.operatorId}</span>
                    </div>
                    <span class="audit-time">
                      ${dayjs(note.createdAt).format('YYYY-MM-DD HH:mm:ss')}
                    </span>
                  </div>
                  <div class="audit-content">${note.content}</div>
                </div>
              `
            )}
          </div>
        </div>
      </div>
    `;
  }

  private renderActionBar(item: Inspection) {
    const userRole = this.store.getState().user?.role as UserRole;
    const actions = this.getAvailableActions(item.status, userRole);

    if (actions.length === 0) return '';

    return html`
      <div class="action-bar">
        ${actions.includes('submit')
          ? html`
              <button class="btn btn-primary" @click="${() => this.openActionModal('submit')}">
                提交核验
              </button>
            `
          : ''}
        ${actions.includes('verify')
          ? html`
              <button class="btn btn-success" @click="${() => this.openActionModal('verify')}">
                核验
              </button>
            `
          : ''}
        ${actions.includes('review')
          ? html`
              <button class="btn btn-success" @click="${() => this.openActionModal('review')}">
                复核归档
              </button>
            `
          : ''}
        ${actions.includes('return')
          ? html`
              <button class="btn btn-danger" @click="${() => this.openActionModal('return')}">
                退回补正
              </button>
            `
          : ''}
      </div>
    `;
  }

  private getAvailableActions(
    status: string,
    userRole?: UserRole
  ): Array<'submit' | 'verify' | 'review' | 'return'> {
    const actions: Array<'submit' | 'verify' | 'review' | 'return'> = [];

    if (!userRole) return actions;

    if (status === '草稿' && userRole === '饲养员') {
      actions.push('submit');
    }

    if (status === '已退回' && userRole === '饲养员') {
      actions.push('submit');
    }

    if ((status === '待核验' || status === '核验中') && userRole === '兽医主管') {
      actions.push('verify', 'return');
    }

    if (status === '待复核' && userRole === '场长') {
      actions.push('review', 'return');
    }

    return actions;
  }

  private renderActionModal() {
    const titles: Record<string, string> = {
      submit: '提交核验',
      verify: '核验',
      review: '复核归档',
      return: '退回补正',
    };

    const showResultSelect = this.actionType === 'verify' || this.actionType === 'review';
    const showAbnormalFields =
      showResultSelect && this.actionResult !== 'normal' && this.actionType === 'verify';

    return html`
      <div class="modal-overlay" @click="${this.closeActionModal}">
        <div class="modal-content" @click="${(e: Event) => e.stopPropagation()}">
          <div class="modal-header">
            <h3 class="modal-title">${titles[this.actionType || '']}</h3>
            <button class="close-btn" @click="${this.closeActionModal}">×</button>
          </div>
          <div class="modal-body">
            ${showResultSelect
              ? html`
                  <div class="form-item">
                    <label class="form-label">
                      <span class="required">*</span>处理结果
                    </label>
                    <div class="result-options">
                      ${(['normal', 'lack_feed', 'overdue', 'returned'] as InspectionResult[]).map(
                        (result) => html`
                          <div
                            class="result-option ${result} ${this.actionResult === result
                              ? 'selected'
                              : ''}"
                            @click="${() => {
                              this.actionResult = result;
                            }}"
                          >
                            ${RESULT_LABELS[result]}
                          </div>
                        `
                      )}
                    </div>
                  </div>
                `
              : ''}
            ${showAbnormalFields
              ? html`
                  <div class="form-item">
                    <label class="form-label">异常原因</label>
                    <input
                      type="text"
                      class="form-input"
                      placeholder="请输入异常原因"
                      .value="${this.actionAbnormalReason}"
                      @input="${(e: Event) => {
                        const target = e.target as HTMLInputElement;
                        this.actionAbnormalReason = target.value;
                      }}"
                    />
                  </div>
                  <div class="form-item">
                    <label class="form-label">异常详情</label>
                    <textarea
                      class="form-textarea"
                      placeholder="请输入异常详情说明"
                      .value="${this.actionAbnormalDetail}"
                      @input="${(e: Event) => {
                        const target = e.target as HTMLTextAreaElement;
                        this.actionAbnormalDetail = target.value;
                      }}"
                    ></textarea>
                  </div>
                `
              : ''}
            <div class="form-item">
              <label class="form-label ${this.actionType === 'return' ? 'required' : ''}">
                ${this.actionType === 'return' ? '<span class="required">*</span>' : ''}
                ${this.actionType === 'return' ? '退回原因' : '备注'}
              </label>
              <textarea
                class="form-textarea"
                placeholder="请输入${this.actionType === 'return' ? '退回原因' : '备注'}"
                .value="${this.actionRemark}"
                @input="${(e: Event) => {
                  const target = e.target as HTMLTextAreaElement;
                  this.actionRemark = target.value;
                }}"
              ></textarea>
            </div>
          </div>
          <div class="modal-footer">
            <button class="btn btn-default" @click="${this.closeActionModal}">
              取消
            </button>
            <button
              class="btn ${this.actionType === 'return' ? 'btn-danger' : 'btn-primary'}"
              @click="${this.executeAction}"
              .disabled="${this.actionType === 'return' && !this.actionRemark}"
            >
              确认提交
            </button>
          </div>
        </div>
      </div>
    `;
  }

  private openActionModal(type: 'submit' | 'verify' | 'review' | 'return') {
    this.actionType = type;
    this.actionRemark = '';
    this.actionResult = 'normal';
    this.actionAbnormalReason = '';
    this.actionAbnormalDetail = '';
    this.showActionModal = true;
  }

  private closeActionModal() {
    this.showActionModal = false;
    this.actionType = null;
    this.actionRemark = '';
    this.actionAbnormalReason = '';
    this.actionAbnormalDetail = '';
  }

  private async executeAction() {
    if (!this.detail || !this.actionType) return;

    try {
      const id = this.detail.id;
      const version = this.detail.version;

      switch (this.actionType) {
        case 'submit':
          await inspectionApi.submitInspection(id, version);
          break;
        case 'verify':
          await inspectionApi.verifyInspection(id, {
            result: this.actionResult,
            remark: this.actionRemark,
            abnormalReason: this.actionAbnormalReason || undefined,
            abnormalDetail: this.actionAbnormalDetail || undefined,
            version,
          });
          break;
        case 'review':
          await inspectionApi.reviewInspection(id, {
            result: this.actionResult,
            remark: this.actionRemark,
            version,
          });
          break;
        case 'return':
          await inspectionApi.returnInspection(id, {
            remark: this.actionRemark,
            abnormalReason: this.actionAbnormalReason || undefined,
            version,
          });
          break;
      }

      this.closeActionModal();
      this.store.refreshData();
      alert('操作成功');
    } catch (error) {
      console.error('操作失败:', error);
      alert('操作失败：' + (error as Error).message);
    }
  }

  private goBack() {
    window.history.back();
  }
}
