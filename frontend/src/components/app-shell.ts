import { LitElement, html, css } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { authStore } from '../context/auth-context';
import { ROLE_LABELS } from '../types';

@customElement('app-shell')
export class AppShell extends LitElement {
  @state() private currentRoute = '';
  @state() private user = authStore.getUser();
  @state() private isLoggedIn = authStore.isLoggedIn();

  connectedCallback() {
    super.connectedCallback();
    this.currentRoute = window.location.hash;
    window.addEventListener('hashchange', () => {
      this.currentRoute = window.location.hash;
    });
    this._unsubscribe = authStore.subscribe((state) => {
      this.user = state.user;
      this.isLoggedIn = state.isLoggedIn;
    });
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    if (this._unsubscribe) {
      this._unsubscribe();
    }
  }

  private _unsubscribe?: () => void;

  private navItems = [
    { path: '#/orders', label: '保养服务单', icon: '📋' },
    { path: '#/import', label: '批量导入', icon: '📥' },
    { path: '#/ledger', label: '线下台账', icon: '📊' },
  ];

  private isActive(path: string): boolean {
    if (path === '#/orders') {
      return this.currentRoute.startsWith('#/orders') || this.currentRoute === '#/';
    }
    return this.currentRoute.startsWith(path);
  }

  private handleRoleSwitch(role: 'service_advisor' | 'technician' | 'aftersales_manager') {
    authStore.switchRole(role);
  }

  private handleLogout() {
    authStore.logout();
  }

  static styles = css`
    :host {
      display: block;
      height: 100vh;
    }

    .app-container {
      display: flex;
      height: 100%;
    }

    .main-content {
      flex: 1;
      margin-left: 240px;
      display: flex;
      flex-direction: column;
      overflow: hidden;
    }

    .content-area {
      flex: 1;
      padding: 24px;
      overflow-y: auto;
      background-color: #f1f5f9;
    }
  `;

  render() {
    if (!this.isLoggedIn) {
      return html`<slot></slot>`;
    }

    const user = this.user;

    return html`
      <div class="app-container">
        <aside class="sidebar">
          <div class="sidebar-logo">
            <span style="margin-right: 8px;">🚗</span>
            4S店保养服务系统
          </div>
          <nav class="sidebar-nav">
            ${this.navItems.map(
              (item) => html`
                <div
                  class="sidebar-nav-item ${this.isActive(item.path) ? 'active' : ''}"
                  @click=${() => (window.location.hash = item.path)}
                >
                  <span>${item.icon}</span>
                  <span>${item.label}</span>
                </div>
              `
            )}
          </nav>
          <div style="padding: 16px; border-top: 1px solid rgba(255,255,255,0.1);">
            <div style="font-size: 12px; color: rgba(255,255,255,0.5); margin-bottom: 8px;">
              当前角色
            </div>
            <div class="role-selector" style="flex-wrap: wrap; gap: 4px;">
              ${(['service_advisor', 'technician', 'aftersales_manager'] as const).map(
                (role) => html`
                  <div
                    class="role-tab ${user?.role === role ? 'active' : ''}"
                    @click=${() => this.handleRoleSwitch(role)}
                    style="font-size: 11px; padding: 4px 8px;"
                  >
                    ${ROLE_LABELS[role]}
                  </div>
                `
              )}
            </div>
          </div>
        </aside>

        <div class="main-content">
          <header class="header">
            <div class="header-left">
              <h1 style="font-size: 18px; font-weight: 600; color: #1e293b;">
                汽车4S店-批量导入后校验保养服务单系统
              </h1>
            </div>
            <div class="header-right">
              <div class="user-info">
                <div class="user-avatar">
                  ${user?.name?.charAt(0) || 'U'}
                </div>
                <div>
                  <div style="font-weight: 500;">${user?.name || '用户'}</div>
                  <div style="font-size: 12px; color: #64748b;">
                    ${user ? ROLE_LABELS[user.role] : ''}
                  </div>
                </div>
              </div>
              <button class="btn btn-secondary btn-sm" @click=${this.handleLogout}>
                退出
              </button>
            </div>
          </header>

          <main class="content-area">
            <slot></slot>
          </main>
        </div>
      </div>
    `;
  }
}
