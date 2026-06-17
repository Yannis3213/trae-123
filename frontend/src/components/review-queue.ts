import { LitElement, html, css, nothing } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import type { ServiceTicket, BatchImport, User, Status, Priority } from '../types';

@customElement('review-queue')
export class ReviewQueue extends LitElement {
  @property({ type: Array })
  tickets: ServiceTicket[] = [];

  @property({ type: Array })
  batches: BatchImport[] = [];

  @property({ type: Object })
  currentUser: User | null = null;

  @property({ type: Array })
  allUsers: User[] = [];

  @property()
  currentTicketId?: string;

  static styles = css`
    :host {
      display: block;
      height: 100%;
      overflow-y: auto;
    }

    .section {
      border-bottom: 1px solid #f1f5f9;
    }

    .section:last-child {
      border-bottom: none;
    }

    .section-header {
      padding: 14px 20px;
      background: #f8fafc;
      border-bottom: 1px solid #f1f5f9;
      font-size: 13px;
      font-weight: 600;
      color: #1e293b;
      display: flex;
      align-items: center;
      justify-content: space-between;
      position: sticky;
      top: 0;
      z-index: 1;
    }

    .section-count {
      background: white;
      padding: 2px 10px;
      border-radius: 999px;
      font-size: 11px;
      font-weight: 600;
      color: #0d9488;
      border: 1px solid #99f6e4;
    }

    .list-item {
      padding: 14px 20px;
      border-bottom: 1px solid #f1f5f9;
      cursor: pointer;
      transition: background 0.15s ease;
    }

    .list-item:last-child {
      border-bottom: none;
    }

    .list-item:hover {
      background: #f8fafc;
    }

    .list-item.active {
      background: #ccfbf1;
      border-left: 3px solid #0d9488;
      padding-left: 17px;
    }

    .item-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 6px;
    }

    .item-id {
      font-size: 12px;
      font-weight: 600;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      color: #0d9488;
    }

    .item-customer {
      font-size: 14px;
      font-weight: 500;
      color: #1e293b;
      margin-bottom: 6px;
    }

    .item-meta {
      display: flex;
      align-items: center;
      justify-content: space-between;
      font-size: 11px;
      color: #64748b;
    }

    .badge {
      display: inline-flex;
      align-items: center;
      padding: 2px 8px;
      border-radius: 999px;
      font-size: 10px;
      font-weight: 600;
      line-height: 1.6;
    }

    .badge-verified { background: #d1fae5; color: #065f46; }
    .badge-registered { background: #eff6ff; color: #1d4ed8; }
    .badge-processing { background: #fef3c7; color: #92400e; }
    .badge-returned { background: #fee2e2; color: #991b1b; }
    .badge-archived { background: #f1f5f9; color: #475569; }
    .badge-conflict { background: #fef9c3; color: #854d0e; }

    .batch-card {
      padding: 14px 20px;
      border-bottom: 1px solid #f1f5f9;
      cursor: pointer;
      transition: background 0.15s ease;
    }

    .batch-card:hover {
      background: #f8fafc;
    }

    .batch-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 10px;
    }

    .batch-no {
      font-size: 13px;
      font-weight: 600;
      color: #1e293b;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    }

    .batch-success {
      font-size: 13px;
      font-weight: 700;
    }

    .batch-success.high { color: #059669; }
    .batch-success.medium { color: #d97706; }
    .batch-success.low { color: #dc2626; }

    .batch-stats {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 6px;
      margin-bottom: 8px;
    }

    .stat-item {
      text-align: center;
      padding: 6px 4px;
      border-radius: 6px;
      font-size: 11px;
    }

    .stat-new { background: #d1fae5; color: #065f46; }
    .stat-overwrite { background: #dbeafe; color: #1d4ed8; }
    .stat-conflict { background: #fef3c7; color: #92400e; }
    .stat-fail { background: #fee2e2; color: #991b1b; }

    .stat-count {
      font-size: 15px;
      font-weight: 700;
      line-height: 1.2;
      display: block;
    }

    .stat-label {
      font-size: 10px;
      opacity: 0.85;
    }

    .batch-meta {
      display: flex;
      align-items: center;
      justify-content: space-between;
      font-size: 11px;
      color: #64748b;
    }

    .empty {
      padding: 36px 24px;
      text-align: center;
      color: #94a3b8;
    }

    .empty-icon {
      width: 40px;
      height: 40px;
      color: #cbd5e1;
      margin: 0 auto 10px;
      opacity: 0.6;
    }

    .priority-dot {
      width: 6px;
      height: 6px;
      border-radius: 50%;
      display: inline-block;
      margin-right: 4px;
    }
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

  getPriorityColor(priority: Priority): string {
    const colors: Record<Priority, string> = {
      low: '#94a3b8',
      medium: '#0d9488',
      high: '#f59e0b',
      urgent: '#ef4444',
    };
    return colors[priority] || '#94a3b8';
  }

  getVerifiedTickets(): ServiceTicket[] {
    return this.tickets.filter(t => t.status === 'verified');
  }

  formatDateTime(dateStr?: string | null): string {
    if (!dateStr) return '';
    try {
      return new Date(dateStr).toLocaleString('zh-CN', {
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return '';
    }
  }

  getSuccessRateClass(rate: number): string {
    if (rate >= 90) return 'high';
    if (rate >= 60) return 'medium';
    return 'low';
  }

  calcSuccessRate(batch: BatchImport): number {
    return batch.total_count > 0 ? (batch.success_count / batch.total_count) * 100 : 0;
  }

  getUserName(userId: string | null): string {
    if (!userId) return '';
    const user = this.allUsers.find(u => u.id === userId);
    return user?.display_name || '';
  }

  handleSelectTicket(id: string) {
    this.dispatchEvent(new CustomEvent('select-ticket', { detail: id }));
  }

  handleViewBatch(batch: BatchImport) {
    this.dispatchEvent(new CustomEvent('view-batch', { detail: batch }));
  }

  renderVerifiedTickets() {
    const verified = this.getVerifiedTickets();

    if (verified.length === 0) {
      return html`
        <div class="empty">
          <svg class="empty-icon icon" viewBox="0 0 24 24"><path d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 012 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z"></path></svg>
          <div style="font-size: 13px; font-weight: 500; margin-bottom: 2px;">暂无待复核工单</div>
          <div style="font-size: 11px;">顾问办理完成后将显示在此</div>
        </div>
      `;
    }

    return verified.map(t => {
      const consultant = this.allUsers.find(u => u.id === t.assigned_to);
      return html`
      <div
        class="list-item ${this.currentTicketId === t.id ? 'active' : ''}"
        @click=${() => this.handleSelectTicket(t.id)}
      >
        <div class="item-header">
          <span class="item-id">#${t.ticket_no}</span>
          <span class="badge badge-verified">${this.getStatusLabel(t.status)}</span>
        </div>
        <div class="item-customer">
          <span class="priority-dot" style="background: ${this.getPriorityColor(t.priority)}"></span>
          ${t.customer_name}
        </div>
        <div class="item-meta">
          <span>${t.service_type}</span>
          <span>${consultant?.display_name ? '办理: ' + consultant.display_name : ''}</span>
        </div>
      </div>
    `});
  }

  renderBatches() {
    if (this.batches.length === 0) {
      return html`
        <div class="empty">
          <svg class="empty-icon icon" viewBox="0 0 24 24"><path d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12"></path></svg>
          <div style="font-size: 13px; font-weight: 500; margin-bottom: 2px;">暂无批量导入记录</div>
          <div style="font-size: 11px;">从左侧面板进行批量导入</div>
        </div>
      `;
    }

    const recent = [...this.batches].sort((a, b) => new Date(b.imported_at).getTime() - new Date(a.imported_at).getTime()).slice(0, 10);

    return recent.map(batch => {
      const successRate = this.calcSuccessRate(batch);
      const importedByName = this.getUserName(batch.imported_by);
      return html`
      <div class="batch-card" @click=${() => this.handleViewBatch(batch)}>
        <div class="batch-header">
          <span class="batch-no">${batch.batch_no}</span>
          <span class="batch-success ${this.getSuccessRateClass(successRate)}">
            ${successRate.toFixed(0)}%
          </span>
        </div>
        <div class="batch-stats">
          <div class="stat-item stat-new">
            <span class="stat-count">${batch.new_count}</span>
            <span class="stat-label">新建</span>
          </div>
          <div class="stat-item stat-overwrite">
            <span class="stat-count">${batch.overwrite_count}</span>
            <span class="stat-label">覆盖</span>
          </div>
          <div class="stat-item stat-conflict">
            <span class="stat-count">${batch.conflict_count}</span>
            <span class="stat-label">冲突</span>
          </div>
          <div class="stat-item stat-fail">
            <span class="stat-count">${batch.fail_count}</span>
            <span class="stat-label">失败</span>
          </div>
        </div>
        <div class="batch-meta">
          <span>${importedByName ? importedByName : ''} · 共 ${batch.total_count} 条</span>
          <span>${this.formatDateTime(batch.imported_at)}</span>
        </div>
      </div>
    `});
  }

  render() {
    const verified = this.getVerifiedTickets();
    return html`
      <div class="section">
        <div class="section-header">
          <span style="display: flex; align-items: center; gap: 6px;">
            <svg class="icon icon-sm" style="color: #10b981;" viewBox="0 0 24 24"><path d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>
            待复核工单
          </span>
          <span class="section-count">${verified.length}</span>
        </div>
        ${this.renderVerifiedTickets()}
      </div>

      <div class="section">
        <div class="section-header">
          <span style="display: flex; align-items: center; gap: 6px;">
            <svg class="icon icon-sm" style="color: #3b82f6;" viewBox="0 0 24 24"><path d="M5 8h14M5 8a2 2 0 110-4h14a2 2 0 110 4M5 8v10a2 2 0 002 2h10a2 2 0 002-2V8m-9 4h4"></path></svg>
            最近批量结果
          </span>
          <span class="section-count">${this.batches.length}</span>
        </div>
        ${this.renderBatches()}
      </div>
    `;
  }
}
