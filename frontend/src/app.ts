import { LitElement, html, css } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { api, formatDate } from './utils/api';
import type { User } from './utils/types';
import { ROLE_LABELS } from './utils/types';

import './pages/order-list';
import './pages/order-detail';
import './pages/login-page';

@customElement('app-root')
export class AppRoot extends LitElement {
  @state() currentUser: User | null = null;
  @state() currentPage: string = 'login';
  @state() selectedOrderId: string | null = null;

  static styles = css`
    :host {
      display: block;
      min-height: 100vh;
    }
  `;

  async firstUpdated() {
    const savedUser = localStorage.getItem('currentUser');
    const savedToken = localStorage.getItem('auth_token');
    if (savedUser && savedToken) {
      try {
        this.currentUser = JSON.parse(savedUser);
        this.currentPage = 'list';
      } catch (e) {
        localStorage.removeItem('currentUser');
        localStorage.removeItem('auth_token');
      }
    }
  }

  handleLogin(user: User, token: string) {
    this.currentUser = user;
    localStorage.setItem('currentUser', JSON.stringify(user));
    localStorage.setItem('auth_token', token);
    this.currentPage = 'list';
  }

  handleLogout() {
    this.currentUser = null;
    localStorage.removeItem('currentUser');
    localStorage.removeItem('auth_token');
    this.currentPage = 'login';
  }

  handleViewDetail(orderId: string) {
    this.selectedOrderId = orderId;
    this.currentPage = 'detail';
  }

  handleBackToList() {
    this.selectedOrderId = null;
    this.currentPage = 'list';
  }

  switchUser = () => {
    this.handleLogout();
  };

  renderNavbar() {
    if (!this.currentUser) return html``;

    const initial = this.currentUser.display_name.charAt(0);

    return html`
      <nav class="navbar">
        <div class="navbar-brand">
          ✈️ 航空地服 - 批量导入后校验特殊服务单系统
        </div>
        <div class="navbar-user">
          <div style="text-align: right;">
            <div style="font-weight: 500;">${this.currentUser.display_name}</div>
            <div style="font-size: 12px; color: #6b7280;">
              ${ROLE_LABELS[this.currentUser.role]}
            </div>
          </div>
          <div class="user-avatar">${initial}</div>
          <button class="btn btn-secondary btn-sm" @click=${this.switchUser}>
            切换身份
          </button>
        </div>
      </nav>
    `;
  }

  render() {
    if (this.currentPage === 'login') {
      return html`<login-page @login=${(e: CustomEvent) => this.handleLogin(e.detail.user, e.detail.token)}></login-page>`;
    }

    return html`
      ${this.renderNavbar()}
      <div class="container">
        ${this.currentPage === 'list'
          ? html`<order-list-page
              .currentUser=${this.currentUser}
              @view-detail=${(e: CustomEvent) => this.handleViewDetail(e.detail.orderId)}
            ></order-list-page>`
          : html`<order-detail-page
              .orderId=${this.selectedOrderId}
              .currentUser=${this.currentUser}
              @back-list=${this.handleBackToList}
            ></order-detail-page>`
        }
      </div>
    `;
  }
}
