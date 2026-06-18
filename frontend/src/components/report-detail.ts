import { html, css, LitElement } from 'lit';
import { customElement, state, property } from 'lit/decorators.js';
import { reportsApi, auditApi, correctionsApi } from '../services/api';
import { authStore } from '../store/auth';
import {
  formatDate,
  getStatusText,
  getStatusClass,
  getActionText,
  getRoleText,
} from '../utils/format';
import type { ProgressReportDetail, AuditLog, Correction } from '../types';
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
  private showCorrectionModal = false;

  @state()
  private correctionReason = '';

  @state()
  private correctionContent = '';

  @state()
  private showResolveModal = false;

  @state()
  private resolveContent = '';

  @state()
  private selectedCorrectionId: number | null = null;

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
    }

    .status-tag {
      display: inline-block;
      padding: 4px 12px;
      font-size: 14px;
      border-radius: 4px;
      font-weight: 500;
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
      max-width: 500px;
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

    .form-input,
    .form-textarea {
      width: 100%;
      padding: 8px 12px;
      font-size: 14px;
      border: 1px solid #d9d9d9;
      border-radius: 4px;
      font-family: inherit;
    }

    .form-textarea {
      min-height: 100px;
      resize: vertical;
    }

    .correction-item {
      padding: 12px;
      border: 1px solid #f0f0f0;
      border-radius: 6px;
      margin-bottom: 12px;
    }

    .correction-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 8px;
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
    }

    .correction-content {
      font-size: 13px;
      color: #666;
      background: #f5f5f5;
      padding: 8px 12px;
      border-radius: 4px;
    }

    .correction-meta {
      font-size: 12px;
      color: #999;
      margin-top: 8px;
      display: flex;
      gap: 16px;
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
    this.showRejectModal = true;
  }

  private closeRejectModal() {
    this.showRejectModal = false;
    this.rejectComment = '';
  }

  private async handleReject() {
    if (!this.report) return;
    this.actionLoading = 'reject';
    try {
      await reportsApi.reject(this.reportId, this.rejectComment);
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
    this.showCorrectionModal = true;
  }

  private closeCorrectionModal() {
    this.showCorrectionModal = false;
    this.correctionReason = '';
    this.correctionContent = '';
  }

  private async handleCreateCorrection() {
    if (!this.report || !this.correctionReason.trim()) {
      alert('请填写补正原因');
      return;
    }
    this.actionLoading = 'correction';
    try {
      await correctionsApi.create(
        this.reportId,
        this.correctionReason,
        this.correctionContent
      );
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
    this.showResolveModal = true;
  }

  private closeResolveModal() {
    this.showResolveModal = false;
    this.selectedCorrectionId = null;
    this.resolveContent = '';
  }

  private async handleResolveCorrection() {
    if (!this.selectedCorrectionId) return;
    this.actionLoading = 'resolve';
    try {
      await correctionsApi.resolve(this.selectedCorrectionId, this.resolveContent);
      this.closeResolveModal();
      this.loadData();
    } catch (err) {
      alert(err instanceof Error ? err.message : '操作失败');
    } finally {
      this.actionLoading = '';
    }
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

    return html`
      <div class="back-btn" @click=${this.handleBack}>← 返回列表</div>

      ${report.is_overdue
        ? html`
            <div class="alert alert-error">
              ⚠️ 该报告已逾期，逾期原因：${report.overdue_reason || '未填写'}
              ${role === 'review_chief' ? html`<br>逾期单据不能直接归档，请先处理逾期问题` : ''}
            </div>
          `
        : ''}

      <div class="card">
        <div class="detail-header">
          <div>
            <h1 class="detail-title">${report.project_name}</h1>
            <div class="detail-meta">
              <span>报告编号：${report.report_no}</span>
              <span>报告期：${report.report_period}</span>
              <span class="status-tag ${getStatusClass(report.status)}">
                ${getStatusText(report.status)}
              </span>
            </div>
          </div>
          <div class="action-buttons">
            ${canEdit
              ? html`
                  <button class="btn btn-primary" @click=${this.handleEdit}>
                    编辑
                  </button>
                `
              : ''}
            ${canSubmit
              ? html`
                  <button
                    class="btn btn-primary"
                    @click=${this.handleSubmit}
                    ?disabled=${this.actionLoading === 'submit'}
                  >
                    ${this.actionLoading === 'submit' ? '提交中...' : '提交审核'}
                  </button>
                `
              : ''}
            ${canReview
              ? html`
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
                `
              : ''}
            ${canReject
              ? html`
                  <button
                    class="btn btn-warning"
                    @click=${this.openRejectModal}
                    ?disabled=${this.actionLoading === 'reject'}
                  >
                    退回补正
                  </button>
                `
              : ''}
            ${canCreateCorrection
              ? html`
                  <button
                    class="btn btn-warning"
                    @click=${this.openCorrectionModal}
                    ?disabled=${this.actionLoading === 'correction'}
                  >
                    发起补正
                  </button>
                `
              : ''}
            ${canArchive
              ? html`
                  <button
                    class="btn btn-primary"
                    @click=${this.handleArchive}
                    ?disabled=${this.actionLoading === 'archive'}
                  >
                    ${this.actionLoading === 'archive' ? '归档中...' : '复核归档'}
                  </button>
                `
              : ''}
            ${canSync
              ? html`
                  <button
                    class="btn btn-primary"
                    @click=${this.handleSync}
                    ?disabled=${this.actionLoading === 'sync'}
                  >
                    ${this.actionLoading === 'sync' ? '同步中...' : '同步'}
                  </button>
                `
              : ''}
          </div>
        </div>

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

        ${report.content
          ? html`
              <div class="detail-section">
                <h3 class="section-title">报告内容</h3>
                <div class="content-block">${report.content}</div>
              </div>
            `
          : ''}

        ${report.anomaly_reason
          ? html`
              <div class="detail-section">
                <h3 class="section-title">异常原因</h3>
                <div class="alert alert-warning">${report.anomaly_reason}</div>
              </div>
            `
          : ''}

        ${report.review_comment
          ? html`
              <div class="detail-section">
                <h3 class="section-title">审核意见</h3>
                <div class="content-block">${report.review_comment}</div>
              </div>
            `
          : ''}

        ${report.archive_comment
          ? html`
              <div class="detail-section">
                <h3 class="section-title">归档意见</h3>
                <div class="content-block">${report.archive_comment}</div>
              </div>
            `
          : ''}
      </div>

      ${this.corrections.length > 0
        ? html`
            <div class="card">
              <h3 class="section-title">补正记录</h3>
              ${this.corrections.map(
                (c) => html`
                  <div class="correction-item">
                    <div class="correction-header">
                      <span class="correction-no">${c.correction_no}</span>
                      <span
                        class="correction-status correction-${c.status}"
                      >
                        ${c.status === 'pending' ? '待处理' : '已完成'}
                      </span>
                    </div>
                    <div class="correction-reason">原因：${c.reason}</div>
                    ${c.content
                      ? html`
                          <div class="correction-content">
                            补正说明：${c.content}
                          </div>
                        `
                      : ''}
                    <div class="correction-meta">
                      <span>发起时间：${formatDate(c.raised_at)}</span>
                      ${c.resolved_at
                        ? html`<span
                            >完成时间：${formatDate(c.resolved_at)}</span
                          >`
                        : ''}
                    </div>
                    ${canResolveCorrection && c.status === 'pending'
                      ? html`
                          <button
                            class="btn btn-primary btn-sm"
                            style="margin-top: 8px;"
                            @click=${() => this.openResolveModal(c.id)}
                          >
                            完成补正
                          </button>
                        `
                      : ''}
                  </div>
                `
              )}
            </div>
          `
        : ''}

      <div class="card">
        <h3 class="section-title">审计轨迹</h3>
        ${this.auditLogs.length === 0
          ? html`<div class="empty">暂无记录</div>`
          : html`
              <div class="timeline">
                ${this.auditLogs.map(
                  (log) => html`
                    <div class="timeline-item">
                      <div class="timeline-time">
                        ${formatDate(log.created_at)}
                      </div>
                      <div class="timeline-content">
                        <span class="timeline-user">
                          ${log.user?.full_name || '未知用户'}
                        </span>
                        <span> (${getRoleText(log.user?.role || '')}) </span>
                        <span>${getActionText(log.action)}</span>
                        ${log.old_status
                          ? html`
                              <span style="color: #999;">
                                （${getStatusText(log.old_status)} →
                                ${getStatusText(log.new_status || '')}）
                              </span>
                            `
                          : ''}
                      </div>
                      ${log.remark
                        ? html`<div class="timeline-remark">${log.remark}</div>`
                        : ''}
                    </div>
                  `
                )}
              </div>
            `}
      </div>

      <!-- 退回补正弹窗 -->
      ${this.showRejectModal
        ? html`
            <div class="modal-overlay" @click=${this.closeRejectModal}>
              <div class="modal" @click=${(e: Event) => e.stopPropagation()}>
                <div class="modal-header">
                  <span class="modal-title">退回补正</span>
                  <button class="modal-close" @click=${this.closeRejectModal}>
                    ×
                  </button>
                </div>
                <div class="modal-body">
                  <div class="form-item">
                    <label class="form-label">补正原因</label>
                    <textarea
                      class="form-textarea"
                      .value=${this.rejectComment}
                      @input=${(e: Event) =>
                        (this.rejectComment = (e.target as HTMLTextAreaElement)
                          .value)}
                      placeholder="请输入退回原因..."
                    ></textarea>
                  </div>
                </div>
                <div class="modal-footer">
                  <button class="btn" @click=${this.closeRejectModal}>
                    取消
                  </button>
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
          `
        : ''}

      <!-- 发起补正弹窗 -->
      ${this.showCorrectionModal
        ? html`
            <div class="modal-overlay" @click=${this.closeCorrectionModal}>
              <div class="modal" @click=${(e: Event) => e.stopPropagation()}>
                <div class="modal-header">
                  <span class="modal-title">发起补正</span>
                  <button
                    class="modal-close"
                    @click=${this.closeCorrectionModal}
                  >
                    ×
                  </button>
                </div>
                <div class="modal-body">
                  <div class="form-item">
                    <label class="form-label">补正原因</label>
                    <input
                      type="text"
                      class="form-input"
                      .value=${this.correctionReason}
                      @input=${(e: Event) =>
                        (this.correctionReason = (e.target as HTMLInputElement)
                          .value)}
                      placeholder="请输入补正原因"
                    />
                  </div>
                  <div class="form-item">
                    <label class="form-label">补正说明</label>
                    <textarea
                      class="form-textarea"
                      .value=${this.correctionContent}
                      @input=${(e: Event) =>
                        (this.correctionContent = (e.target as HTMLTextAreaElement)
                          .value)}
                      placeholder="请详细说明需要补正的内容..."
                    ></textarea>
                  </div>
                </div>
                <div class="modal-footer">
                  <button class="btn" @click=${this.closeCorrectionModal}>
                    取消
                  </button>
                  <button
                    class="btn btn-warning"
                    @click=${this.handleCreateCorrection}
                    ?disabled=${this.actionLoading === 'correction'}
                  >
                    ${this.actionLoading === 'correction'
                      ? '提交中...'
                      : '确认发起'}
                  </button>
                </div>
              </div>
            </div>
          `
        : ''}

      <!-- 完成补正弹窗 -->
      ${this.showResolveModal
        ? html`
            <div class="modal-overlay" @click=${this.closeResolveModal}>
              <div class="modal" @click=${(e: Event) => e.stopPropagation()}>
                <div class="modal-header">
                  <span class="modal-title">完成补正</span>
                  <button
                    class="modal-close"
                    @click=${this.closeResolveModal}
                  >
                    ×
                  </button>
                </div>
                <div class="modal-body">
                  <div class="form-item">
                    <label class="form-label">补正内容</label>
                    <textarea
                      class="form-textarea"
                      .value=${this.resolveContent}
                      @input=${(e: Event) =>
                        (this.resolveContent = (e.target as HTMLTextAreaElement)
                          .value)}
                      placeholder="请填写补正后的内容说明..."
                    ></textarea>
                  </div>
                </div>
                <div class="modal-footer">
                  <button class="btn" @click=${this.closeResolveModal}>
                    取消
                  </button>
                  <button
                    class="btn btn-primary"
                    @click=${this.handleResolveCorrection}
                    ?disabled=${this.actionLoading === 'resolve'}
                  >
                    ${this.actionLoading === 'resolve'
                      ? '提交中...'
                      : '确认完成'}
                  </button>
                </div>
              </div>
            </div>
          `
        : ''}
    `;
  }
}
