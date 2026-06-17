import { LitElement, html, css } from 'lit';
import { api, roleMap } from '../utils/api.js';
import './login-page.js';
import './form-list.js';
import './form-detail.js';
import './batch-result.js';

class AppRoot extends LitElement {
  static properties = {
    currentRoute: { type: String },
    routeParams: { type: Object }
  };

  constructor() {
    super();
    this.currentRoute = 'login';
    this.routeParams = {};
    this.handleRoute = this.handleRoute.bind(this);
  }

  connectedCallback() {
    super.connectedCallback();
    window.addEventListener('hashchange', this.handleRoute);
    this.handleRoute();
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    window.removeEventListener('hashchange', this.handleRoute);
  }

  handleRoute() {
    const hash = window.location.hash.slice(2) || 'login';
    const parts = hash.split('/');
    const route = parts[0];
    const params = {};

    if (parts.length > 1) {
      if (route === 'detail') params.id = parts[1];
      if (route === 'batch') params.batchId = parts[1];
    }

    if (route !== 'login' && !api.isAuthenticated()) {
      window.location.hash = '#/login';
      return;
    }

    if (route === 'login' && api.isAuthenticated()) {
      window.location.hash = '#/list';
      return;
    }

    this.currentRoute = route;
    this.routeParams = params;
  }

  navigate(route) {
    window.location.hash = '#/' + route;
  }

  logout() {
    api.clearAuth();
    this.navigate('login');
  }

  renderLayout(content) {
    const user = api.user;
    const isRegistrar = user?.role === 'registrar';
    const isSupervisor = user?.role === 'supervisor';
    const isReviewer = user?.role === 'reviewer';

    return html`
      <div class="app-container">
        <header class="app-header">
          <div class="logo">
            <span class="logo-icon">🏦</span>
            <span class="logo-text">小贷公司-批量导入后校验抵押资料单系统</span>
          </div>
          <div class="header-right">
            <span class="user-info">
              <span class="user-name">${user?.name}</span>
              <span class="user-role">${roleMap[user?.role] || user?.role}</span>
            </span>
            <button class="btn btn-default" @click=${() => this.logout()}>退出</button>
          </div>
        </header>

        <nav class="app-nav">
          <div class="nav-item ${this.currentRoute === 'list' ? 'active' : ''}" @click=${() => this.navigate('list')}>
            📋 抵押资料单列表
          </div>
          <div class="nav-section">业务区</div>
          ${isRegistrar ? html`
            <div class="nav-item ${this.currentRoute === 'mortgage' ? 'active' : ''}" @click=${() => this.navigate('mortgage')}>
              📄 抵押资料
            </div>
          ` : ''}
          ${isSupervisor ? html`
            <div class="nav-item ${this.currentRoute === 'valuation' ? 'active' : ''}" @click=${() => this.navigate('valuation')}>
              💰 估值复核
            </div>
          ` : ''}
          ${isReviewer ? html`
            <div class="nav-item ${this.currentRoute === 'archiving' ? 'active' : ''}" @click=${() => this.navigate('archiving')}>
              📦 归档确认
            </div>
          ` : ''}
          <div class="nav-item ${this.currentRoute === 'exceptions' ? 'active' : ''}" @click=${() => this.navigate('exceptions')}>
            ⚠️ 异常入口
          </div>
        </nav>

        <main class="app-main">
          ${content}
        </main>
      </div>
    `;
  }

  render() {
    switch (this.currentRoute) {
      case 'login':
        return html`<login-page @login-success=${() => this.navigate('list')}></login-page>`;

      case 'list':
      case 'mortgage':
      case 'valuation':
      case 'archiving':
      case 'exceptions':
        return this.renderLayout(html`
          <form-list .viewMode=${this.currentRoute} @view-detail=${(e) => this.navigate('detail/' + e.detail.id)} @view-batch=${(e) => this.navigate('batch/' + e.detail.batchId)}></form-list>
        `);

      case 'detail':
        return this.renderLayout(html`
          <form-detail .formId=${this.routeParams.id} @back=${() => this.navigate('list')} @view-batch=${(e) => this.navigate('batch/' + e.detail.batchId)}></form-detail>
        `);

      case 'batch':
        return this.renderLayout(html`
          <batch-result .batchId=${this.routeParams.batchId} @back=${() => this.navigate('list')} @view-detail=${(e) => this.navigate('detail/' + e.detail.id)}></batch-result>
        `);

      default:
        return this.renderLayout(html`
          <div class="empty-state">
            <h2>页面不存在</h2>
            <button class="btn btn-primary" @click=${() => this.navigate('list')}>返回列表</button>
          </div>
        `);
    }
  }

  static styles = css`
    .app-container {
      display: grid;
      grid-template-columns: 240px 1fr;
      grid-template-rows: 60px 1fr;
      min-height: 100vh;
    }

    .app-header {
      grid-column: 1 / -1;
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 0 24px;
      background: linear-gradient(135deg, #1890ff 0%, #096dd9 100%);
      color: white;
      box-shadow: 0 2px 8px rgba(0, 0, 0, 0.15);
    }

    .logo {
      display: flex;
      align-items: center;
      gap: 10px;
      font-size: 16px;
      font-weight: 600;
    }

    .logo-icon {
      font-size: 24px;
    }

    .header-right {
      display: flex;
      align-items: center;
      gap: 16px;
    }

    .user-info {
      display: flex;
      flex-direction: column;
      align-items: flex-end;
      font-size: 13px;
    }

    .user-name {
      font-weight: 500;
    }

    .user-role {
      opacity: 0.8;
      font-size: 12px;
    }

    .app-nav {
      background: #001529;
      color: rgba(255, 255, 255, 0.65);
      padding: 16px 0;
    }

    .nav-item {
      padding: 12px 24px;
      cursor: pointer;
      transition: all 0.2s;
      display: flex;
      align-items: center;
      gap: 8px;
    }

    .nav-item:hover {
      color: white;
      background: rgba(255, 255, 255, 0.05);
    }

    .nav-item.active {
      color: white;
      background: #1890ff;
    }

    .nav-section {
      padding: 16px 24px 8px;
      font-size: 12px;
      text-transform: uppercase;
      color: rgba(255, 255, 255, 0.45);
      border-top: 1px solid rgba(255, 255, 255, 0.1);
      margin-top: 8px;
    }

    .app-main {
      padding: 24px;
      background: #f5f7fa;
      overflow-y: auto;
    }
  `;
}

customElements.define('app-root', AppRoot);
