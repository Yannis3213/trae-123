import { LitElement, html, css, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { apiClient } from '../api-client';
import type { ServiceTicket, AuditTrail, User, Status, Priority, ActionType } from '../types';

@customElement('ticket-detail')
export class TicketDetail extends LitElement {
  @property({ type: Object })
  ticket: ServiceTicket | null = null;

  @property({ type: Array })
  auditTrail: AuditTrail[] = [];

  @property({ type: Object })
  currentUser: User | null = null;

  @property({ type: Array })
  allUsers: User[] = [];

  @state()
  showProcessModal = false;

  @state()
  showVerifyModal = false;

  @state()
  showReturnModal = false;

  @state()
  showCorrectModal = false;

  @state()
  showArchiveModal = false;

  @state()
  processForm = {
    evidence: '',
  };

  @state()
  verifyForm = { remark: '' };

  @state()
  returnForm = { exception_reason: '' };

  @state()
  correctForm = {
    remark: '',
    description: '',
    customer_contact: '',
  };

  @state()
  submitting = false;

  @state()
  error: string | null = null;

  static styles = css`
    :host {
      display: block;
      height: 100%;
      overflow-y: auto;
    }

    .empty {
      padding: 64px 24px;
      text-align: center;
      color: #94a3b8;
    }

    .empty-icon {
      width: 64px;
      height: 64px;
      color: #cbd5e1;
      margin: 0 auto 16px;
      opacity: 0.5;
    }

    .detail-header {
      padding: 20px;
      border-bottom: 1px solid #f1f5f9;
      background: linear-gradient(135deg, #f8fafc 0%, #ffffff 100%);
    }

    .detail-title-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 12px;
    }

    .ticket-title {
      font-size: 16px;
      font-weight: 600;
      color: #1e293b;
      display: flex;
      align-items: center;
      gap: 10px;
    }

    .ticket-id {
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      color: #0d9488;
      font-size: 13px;
    }

    .detail-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 12px 20px;
      padding: 20px;
      border-bottom: 1px solid #f1f5f9;
    }

    .detail-field {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }

    .field-label {
      font-size: 11px;
      font-weight: 600;
      color: #64748b;
      text-transform: uppercase;
      letter-spacing: 0.5px;
    }

    .field-value {
      font-size: 14px;
      color: #1e293b;
      line-height: 1.5;
    }

    .description-block {
      padding: 20px;
      border-bottom: 1px solid #f1f5f9;
    }

    .section-title {
      font-size: 13px;
      font-weight: 600;
      color: #1e293b;
      margin-bottom: 12px;
      display: flex;
      align-items: center;
      gap: 8px;
    }

    .description-text {
      background: #f8fafc;
      padding: 12px 16px;
      border-radius: 8px;
      font-size: 13px;
      line-height: 1.7;
      color: #334155;
      white-space: pre-wrap;
      border: 1px solid #e2e8f0;
    }

    .process-block {
      padding: 20px;
      border-bottom: 1px solid #f1f5f9;
      background: #eff6ff10;
    }

    .result-card {
      background: white;
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      padding: 14px 16px;
      margin-bottom: 10px;
    }

    .result-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 8px;
      font-size: 12px;
      font-weight: 600;
      color: #64748b;
    }

    .result-content {
      font-size: 13px;
      color: #1e293b;
      line-height: 1.6;
      white-space: pre-wrap;
    }

    .result-card.evidence { border-left: 3px solid #10b981; }
    .result-card.exception { border-left: 3px solid #ef4444; }
    .result-card.return { border-left: 3px solid #f59e0b; }
    .result-card.verify { border-left: 3px solid #3b82f6; }
    .result-card.archive { border-left: 3px solid #64748b; }

    .timeline {
      padding: 20px;
    }

    .timeline-list {
      position: relative;
      padding-left: 24px;
    }

    .timeline-list::before {
      content: '';
      position: absolute;
      left: 7px;
      top: 8px;
      bottom: 8px;
      width: 2px;
      background: #e2e8f0;
    }

    .timeline-item {
      position: relative;
      padding-bottom: 16px;
    }

    .timeline-item:last-child {
      padding-bottom: 0;
    }

    .timeline-dot {
      position: absolute;
      left: -24px;
      top: 4px;
      width: 16px;
      height: 16px;
      border-radius: 50%;
      background: white;
      border: 2px solid #0d9488;
      display: flex;
      align-items: center;
      justify-content: center;
    }

    .timeline-dot-inner {
      width: 6px;
      height: 6px;
      border-radius: 50%;
      background: #0d9488;
    }

    .timeline-header {
      display: flex;
      align-items: center;
      gap: 8px;
      margin-bottom: 4px;
      flex-wrap: wrap;
    }

    .timeline-action {
      font-size: 13px;
      font-weight: 600;
      color: #1e293b;
    }

    .timeline-user {
      font-size: 12px;
      color: #0d9488;
    }

    .timeline-time {
      font-size: 11px;
      color: #94a3b8;
      margin-bottom: 6px;
    }

    .timeline-notes {
      font-size: 12px;
      color: #475569;
      line-height: 1.6;
      background: #f8fafc;
      padding: 8px 12px;
      border-radius: 6px;
      border: 1px solid #f1f5f9;
    }

    .status-change {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font-size: 11px;
      color: #64748b;
    }

    .action-bar {
      padding: 16px 20px;
      background: #f8fafc;
      border-top: 1px solid #e2e8f0;
      display: flex;
      flex-wrap: wrap;
      gap: 10px;
      position: sticky;
      bottom: 0;
    }

    .badge {
      display: inline-flex;
      align-items: center;
      padding: 2px 8px;
      border-radius: 999px;
      font-size: 11px;
      font-weight: 600;
      line-height: 1.6;
    }

    .badge-registered { background: #eff6ff; color: #1d4ed8; }
    .badge-processing { background: #fef3c7; color: #92400e; }
    .badge-verified { background: #d1fae5; color: #065f46; }
    .badge-returned { background: #fee2e2; color: #991b1b; }
    .badge-archived { background: #f1f5f9; color: #475569; }
    .badge-conflict { background: #fef9c3; color: #854d0e; }

    .btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 6px;
      padding: 7px 14px;
      border: 1px solid transparent;
      border-radius: 8px;
      font-weight: 500;
      font-size: 13px;
      cursor: pointer;
      transition: all 0.15s ease;
      white-space: nowrap;
    }
    .btn:disabled { opacity: 0.5; cursor: not-allowed; }
    .btn-primary { background: #0d9488; color: white; }
    .btn-primary:hover:not(:disabled) { background: #0f766e; }
    .btn-success { background: #10b981; color: white; }
    .btn-success:hover:not(:disabled) { background: #059669; }
    .btn-danger { background: #ef4444; color: white; }
    .btn-danger:hover:not(:disabled) { background: #dc2626; }
    .btn-warning { background: #f59e0b; color: white; }
    .btn-warning:hover:not(:disabled) { background: #d97706; }
    .btn-info { background: #3b82f6; color: white; }
    .btn-info:hover:not(:disabled) { background: #2563eb; }
    .btn-secondary { background: white; color: #1e293b; border-color: #e2e8f0; }
    .btn-secondary:hover:not(:disabled) { background: #f8fafc; border-color: #cbd5e1; }

    .modal-overlay {
      position: fixed; inset: 0; background: rgba(0,0,0,0.5);
      display: flex; align-items: center; justify-content: center; z-index: 1000; padding: 24px;
    }
    .modal {
      background: white; border-radius: 16px; box-shadow: 0 20px 40px rgba(0,0,0,0.2);
      width: 100%; max-width: 520px; max-height: 90vh; display: flex; flex-direction: column; overflow: hidden;
    }
    .modal-header { padding: 20px 24px; border-bottom: 1px solid #f1f5f9; display: flex; align-items: center; justify-content: space-between; }
    .modal-title { font-size: 18px; font-weight: 600; }
    .modal-close { background: none; border: none; cursor: pointer; padding: 4px; border-radius: 6px; color: #94a3b8; display: flex; }
    .modal-close:hover { background: #f1f5f9; color: #1e293b; }
    .modal-body { padding: 24px; overflow-y: auto; flex: 1; }
    .modal-footer { padding: 16px 24px; border-top: 1px solid #f1f5f9; display: flex; justify-content: flex-end; gap: 12px; background: #f8fafc; }
    .form-group { margin-bottom: 16px; }
    .form-label { display: block; margin-bottom: 6px; font-weight: 500; font-size: 13px; color: #1e293b; }
    .form-textarea, .form-input {
      width: 100%; padding: 8px 12px; border: 1px solid #e2e8f0; border-radius: 8px;
      background: white; color: #1e293b; font-size: 14px; font-family: inherit;
    }
    .form-textarea:focus, .form-input:focus {
      outline: none; border-color: #0d9488; box-shadow: 0 0 0 3px #ccfbf1;
    }
    .form-textarea { resize: vertical; min-height: 90px; }
    .error-text { color: #ef4444; font-size: 13px; margin-top: 8px; }

    .priority-badge-low { background: #f1f5f9; color: #475569; }
    .priority-badge-medium { background: #ccfbf1; color: #0f766e; }
    .priority-badge-high { background: #fef3c7; color: #92400e; }
    .priority-badge-urgent { background: #fee2e2; color: #991b1b; }
  `;

  getStatusLabel(status: Status): string {
    const labels: Record<Status, string> = {
      registered: '待登记',
      processing: '办理中',
      verified: '待复核',
      returned: '已退回',
      archived: '已归档',
      conflict: '冲突',
    };
    return labels[status] || status;
  }

  getPriorityLabel(priority: Priority): string {
    const labels: Record<Priority, string> = {
      low: '低',
      medium: '中',
      high: '高',
      urgent: '紧急',
    };
    return labels[priority] || priority;
  }

  getActionLabel(action: ActionType): string {
    const labels: Record<ActionType, string> = {
      register: '登记',
      process: '办理',
      verify: '核验通过',
      return: '退回',
      correct: '补正',
      archive: '归档',
      retry: '重试',
      import: '导入',
      conflict: '冲突',
      update_status: '更新状态',
    };
    return labels[action] || action;
  }

  formatDateTime(dateStr?: string | null): string {
    if (!dateStr) return '';
    try {
      return new Date(dateStr).toLocaleString('zh-CN', {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return dateStr;
    }
  }

  getConsultantName(): string {
    if (!this.ticket || !this.ticket.assigned_to) return '-';
    const u = this.allUsers.find(u => u.id === this.ticket!.assigned_to);
    return u?.display_name || '-';
  }

  getReviewerName(): string {
    if (!this.ticket || !this.ticket.reviewed_by) return '-';
    const u = this.allUsers.find(u => u.id === this.ticket!.reviewed_by);
    return u?.display_name || '-';
  }

  getAuditTrailItemByAction(action: ActionType): AuditTrail | undefined {
    return [...this.auditTrail].reverse().find(t => t.action === action);
  }

  canProcess(): boolean {
    if (!this.currentUser || !this.ticket) return false;
    if (this.currentUser.role !== 'consultant') return false;
    if (this.currentUser.id !== this.ticket.assigned_to) return false;
    return this.ticket.status === 'registered' || this.ticket.status === 'returned';
  }

  canCorrect(): boolean {
    if (!this.currentUser || !this.ticket) return false;
    if (this.currentUser.role !== 'consultant') return false;
    if (this.currentUser.id !== this.ticket.assigned_to) return false;
    return this.ticket.status === 'returned';
  }

  canVerify(): boolean {
    if (!this.currentUser || !this.ticket) return false;
    return this.currentUser.role === 'leader' && this.ticket.status === 'processing';
  }

  canReturn(): boolean {
    if (!this.currentUser || !this.ticket) return false;
    return this.currentUser.role === 'leader' && this.ticket.status === 'processing';
  }

  canArchive(): boolean {
    if (!this.currentUser || !this.ticket) return false;
    return this.currentUser.role === 'leader' && this.ticket.status === 'verified';
  }

  resetForms() {
    this.processForm = { evidence: '' };
    this.verifyForm = { remark: '' };
    this.returnForm = { exception_reason: '' };
    this.correctForm = {
      remark: '',
      description: this.ticket?.description || '',
      customer_contact: this.ticket?.customer_contact || '',
    };
    this.error = null;
  }

  async handleProcess() {
    if (!this.ticket || !this.currentUser) return;
    if (!this.processForm.evidence.trim()) {
      this.error = '请填写办理内容';
      return;
    }
    this.submitting = true;
    this.error = null;
    try {
      const result = await apiClient.processTicket(this.ticket.id, {
        evidence: this.processForm.evidence,
        operator_id: this.currentUser.id,
      });
      this.showProcessModal = false;
      this.dispatchEvent(new CustomEvent('processed', { detail: result }));
    } catch (e) {
      this.error = e instanceof Error ? e.message : '办理失败';
    } finally {
      this.submitting = false;
    }
  }

  async handleVerify() {
    if (!this.ticket || !this.currentUser) return;
    this.submitting = true;
    this.error = null;
    try {
      await apiClient.verifyTicket(this.ticket.id, {
        remark: this.verifyForm.remark || '核验通过',
        operator_id: this.currentUser.id,
      });
      this.showVerifyModal = false;
      this.dispatchEvent(new CustomEvent('verify'));
    } catch (e) {
      this.error = e instanceof Error ? e.message : '核验失败';
    } finally {
      this.submitting = false;
    }
  }

  async handleReturn() {
    if (!this.ticket || !this.currentUser) return;
    if (!this.returnForm.exception_reason.trim()) {
      this.error = '请填写退回原因';
      return;
    }
    this.submitting = true;
    this.error = null;
    try {
      await apiClient.returnTicket(this.ticket.id, {
        exception_reason: this.returnForm.exception_reason,
        operator_id: this.currentUser.id,
      });
      this.showReturnModal = false;
      this.dispatchEvent(new CustomEvent('return'));
    } catch (e) {
      this.error = e instanceof Error ? e.message : '退回失败';
    } finally {
      this.submitting = false;
    }
  }

  async handleCorrect() {
    if (!this.ticket || !this.currentUser) return;
    if (!this.correctForm.remark.trim()) {
      this.error = '请填写补正说明';
      return;
    }
    this.submitting = true;
    this.error = null;
    try {
      const payload: Record<string, unknown> = {
        remark: this.correctForm.remark,
        operator_id: this.currentUser.id,
      };
      if (this.correctForm.description && this.correctForm.description !== this.ticket.description) {
        payload.description = this.correctForm.description;
      }
      if (this.correctForm.customer_contact && this.correctForm.customer_contact !== this.ticket.customer_contact) {
        payload.customer_contact = this.correctForm.customer_contact;
      }
      await apiClient.correctTicket(this.ticket.id, payload as any);
      this.showCorrectModal = false;
      this.dispatchEvent(new CustomEvent('correct'));
    } catch (e) {
      this.error = e instanceof Error ? e.message : '补正失败';
    } finally {
      this.submitting = false;
    }
  }

  async handleArchive() {
    if (!this.ticket) return;
    this.submitting = true;
    this.error = null;
    try {
      await apiClient.archiveTicket(this.ticket.id);
      this.showArchiveModal = false;
      this.dispatchEvent(new CustomEvent('archive'));
    } catch (e) {
      this.error = e instanceof Error ? e.message : '归档失败';
    } finally {
      this.submitting = false;
    }
  }

  openModal(modal: string) {
    this.resetForms();
    (this as any)[`show${modal}Modal`] = true;
    this.requestUpdate();
  }

  closeModal(modal: string) {
    (this as any)[`show${modal}Modal`] = false;
    this.error = null;
    this.requestUpdate();
  }

  renderModal(title: string, type: string, content: unknown, onSubmit: () => void, submitText: string, submitClass = 'btn-primary') {
    const showKey = `show${type}Modal` as keyof this;
    if (!(this as any)[showKey]) return nothing;

    return html`
      <div class="modal-overlay" @click=${(e: MouseEvent) => { if (e.target === e.currentTarget) this.closeModal(type); }}>
        <div class="modal">
          <div class="modal-header">
            <div class="modal-title">${title}</div>
            <button class="modal-close" @click=${() => this.closeModal(type)}>
              <svg class="icon icon-md" viewBox="0 0 24 24"><path d="M6 18L18 6M6 6l12 12"></path></svg>
            </button>
          </div>
          <div class="modal-body">
            ${content}
            ${this.error ? html`<div class="error-text">${this.error}</div>` : nothing}
          </div>
          <div class="modal-footer">
            <button class="btn btn-secondary" @click=${() => this.closeModal(type)}>取消</button>
            <button class="btn ${submitClass}" ?disabled=${this.submitting} @click=${onSubmit}>
              ${this.submitting ? '提交中...' : submitText}
            </button>
          </div>
        </div>
      </div>
    `;
  }

  renderEmpty() {
    return html`
      <div class="empty">
        <svg class="empty-icon icon" viewBox="0 0 24 24"><path d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"></path></svg>
        <div style="font-size: 15px; font-weight: 500; margin-bottom: 6px;">选择一个工单查看详情</div>
        <div style="font-size: 13px;">点击左侧列表中的工单卡片</div>
      </div>
    `;
  }

  renderAuditTrail() {
    if (this.auditTrail.length === 0) return nothing;
    return html`
      <div class="timeline">
        <div class="section-title">
          <svg class="icon icon-sm" style="color: #0d9488;" viewBox="0 0 24 24"><path d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>
          审计轨迹
        </div>
        <div class="timeline-list">
          ${this.auditTrail.map(trail => html`
            <div class="timeline-item">
              <div class="timeline-dot"><div class="timeline-dot-inner"></div></div>
              <div class="timeline-header">
                <span class="timeline-action">${this.getActionLabel(trail.action)}</span>
                <span class="timeline-user">${trail.operator_name}</span>
                ${trail.old_status && trail.new_status
                  ? html`<span class="status-change">
                      <span class="badge badge-${trail.old_status}" style="padding: 1px 6px;">${this.getStatusLabel(trail.old_status as Status)}</span>
                      <svg class="icon icon-sm" viewBox="0 0 24 24"><path d="M17 8l4 4m0 0l-4 4m4-4H3"></path></svg>
                      <span class="badge badge-${trail.new_status}" style="padding: 1px 6px;">${this.getStatusLabel(trail.new_status as Status)}</span>
                    </span>`
                  : nothing}
              </div>
              <div class="timeline-time">${this.formatDateTime(trail.created_at)}</div>
              ${trail.remark
                ? html`<div class="timeline-notes">${trail.remark}</div>`
                : nothing}
              ${trail.evidence
                ? html`<div class="timeline-notes" style="margin-top: 6px; border-left: 3px solid #10b981;"><strong>证据：</strong>${trail.evidence}</div>`
                : nothing}
            </div>
          `)}
        </div>
      </div>
    `;
  }

  renderActions() {
    const buttons = [];

    if (this.canProcess()) {
      buttons.push(html`<button class="btn btn-primary" @click=${() => this.openModal('Process')}>
        <svg class="icon icon-sm" viewBox="0 0 24 24"><path d="M14.828 14.828a4 4 0 01-5.656 0M9 10h.01M15 10h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>
        办理工单
      </button>`);
    }

    if (this.canCorrect()) {
      buttons.push(html`<button class="btn btn-warning" @click=${() => this.openModal('Correct')}>
        <svg class="icon icon-sm" viewBox="0 0 24 24"><path d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"></path></svg>
        补正资料
      </button>`);
    }

    if (this.canVerify()) {
      buttons.push(html`<button class="btn btn-success" @click=${() => this.openModal('Verify')}>
        <svg class="icon icon-sm" viewBox="0 0 24 24"><path d="M5 13l4 4L19 7"></path></svg>
        核验通过
      </button>`);
      buttons.push(html`<button class="btn btn-danger" @click=${() => this.openModal('Return')}>
        <svg class="icon icon-sm" viewBox="0 0 24 24"><path d="M3 10h10a8 8 0 018 8v2M3 10l6 6m-6-6l6-6"></path></svg>
        退回
      </button>`);
    }

    if (this.canArchive()) {
      buttons.push(html`<button class="btn btn-info" @click=${() => this.openModal('Archive')}>
        <svg class="icon icon-sm" viewBox="0 0 24 24"><path d="M5 8h14M5 8a2 2 0 110-4h14a2 2 0 110 4M5 8v10a2 2 0 002 2h10a2 2 0 002-2V8m-9 4h4"></path></svg>
        归档
      </button>`);
    }

    if (buttons.length === 0) return nothing;

    return html`<div class="action-bar">${buttons}</div>`;
  }

  renderDetail() {
    if (!this.ticket) return this.renderEmpty();
    const t = this.ticket;
    const consultantName = this.getConsultantName();
    const reviewerName = this.getReviewerName();

    const verifyTrail = this.getAuditTrailItemByAction('verify');
    const correctTrail = this.getAuditTrailItemByAction('correct');
    const returnTrail = this.getAuditTrailItemByAction('return');
    const archiveTrail = this.getAuditTrailItemByAction('archive');

    return html`
      <div class="detail-header">
        <div class="detail-title-row">
          <div class="ticket-title">
            <svg class="icon icon-md" viewBox="0 0 24 24" style="color: #0d9488;"><path d="M15 5v2m0 4v2m0 4v2M5 5a2 2 0 00-2 2v3a2 2 0 110 4v3a2 2 0 002 2h14a2 2 0 002-2v-3a2 2 0 110-4V7a2 2 0 00-2-2H5z"></path></svg>
            ${t.customer_name}
            <span class="ticket-id">#${t.ticket_no}</span>
          </div>
          <div style="display: flex; gap: 6px;">
            <span class="badge priority-badge-${t.priority}">${this.getPriorityLabel(t.priority)}优先级</span>
            <span class="badge badge-${t.status}">${this.getStatusLabel(t.status)}</span>
          </div>
        </div>
        <div style="font-size: 12px; color: #64748b; display: flex; gap: 16px; flex-wrap: wrap;">
          <span>登记：${this.formatDateTime(t.registered_at)}</span>
          ${t.due_at ? html`<span>截止：${this.formatDateTime(t.due_at)}</span>` : nothing}
        </div>
      </div>

      <div class="detail-grid">
        <div class="detail-field">
          <span class="field-label">服务类型</span>
          <span class="field-value">${t.service_type}</span>
        </div>
        <div class="detail-field">
          <span class="field-label">联系方式</span>
          <span class="field-value">${t.customer_contact || '-'}</span>
        </div>
        <div class="detail-field">
          <span class="field-label">负责顾问</span>
          <span class="field-value">${consultantName}</span>
        </div>
        <div class="detail-field">
          <span class="field-label">复核主管</span>
          <span class="field-value">${reviewerName}</span>
        </div>
      </div>

      <div class="description-block">
        <div class="section-title">
          <svg class="icon icon-sm" style="color: #0d9488;" viewBox="0 0 24 24"><path d="M4 6h16M4 12h16M4 18h7"></path></svg>
          问题描述
        </div>
        <div class="description-text">${t.description}</div>
      </div>

      ${t.evidence
        ? html`
            <div class="process-block">
              <div class="section-title">
                <svg class="icon icon-sm" style="color: #0d9488;" viewBox="0 0 24 24"><path d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z"></path></svg>
                办理信息
              </div>
              <div class="result-card evidence">
                <div class="result-header"><span>办理结果/证据</span><span>${this.formatDateTime(t.processed_at)}</span></div>
                <div class="result-content">${t.evidence}</div>
              </div>
            </div>
          `
        : nothing}

      ${t.exception_reason && t.status === 'returned'
        ? html`
            <div class="process-block">
              <div class="section-title">
                <svg class="icon icon-sm" style="color: #f59e0b;" viewBox="0 0 24 24"><path d="M3 10h10a8 8 0 018 8v2M3 10l6 6m-6-6l6-6"></path></svg>
                退回信息
              </div>
              <div class="result-card return">
                <div class="result-header"><span>退回原因/异常</span><span>${this.formatDateTime(returnTrail?.created_at)}</span></div>
                <div class="result-content">${t.exception_reason}</div>
              </div>
            </div>
          `
        : nothing}

      ${verifyTrail
        ? html`
            <div class="process-block">
              <div class="section-title">
                <svg class="icon icon-sm" style="color: #3b82f6;" viewBox="0 0 24 24"><path d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>
                复核信息
              </div>
              <div class="result-card verify">
                <div class="result-header"><span>核验结论</span><span>${this.formatDateTime(t.verified_at)}</span></div>
                <div class="result-content">${verifyTrail.remark || '已核验'}</div>
              </div>
            </div>
          `
        : nothing}

      ${correctTrail
        ? html`
            <div class="process-block">
              <div class="section-title">
                <svg class="icon icon-sm" style="color: #f59e0b;" viewBox="0 0 24 24"><path d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"></path></svg>
                补正信息
              </div>
              <div class="result-card" style="border-left: 3px solid #f59e0b;">
                <div class="result-header"><span>补正说明</span><span>${this.formatDateTime(correctTrail.created_at)}</span></div>
                <div class="result-content">${correctTrail.remark || ''}</div>
              </div>
            </div>
          `
        : nothing}

      ${archiveTrail
        ? html`
            <div class="process-block">
              <div class="section-title">
                <svg class="icon icon-sm" style="color: #64748b;" viewBox="0 0 24 24"><path d="M5 8h14M5 8a2 2 0 110-4h14a2 2 0 110 4M5 8v10a2 2 0 002 2h10a2 2 0 002-2V8m-9 4h4"></path></svg>
                归档信息
              </div>
              <div class="result-card archive">
                <div class="result-header"><span>归档备注</span><span>${this.formatDateTime(t.archived_at)}</span></div>
                <div class="result-content">${archiveTrail.remark || '（无备注）'}</div>
              </div>
            </div>
          `
        : nothing}

      ${this.renderAuditTrail()}
      ${this.renderActions()}

      ${this.renderModal(
        '办理工单',
        'Process',
        html`
          <div class="form-group">
            <label class="form-label">办理内容（结果/证据） *</label>
            <textarea class="form-textarea" .value=${this.processForm.evidence}
              @input=${(e: Event) => { this.processForm.evidence = (e.target as HTMLTextAreaElement).value; this.requestUpdate(); }}
              placeholder="请填写办理过程、结果和证据..."></textarea>
          </div>
        `,
        () => this.handleProcess(),
        '提交办理',
        'btn-primary'
      )}

      ${this.renderModal(
        '核验通过',
        'Verify',
        html`
          <div class="form-group">
            <label class="form-label">核验结论</label>
            <textarea class="form-textarea" .value=${this.verifyForm.remark}
              @input=${(e: Event) => { this.verifyForm.remark = (e.target as HTMLTextAreaElement).value; this.requestUpdate(); }}
              placeholder="请填写核验意见..."></textarea>
          </div>
        `,
        () => this.handleVerify(),
        '确认核验',
        'btn-success'
      )}

      ${this.renderModal(
        '退回工单',
        'Return',
        html`
          <div class="form-group">
            <label class="form-label">退回原因 *</label>
            <textarea class="form-textarea" .value=${this.returnForm.exception_reason}
              @input=${(e: Event) => { this.returnForm.exception_reason = (e.target as HTMLTextAreaElement).value; this.requestUpdate(); }}
              placeholder="请详细说明退回原因..."></textarea>
          </div>
        `,
        () => this.handleReturn(),
        '确认退回',
        'btn-danger'
      )}

      ${this.renderModal(
        '补正资料',
        'Correct',
        html`
          <div class="form-group">
            <label class="form-label">补正说明 *</label>
            <textarea class="form-textarea" style="min-height: 70px;" .value=${this.correctForm.remark}
              @input=${(e: Event) => { this.correctForm.remark = (e.target as HTMLTextAreaElement).value; this.requestUpdate(); }}
              placeholder="请说明补正内容..."></textarea>
          </div>
          <div class="form-group">
            <label class="form-label">问题描述（可修改）</label>
            <textarea class="form-textarea" style="min-height: 70px;" .value=${this.correctForm.description}
              @input=${(e: Event) => { this.correctForm.description = (e.target as HTMLTextAreaElement).value; this.requestUpdate(); }}></textarea>
          </div>
          <div class="form-group">
            <label class="form-label">联系方式（可修改）</label>
            <input class="form-input" .value=${this.correctForm.customer_contact}
              @input=${(e: Event) => { this.correctForm.customer_contact = (e.target as HTMLInputElement).value; this.requestUpdate(); }}
              placeholder="可修改联系方式" />
          </div>
        `,
        () => this.handleCorrect(),
        '提交补正',
        'btn-warning'
      )}

      ${this.renderModal(
        '归档工单',
        'Archive',
        html`
          <div style="padding: 12px 0; color: #64748b; font-size: 13px;">
            确认将此工单归档吗？归档后工单将不可再修改。
          </div>
        `,
        () => this.handleArchive(),
        '确认归档',
        'btn-info'
      )}
    `;
  }

  render() {
    return html`<div class="detail-container" style="min-height: 100%; display: flex; flex-direction: column;">${this.renderDetail()}</div>`;
  }
}
