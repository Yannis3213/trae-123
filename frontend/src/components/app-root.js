import { LitElement, html, css } from 'lit';
import { api, getUser, setUser, clearUser } from '../api.js';
import './login-view.js';
import './orders-view.js';
import './order-detail.js';
import './import-view.js';
import './audit-view.js';

class AppRoot extends LitElement {
  static properties = {
    user: { type: Object },
    view: { type: String },
    orderId: { type: Number },
  };

  constructor() {
    super();
    this.user = getUser();
    this.view = this.user ? 'orders' : 'login';
    this.orderId = null;
  }

  connectedCallback() {
    super.connectedCallback();
    window.addEventListener('mo-navigate', (e) => this._onNavigate(e));
  }
  disconnectedCallback() {
    super.disconnectedCallback();
    window.removeEventListener('mo-navigate', (e) => this._onNavigate(e));
  }

  _onNavigate(e) {
    this.view = e.detail.view;
    this.orderId = e.detail.orderId || null;
    this.requestUpdate();
  }

  async _handleLogin(user) {
    setUser(user);
    this.user = user;
    this.view = 'orders';
    this.requestUpdate();
  }

  _handleLogout() {
    clearUser();
    this.user = null;
    this.view = 'login';
    this.requestUpdate();
  }

  _roleClass(role) {
    if (role === '登记员') return 'register';
    if (role === '审核主管') return 'auditor';
    if (role === '复核负责人') return 'reviewer';
    return '';
  }

  render() {
    if (!this.user || this.view === 'login') {
      return html`<login-view @login=${(e) => this._handleLogin(e.detail)}></login-view>`;
    }
    return html`
      <div class="app-header">
        <h1>新闻采编中心 · 批量导入后校验素材申请单</h1>
        <div class="user-info">
          <span class="role-badge ${this._roleClass(this.user.role)}">${this.user.role}</span>
          <span>${this.user.full_name}</span>
          <span style="color:#9ca3af">(${this.user.username})</span>
          <button class="ghost" @click=${this._handleLogout}>退出登录</button>
        </div>
      </div>
      <div class="app-body">
        ${this.view === 'orders' ? html`<orders-view .user=${this.user}></orders-view>` : ''}
        ${this.view === 'detail' ? html`<order-detail .user=${this.user} .orderId=${this.orderId}></order-detail>` : ''}
        ${this.view === 'import' ? html`<import-view .user=${this.user}></import-view>` : ''}
        ${this.view === 'audit' ? html`<audit-view .user=${this.user}></audit-view>` : ''}
      </div>
    `;
  }
}
customElements.define('app-root', AppRoot);
