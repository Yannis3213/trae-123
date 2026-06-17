import { LitElement, html, css, nothing } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import type { ServiceTicket, Status, Priority, User } from '../types';

@customElement('ticket-list')
export class TicketList extends LitElement {
  @property({ type: Array })
  tickets: ServiceTicket[] = [];

  @property()
  currentTicketId?: string;

  @property({ type: Object })
  filters: { status?: Status } = {};

  @property({ type: Array })
  allUsers: User[] = [];

  static styles = css`
    :host {
      display: block;
      height: 100%;
      overflow: hidden;
    }

    .list-container {
      height: 100%;
      overflow-y: auto;
    }

    .group-header {
      padding: 10px 20px;
      background: #f8fafc;
      border-bottom: 1px solid #f1f5f9;
      font-size: 12px;
      font-weight: 600;
      color: #64748b;
      display: flex;
      align-items: center;
      justify-content: space-between;
      position: sticky;
      top: 0;
      z-index: 1;
    }

    .ticket-item {
      padding: 14px 20px;
      border-bottom: 1px solid #f1f5f9;
      cursor: pointer;
      transition: background 0.15s ease;
    }

    .ticket-item:hover {
      background: #f8fafc;
    }

    .ticket-item.active {
      background: #ccfbf1;
      border-left: 3px solid #0d9488;
      padding-left: 17px;
    }

    .ticket-item-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 6px;
    }

    .ticket-no {
      font-size: 13px;
      font-weight: 600;
      color: #1e293b;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    }

    .ticket-priority {
      display: inline-flex;
      align-items: center;
      gap: 4px;
    }

    .ticket-customer {
      font-size: 14px;
      font-weight: 500;
      color: #1e293b;
      margin-bottom: 6px;
    }

    .ticket-meta {
      display: flex;
      align-items: center;
      justify-content: space-between;
      font-size: 12px;
      color: #64748b;
    }

    .ticket-type {
      display: inline-flex;
      align-items: center;
      gap: 4px;
    }

    .ticket-due {
      display: inline-flex;
      align-items: center;
      gap: 4px;
    }

    .ticket-due.overdue {
      color: #ef4444;
      font-weight: 500;
    }

    .ticket-due.warning {
      color: #f59e0b;
    }

    .priority-dot {
      width: 6px;
      height: 6px;
      border-radius: 50%;
      display: inline-block;
    }

    .empty {
      padding: 48px 24px;
      text-align: center;
      color: #94a3b8;
    }

    .empty-icon {
      width: 48px;
      height: 48px;
      color: #cbd5e1;
      margin: 0 auto 12px;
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

    .search-box {
      padding: 12px 20px;
      border-bottom: 1px solid #f1f5f9;
    }

    .search-input {
      width: 100%;
      padding: 8px 12px 8px 36px;
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      background: white;
      font-size: 13px;
      color: #1e293b;
      background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='%2394a3b8' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Ccircle cx='11' cy='11' r='8'%3E%3C/circle%3E%3Cpath d='m21 21-4.3-4.3'%3E%3C/path%3E%3C/svg%3E");
      background-repeat: no-repeat;
      background-position: 12px center;
    }

    .search-input:focus {
      outline: none;
      border-color: #0d9488;
      box-shadow: 0 0 0 3px #ccfbf1;
    }

    .consultant-name {
      font-size: 11px;
      color: #0d9488;
      margin-top: 4px;
    }
  `;

  @property({ type: String })
  searchQuery = '';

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

  getPriorityColor(priority: Priority): string {
    const colors: Record<Priority, string> = {
      low: '#94a3b8',
      medium: '#0d9488',
      high: '#f59e0b',
      urgent: '#ef4444',
    };
    return colors[priority] || '#94a3b8';
  }

  getFilteredTickets(): ServiceTicket[] {
    let filtered = [...this.tickets];
    if (this.searchQuery) {
      const q = this.searchQuery.toLowerCase();
      filtered = filtered.filter(
        t =>
          t.ticket_no.toLowerCase().includes(q) ||
          t.customer_name.toLowerCase().includes(q) ||
          t.service_type.toLowerCase().includes(q)
      );
    }
    return filtered;
  }

  getGroupedTickets(): Map<Status, ServiceTicket[]> {
    const groups = new Map<Status, ServiceTicket[]>();
    const filtered = this.getFilteredTickets();
    const order: Status[] = ['registered', 'returned', 'processing', 'verified', 'archived', 'conflict'];

    order.forEach(status => {
      const items = filtered.filter(t => t.status === status);
      if (items.length > 0) {
        groups.set(status, items);
      }
    });

    return groups;
  }

  formatDate(dateStr?: string | null): string {
    if (!dateStr) return '';
    try {
      const date = new Date(dateStr);
      const now = new Date();
      const diff = date.getTime() - now.getTime();
      const days = Math.ceil(diff / (1000 * 60 * 60 * 24));

      if (days < 0) return `已逾期 ${Math.abs(days)} 天`;
      if (days === 0) return '今天截止';
      if (days === 1) return '明天截止';
      if (days <= 7) return `${days} 天后截止`;

      return date.toLocaleDateString('zh-CN', { month: 'short', day: 'numeric' });
    } catch {
      return '';
    }
  }

  getDueClass(dateStr?: string | null): string {
    if (!dateStr) return '';
    const date = new Date(dateStr);
    const now = new Date();
    const diff = date.getTime() - now.getTime();
    const hours = diff / (1000 * 60 * 60);

    if (hours < 0) return 'overdue';
    if (hours < 48) return 'warning';
    return '';
  }

  handleSelect(id: string) {
    this.dispatchEvent(new CustomEvent('select-ticket', { detail: id }));
  }

  handleSearch(e: Event) {
    this.searchQuery = (e.target as HTMLInputElement).value;
    this.requestUpdate();
  }

  renderTicketItem(ticket: ServiceTicket) {
    const isActive = this.currentTicketId === ticket.id;
    const consultant = this.allUsers.find(u => u.id === ticket.assigned_to);
    return html`
      <div
        class="ticket-item ${isActive ? 'active' : ''}"
        @click=${() => this.handleSelect(ticket.id)}
      >
        <div class="ticket-item-header">
          <span class="ticket-no">#${ticket.ticket_no}</span>
          <span class="ticket-priority">
            <span class="priority-dot" style="background: ${this.getPriorityColor(ticket.priority)}"></span>
            <span class="badge badge-${ticket.priority === 'urgent' ? 'danger' : ticket.priority === 'high' ? 'warning' : ticket.priority === 'medium' ? 'primary' : 'secondary'}" style="padding: 1px 6px;">
              ${this.getPriorityLabel(ticket.priority)}
            </span>
          </span>
        </div>
        <div class="ticket-customer">${ticket.customer_name}</div>
        <div class="ticket-meta">
          <span class="ticket-type">
            <svg class="icon icon-sm" style="color: #94a3b8;" viewBox="0 0 24 24"><path d="M7 7h.01M7 3h5c.512 0 1.024.195 1.414.586l7 7a2 2 0 010 2.828l-7 7a2 2 0 01-2.828 0l-7-7A1.994 1.994 0 013 12V7a4 4 0 014-4z"></path></svg>
            ${ticket.service_type}
          </span>
          <span class="ticket-due ${this.getDueClass(ticket.due_at)}">
            <svg class="icon icon-sm" viewBox="0 0 24 24"><path d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>
            ${this.formatDate(ticket.due_at) || '无截止'}
          </span>
        </div>
        ${consultant
          ? html`<div class="consultant-name">
              <svg class="icon icon-sm" style="vertical-align: middle; margin-right: 2px;" viewBox="0 0 24 24"><path d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"></path></svg>
              ${consultant.display_name}
            </div>`
          : nothing}
      </div>
    `;
  }

  render() {
    const groups = this.getGroupedTickets();
    const filtered = this.getFilteredTickets();

    if (filtered.length === 0) {
      return html`
        <div class="search-box">
          <input
            class="search-input"
            type="text"
            placeholder="搜索工单号、客户、类型..."
            .value=${this.searchQuery}
            @input=${this.handleSearch}
          />
        </div>
        <div class="list-container">
          <div class="empty">
            <svg class="empty-icon icon" viewBox="0 0 24 24"><path d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2"></path></svg>
            <div style="font-weight: 500; margin-bottom: 4px;">暂无工单</div>
            <div style="font-size: 12px;">点击左上角按钮创建新工单</div>
          </div>
        </div>
      `;
    }

    return html`
      <div class="search-box">
        <input
          class="search-input"
          type="text"
          placeholder="搜索工单号、客户、类型..."
          .value=${this.searchQuery}
          @input=${this.handleSearch}
        />
      </div>
      <div class="list-container">
        ${Array.from(groups.entries()).map(([status, items]) => html`
          <div class="group-header">
            <span class="badge badge-${status}">
              ${this.getStatusLabel(status)}
            </span>
            <span>${items.length} 条</span>
          </div>
          ${items.map(ticket => this.renderTicketItem(ticket))}
        `)}
      </div>
    `;
  }
}
