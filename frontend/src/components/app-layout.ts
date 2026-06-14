import { LitElement, html, css } from 'lit';
import { customElement, state, property } from 'lit/decorators.js';
import { api } from '../api';
import type { UserInfo, SelectedOrderItem } from '../types';
import './order-list';
import './order-detail';
import './batch-process-modal';
import './create-order-modal';

@customElement('app-layout')
export class AppLayout extends LitElement {
  @property({ type: Object }) user!: UserInfo;
  @state() currentPage = 'list';
  @state() selectedOrderId: number | null = null;
  @state() showBatchModal = false;
  @state() selectedOrders: SelectedOrderItem[] = [];
  @state() showCreateModal = false;
  @state() refreshTrigger = 0;

  static styles = css`
    :host { display: block; height: 100%; }
  `;

  getStatusText(status: string) {
    const map: Record<string, string> = {
      pending_dispatch: '待派发',
      processing: '处理中',
      closed: '已关闭',
      returned: '已退回',
    };
    return map[status] || status;
  }

  getRoleText(role: string) {
    const map: Record<string, string> = {
      planner: '生产计划员',
      foreman: '车间主任',
      manager: '厂务经理',
    };
    return map[role] || role;
  }

  handleLogout() {
    const event = new CustomEvent('logout', {
      bubbles: true,
      composed: true,
    });
    this.dispatchEvent(event);
  }

  handleViewDetail(e: CustomEvent<number>) {
    this.selectedOrderId = e.detail;
    this.currentPage = 'detail';
  }

  handleBackToList() {
    this.selectedOrderId = null;
    this.currentPage = 'list';
    this.refreshTrigger++;
  }

  handleOrderUpdated() {
    this.refreshTrigger++;
  }

  @state() switchingRole = false;

  async switchRole(role: 'planner' | 'foreman' | 'manager') {
    if (this.switchingRole) return;
    this.switchingRole = true;

    try {
      const roleCredentials: Record<string, { username: string; password: string }> = {
        planner: { username: 'planner', password: 'password123' },
        foreman: { username: 'foreman', password: 'password123' },
        manager: { username: 'manager', password: 'password123' },
      };
      const creds = roleCredentials[role];
      const resp = await api.login(creds.username, creds.password);

      localStorage.setItem('auth_token', resp.token);
      localStorage.setItem('user_info', JSON.stringify(resp.user));

      this.user = resp.user;
      this.selectedOrderId = null;
      this.currentPage = 'list';
      this.refreshTrigger++;
      
      this.dispatchEvent(new CustomEvent('user-updated', {
        detail: resp.user,
        bubbles: true,
        composed: true,
      }));
    } catch (err: any) {
      console.error('角色切换失败:', err);
    } finally {
      this.switchingRole = false;
    }
  }

  renderHeader() {
    return html`
      <header class="app-header">
        <div class="app-title">🏭 制造工厂-月底集中处理设备点检单系统</div>
        <div class="user-info">
          <div style="text-align: right;">
            <div class="font-medium">${this.user.name}</div>
            <div class="text-secondary" style="font-size: 12px;">${this.getRoleText(this.user.role)}</div>
          </div>
          <select
            class="form-select"
            style="width: auto; padding: 4px 8px; font-size: 12px;"
            .value=${this.user.role}
            @change=${(e: any) => this.switchRole(e.target.value)}
          >
            <option value="planner">生产计划员</option>
            <option value="foreman">车间主任</option>
            <option value="manager">厂务经理</option>
          </select>
          <button class="btn btn-sm btn-secondary" @click=${this.handleLogout}>
            退出
          </button>
        </div>
      </header>
    `;
  }

  renderSidebar() {
    return html`
      <aside class="sidebar">
        <ul class="sidebar-menu">
          <li>
            <a
              class=${this.currentPage === 'list' ? 'active' : ''}
              @click=${() => (this.currentPage = 'list')}
            >
              📋 设备点检单列表
            </a>
          </li>
        </ul>
      </aside>
    `;
  }

  renderContent() {
    if (this.currentPage === 'detail' && this.selectedOrderId) {
      return html`
        <order-detail
          .orderId=${this.selectedOrderId}
          .user=${this.user}
          @back=${this.handleBackToList}
          @updated=${this.handleOrderUpdated}
        ></order-detail>
      `;
    }

    return html`
      <order-list
        .user=${this.user}
        .refreshTrigger=${this.refreshTrigger}
        @view-detail=${this.handleViewDetail}
        @batch-action=${(e: CustomEvent<SelectedOrderItem[]>) => {
          this.selectedOrders = e.detail;
          this.showBatchModal = true;
        }}
        @create-action=${() => (this.showCreateModal = true)}
      ></order-list>
    `;
  }

  render() {
    return html`
      ${this.renderHeader()}
      <div class="app-container">
        ${this.renderSidebar()}
        <main class="main-content">
          ${this.renderContent()}
        </main>
      </div>

      ${this.showBatchModal
        ? html`
            <batch-process-modal
              .user=${this.user}
              .selectedOrders=${this.selectedOrders}
              @close=${() => (this.showBatchModal = false)}
              @success=${() => {
                this.showBatchModal = false;
                this.refreshTrigger++;
              }}
            ></batch-process-modal>
          `
        : ''}

      ${this.showCreateModal
        ? html`
            <create-order-modal
              .user=${this.user}
              @close=${() => (this.showCreateModal = false)}
              @success=${() => {
                this.showCreateModal = false;
                this.refreshTrigger++;
              }}
            ></create-order-modal>
          `
        : ''}
    `;
  }
}
