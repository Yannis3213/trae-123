import { LitElement, html, css } from 'lit';

const ROLE_NAMES = {
  dispatch_supervisor: '调度主管',
  operations_manager: '运营经理',
  customer_service: '客服专员',
  admin: '管理员'
};

class AppLayout extends LitElement {
  static styles = css`
    .layout { display: flex; min-height: 100vh; }
    .sidebar {
      width: 220px;
      background: #001529;
      color: #fff;
      padding: 20px 0;
      flex-shrink: 0;
    }
    .logo {
      font-size: 16px;
      font-weight: bold;
      padding: 0 20px 20px;
      border-bottom: 1px solid #1f3a57;
      margin-bottom: 10px;
      line-height: 1.4;
    }
    .nav-item {
      padding: 12px 20px;
      cursor: pointer;
      display: flex;
      align-items: center;
      gap: 10px;
      transition: background 0.2s;
    }
    .nav-item:hover { background: #1890ff; }
    .nav-item.active { background: #1890ff; }
    .nav-icon { width: 18px; text-align: center; }
    .main {
      flex: 1;
      display: flex;
      flex-direction: column;
    }
    .header {
      height: 56px;
      background: #fff;
      border-bottom: 1px solid #e8e8e8;
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 0 24px;
    }
    .header-title { font-size: 18px; font-weight: 500; }
    .user-info { display: flex; align-items: center; gap: 12px; }
    .user-role {
      font-size: 12px;
      color: #999;
      padding: 2px 8px;
      background: #f0f0f0;
      border-radius: 4px;
    }
    .logout-btn {
      padding: 6px 12px;
      border: 1px solid #d9d9d9;
      background: #fff;
      border-radius: 4px;
      cursor: pointer;
      font-size: 13px;
    }
    .logout-btn:hover { border-color: #ff4d4f; color: #ff4d4f; }
    .content { padding: 24px; flex: 1; overflow: auto; }
  `;

  static properties = {
    user: { type: Object },
    currentPage: { type: String }
  };

  handleNav(page) {
    window.dispatchEvent(new CustomEvent('navigate', { detail: { page } }));
  }

  handleLogout() {
    window.dispatchEvent(new CustomEvent('logout'));
  }

  render() {
    const pages = [
      { key: 'settlements', label: '运费结算', icon: '📦' },
      { key: 'reconciliations', label: '对账确认', icon: '📋' },
      { key: 'payments', label: '付款申请', icon: '💰' },
      { key: 'import', label: '批量导入', icon: '📥' }
    ];

    const pageTitles = {
      settlements: '运费结算单',
      reconciliations: '对账确认单',
      payments: '付款申请单',
      import: '批量导入'
    };

    return html`
      <div class="layout">
        <div class="sidebar">
          <div class="logo">货运物流公司<br>运费结算单系统</div>
          ${pages.map(p => html`
            <div class="nav-item ${this.currentPage === p.key ? 'active' : ''}" @click=${() => this.handleNav(p.key)}>
              <span class="nav-icon">${p.icon}</span>
              <span>${p.label}</span>
            </div>
          `)}
        </div>
        <div class="main">
          <div class="header">
            <div class="header-title">${pageTitles[this.currentPage] || ''}</div>
            <div class="user-info">
              <span>${this.user?.name || ''}</span>
              <span class="user-role">${ROLE_NAMES[this.user?.role] || ''}</span>
              <button class="logout-btn" @click=${this.handleLogout}>退出</button>
            </div>
          </div>
          <div class="content">
            <slot></slot>
          </div>
        </div>
      </div>
    `;
  }
}

customElements.define('app-layout', AppLayout);
