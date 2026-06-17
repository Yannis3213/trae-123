import { LitElement, html } from 'lit';
import './pages/home-page.js';
import './pages/detail-page.js';

export class AppShell extends LitElement {
  static get properties() {
    return {
      currentUser: { type: Object },
      users: { type: Array },
      currentRoute: { type: Object },
    };
  }

  constructor() {
    super();
    this.currentUser = null;
    this.users = [];
    this.currentRoute = { name: 'home', params: {} };
    this._handleHashChange = this._handleHashChange.bind(this);
  }

  connectedCallback() {
    super.connectedCallback();
    window.addEventListener('hashchange', this._handleHashChange);
    this._parseHash();
    this.loadUsers();
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    window.removeEventListener('hashchange', this._handleHashChange);
  }

  _handleHashChange() {
    this._parseHash();
  }

  _parseHash() {
    const hash = window.location.hash.slice(1) || '/';
    if (hash.startsWith('/detail/')) {
      const id = hash.replace('/detail/', '');
      this.currentRoute = { name: 'detail', params: { id } };
    } else {
      this.currentRoute = { name: 'home', params: {} };
    }
  }

  async loadUsers() {
    try {
      const res = await fetch('/api/course-orders/users');
      const data = await res.json();
      this.users = data;
      if (data.length > 0 && !this.currentUser) {
        const saved = localStorage.getItem('currentUser');
        if (saved) {
          try {
            const parsed = JSON.parse(saved);
            const found = data.find((u) => u.id === parsed.id);
            this.currentUser = found || data[0];
          } catch (e) {
            this.currentUser = data[0];
          }
        } else {
          this.currentUser = data[0];
        }
        localStorage.setItem('currentUser', JSON.stringify(this.currentUser));
      }
    } catch (e) {
      console.error('加载用户失败', e);
    }
  }

  handleUserChange(e) {
    const user = this.users.find((u) => u.id === e.target.value);
    if (user) {
      this.currentUser = user;
      localStorage.setItem('currentUser', JSON.stringify(user));
      this.dispatchEvent(new CustomEvent('user-change', { detail: user }));
      this.requestUpdate();
    }
  }

  get roleLabel() {
    const map = {
      consultant: '会籍顾问',
      supervisor: '私教主管',
      manager: '门店经理',
    };
    return map[this.currentUser?.role] || '';
  }

  render() {
    return html`
      <div class="layout">
        <header class="header">
          <div class="header-content">
            <div class="logo">
              <span class="logo-icon">🏋️</span>
              <span class="logo-text">社区健身房-私教课程单管理系统</span>
            </div>
            <div class="user-selector">
              <span class="current-role">当前角色：<strong>${this.roleLabel}</strong></span>
              <select @change="${this.handleUserChange}" .value="${this.currentUser?.id || ''}">
                ${this.users.map(
                  (u) =>
                    html`<option value="${u.id}">${u.name} - ${this.getRoleLabel(u.role)}</option>`,
                )}
              </select>
            </div>
          </div>
        </header>
        <main class="main">
          <div class="container">
            ${this.currentRoute.name === 'home'
              ? html`<home-page .currentUser="${this.currentUser}"></home-page>`
              : html`<detail-page .orderId="${this.currentRoute.params.id}" .currentUser="${this.currentUser}"></detail-page>`}
          </div>
        </main>
      </div>
    `;
  }

  getRoleLabel(role) {
    const map = {
      consultant: '会籍顾问',
      supervisor: '私教主管',
      manager: '门店经理',
    };
    return map[role] || role;
  }
}

customElements.define('app-shell', AppShell);

const style = document.createElement('style');
style.textContent = `
  .layout {
    min-height: 100vh;
    display: flex;
    flex-direction: column;
  }
  .header {
    background: linear-gradient(135deg, #409eff 0%, #337ecc 100%);
    color: #fff;
    padding: 0 24px;
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.15);
  }
  .header-content {
    max-width: 1200px;
    margin: 0 auto;
    height: 60px;
    display: flex;
    align-items: center;
    justify-content: space-between;
  }
  .logo {
    display: flex;
    align-items: center;
    gap: 10px;
  }
  .logo-icon {
    font-size: 24px;
  }
  .logo-text {
    font-size: 18px;
    font-weight: 600;
  }
  .user-selector {
    display: flex;
    align-items: center;
    gap: 12px;
  }
  .current-role {
    font-size: 14px;
  }
  .current-role strong {
    color: #fff;
  }
  .user-selector select {
    padding: 6px 12px;
    border: 1px solid rgba(255, 255, 255, 0.3);
    border-radius: 4px;
    font-size: 14px;
    background: rgba(255, 255, 255, 0.2);
    color: #fff;
  }
  .user-selector select option {
    color: #303133;
  }
  .main {
    flex: 1;
    padding-top: 20px;
  }
`;
document.head.appendChild(style);
