import { LitElement, html, css } from 'lit';
import './pages/login-page.js';
import './pages/orders-page.js';
import './pages/order-detail-page.js';
import { getUser, clearAuth } from './api.js';

class AppRoot extends LitElement {
  static properties = {
    route: { type: String },
    user: { type: Object },
    listKey: { type: Number },
  };

  constructor() {
    super();
    this.user = getUser();
    this.route = this.parseRoute();
    this.listKey = 0;
    window.addEventListener('hashchange', () => {
      const prev = this.route;
      this.route = this.parseRoute();
      this.user = getUser();
      if (prev.startsWith('#/orders/') && this.route.startsWith('#/orders') && !this.route.startsWith('#/orders/')) {
        this.listKey++;
      }
    });
  }

  parseRoute() {
    const h = window.location.hash || '';
    if (!h) return this.user ? '#/orders' : '#/login';
    return h;
  }

  onLogout() {
    clearAuth();
    this.user = null;
    window.location.hash = '#/login';
  }

  onLoggedIn() {
    this.user = getUser();
    window.location.hash = '#/orders';
  }

  header() {
    if (!this.user) return '';
    return html`
      <header class="app-header">
        <div class="title">📋 证券营业部 · 月底集中处理交易核查单系统</div>
        <div class="user">
          <span class="badge">${this.user.role_label}</span>
          <span>${this.user.full_name}</span>
          <span style="opacity:.8">${this.user.department || ''}</span>
          <button @click=${this.onLogout}>退出</button>
        </div>
      </header>
    `;
  }

  renderBody() {
    const user = this.user;
    if (!user && this.route !== '#/login') {
      window.location.hash = '#/login';
    }
    if (this.route.startsWith('#/orders/')) {
      const id = this.route.split('/')[2];
      return html`<order-detail-page .orderId=${id}></order-detail-page>`;
    }
    if (this.route.startsWith('#/orders') || this.route === '') {
      if (!user) return html`<login-page @logged-in=${this.onLoggedIn}></login-page>`;
      return html`<orders-page .key=${this.listKey}></orders-page>`;
    }
    return html`<login-page @logged-in=${this.onLoggedIn}></login-page>`;
  }

  render() {
    const shellClass = this.user ? 'app-shell' : '';
    return html`
      <div class=${shellClass}>
        ${this.header()}
        ${this.renderBody()}
      </div>
    `;
  }

  createRenderRoot() {
    return this;
  }
}

customElements.define('app-root', AppRoot);
