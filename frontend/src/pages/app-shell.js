import { LitElement, html, css } from 'lit';
import { getCurrentUser, clearAuth } from '../utils/api.js';

class AppShell extends LitElement {
  static properties = {
    user: { type: Object },
    currentPage: { type: String },
    sidebarOpen: { type: Boolean }
  };

  constructor() {
    super();
    this.user = getCurrentUser();
    this.currentPage = 'dashboard';
    this.sidebarOpen = true;
  }

  static styles = css`
    .app-container {
      display: flex;
      height: 100vh;
      overflow: hidden;
    }
    .sidebar {
      width: 220px;
      background: #001529;
      color: #fff;
      display: flex;
      flex-direction: column;
      transition: width .3s;
      flex-shrink: 0;
    }
    .sidebar.collapsed {
      width: 64px;
    }
    .logo {
      padding: 18px 16px;
      font-size: 15px;
      font-weight: 600;
      border-bottom: 1px solid #1f3a5c;
      white-space: nowrap;
      overflow: hidden;
    }
    .sidebar.collapsed .logo {
      padding: 18px 10px;
      text-align: center;
      font-size: 12px;
    }
    .menu {
      flex: 1;
      padding: 12px 0;
    }
    .menu-item {
      padding: 10px 16px;
      cursor: pointer;
      display: flex;
      align-items: center;
      gap: 10px;
      color: #a6b4c4;
      font-size: 14px;
      white-space: nowrap;
      overflow: hidden;
      transition: background .2s;
    }
    .menu-item:hover {
      background: #1890ff15;
      color: #fff;
    }
    .menu-item.active {
      background: #1890ff;
      color: #fff;
    }
    .menu-icon {
      font-size: 16px;
      width: 20px;
      text-align: center;
      flex-shrink: 0;
    }
    .main-area {
      flex: 1;
      display: flex;
      flex-direction: column;
      overflow: hidden;
    }
    .header {
      height: 56px;
      background: #fff;
      border-bottom: 1px solid #e8e8e8;
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 0 20px;
      flex-shrink: 0;
    }
    .header-left {
      display: flex;
      align-items: center;
      gap: 12px;
    }
    .toggle-btn {
      cursor: pointer;
      font-size: 18px;
      color: #666;
      padding: 6px;
    }
    .toggle-btn:hover {
      color: #1890ff;
    }
    .page-title {
      font-size: 16px;
      font-weight: 500;
      color: #333;
    }
    .header-right {
      display: flex;
      align-items: center;
      gap: 12px;
    }
    .user-info {
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: 13px;
      color: #555;
    }
    .user-avatar {
      width: 32px;
      height: 32px;
      border-radius: 50%;
      background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
      color: #fff;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 13px;
      font-weight: 500;
    }
    .user-role {
      font-size: 12px;
      color: #1890ff;
      background: #e6f7ff;
      padding: 2px 8px;
      border-radius: 10px;
    }
    .logout-btn {
      font-size: 13px;
      color: #999;
      cursor: pointer;
      padding: 4px 10px;
      border-radius: 4px;
    }
    .logout-btn:hover {
      color: #f5222d;
      background: #fff1f0;
    }
    .content {
      flex: 1;
      overflow: auto;
      padding: 20px;
      background: #f5f7fa;
    }
  `;

  connectedCallback() {
    super.connectedCallback();
    window.addEventListener('hashchange', this.onHashChange.bind(this));
    this.onHashChange();
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    window.removeEventListener('hashchange', this.onHashChange.bind(this));
  }

  onHashChange() {
    const hash = location.hash || '#/dashboard';
    if (hash.startsWith('#/login')) return;
    if (hash.startsWith('#/dashboard')) this.currentPage = 'dashboard';
    else if (hash.startsWith('#/list')) this.currentPage = 'list';
    else if (hash.startsWith('#/detail')) this.currentPage = 'list';
    else if (hash.startsWith('#/batch')) this.currentPage = 'batch';
    else this.currentPage = 'dashboard';
  }

  handleLogout() {
    clearAuth();
    location.hash = '#/login';
  }

  toggleSidebar() {
    this.sidebarOpen = !this.sidebarOpen;
  }

  menuTitle() {
    const map = {
      dashboard: '核心工作台',
      list: '报关单证单管理',
      batch: '月底集中处理'
    };
    return map[this.currentPage] || '';
  }

  render() {
    if (!this.user) {
      location.hash = '#/login';
      return html``;
    }

    return html`
      <div class="app-container">
        <aside class="sidebar ${this.sidebarOpen ? '' : 'collapsed'}">
          <div class="logo">${this.sidebarOpen ? '报关单证系统' : '报关'}</div>
          <nav class="menu">
            <div class="menu-item ${this.currentPage === 'dashboard' ? 'active' : ''}"
                 @click=${() => location.hash = '#/dashboard'}>
              <span class="menu-icon">📊</span>
              ${this.sidebarOpen ? html`<span>核心工作台</span>` : ''}
            </div>
            <div class="menu-item ${this.currentPage === 'list' ? 'active' : ''}"
                 @click=${() => location.hash = '#/list'}>
              <span class="menu-icon">📋</span>
              ${this.sidebarOpen ? html`<span>报关单证单</span>` : ''}
            </div>
            <div class="menu-item ${this.currentPage === 'batch' ? 'active' : ''}"
                 @click=${() => location.hash = '#/batch'}>
              <span class="menu-icon">⚡</span>
              ${this.sidebarOpen ? html`<span>月底集中处理</span>` : ''}
            </div>
          </nav>
        </aside>
        <div class="main-area">
          <header class="header">
            <div class="header-left">
              <span class="toggle-btn" @click=${this.toggleSidebar}>${this.sidebarOpen ? '◀' : '▶'}</span>
              <span class="page-title">${this.menuTitle()}</span>
            </div>
            <div class="header-right">
              <span class="user-role">${this.user.role}</span>
              <div class="user-info">
                <div class="user-avatar">${this.user.real_name?.charAt(0) || 'U'}</div>
                <span>${this.user.real_name}</span>
              </div>
              <span class="logout-btn" @click=${this.handleLogout}>退出</span>
            </div>
          </header>
          <main class="content">
            <slot></slot>
          </main>
        </div>
      </div>
    `;
  }
}

customElements.define('app-shell', AppShell);
