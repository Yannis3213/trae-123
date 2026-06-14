import { LitElement, html, css } from 'lit';
import { login } from '../utils/api.js';
import './order-page.js';
import './order-detail.js';
import './batch-page.js';
import './import-page.js';

const ROLE_LABELS = {
  admin: '系统管理员',
  sampler: '采样员',
  inspection_supervisor: '检测主管',
  project_manager: '项目负责人',
};

const AVAILABLE_USERS = [
  { username: 'admin', name: '系统管理员', role: 'admin' },
  { username: 'sampler1', name: '张采样', role: 'sampler' },
  { username: 'sampler2', name: '李采样', role: 'sampler' },
  { username: 'supervisor1', name: '王主管', role: 'inspection_supervisor' },
  { username: 'supervisor2', name: '赵主管', role: 'inspection_supervisor' },
  { username: 'manager1', name: '陈经理', role: 'project_manager' },
  { username: 'manager2', name: '刘经理', role: 'project_manager' },
];

export class AppRoot extends LitElement {
  static styles = css`
    .app-container {
      min-height: 100vh;
      display: flex;
      flex-direction: column;
    }

    .header {
      background: linear-gradient(135deg, #001529 0%, #003a8c 100%);
      color: #fff;
      padding: 0 24px;
      height: 64px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      box-shadow: 0 2px 8px rgba(0, 0, 0, 0.15);
    }

    .logo {
      font-size: 18px;
      font-weight: 600;
      display: flex;
      align-items: center;
      gap: 10px;
    }

    .logo-icon {
      width: 32px;
      height: 32px;
      background: #1890ff;
      border-radius: 6px;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 18px;
    }

    .header-right {
      display: flex;
      align-items: center;
      gap: 16px;
    }

    .user-info {
      display: flex;
      align-items: center;
      gap: 10px;
    }

    .user-avatar {
      width: 32px;
      height: 32px;
      border-radius: 50%;
      background: #1890ff;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 14px;
      font-weight: 500;
    }

    .role-tag {
      background: rgba(255, 255, 255, 0.2);
      padding: 4px 12px;
      border-radius: 20px;
      font-size: 12px;
    }

    .role-selector {
      display: flex;
      align-items: center;
      gap: 8px;
    }

    .role-selector select {
      padding: 6px 12px;
      border-radius: 4px;
      border: 1px solid rgba(255, 255, 255, 0.3);
      background: rgba(255, 255, 255, 0.1);
      color: #fff;
      font-size: 13px;
      cursor: pointer;
    }

    .role-selector select option {
      color: #333;
      background: #fff;
    }

    .nav-tabs {
      display: flex;
      gap: 4px;
    }

    .nav-tab {
      padding: 8px 16px;
      cursor: pointer;
      border-radius: 4px;
      font-size: 14px;
      transition: background 0.3s;
    }

    .nav-tab:hover {
      background: rgba(255, 255, 255, 0.1);
    }

    .nav-tab.active {
      background: #1890ff;
    }

    .main-content {
      flex: 1;
      padding: 24px;
    }

    .login-prompt {
      max-width: 400px;
      margin: 100px auto;
      padding: 40px;
      background: #fff;
      border-radius: 8px;
      box-shadow: 0 4px 16px rgba(0, 0, 0, 0.1);
      text-align: center;
    }

    .login-prompt h2 {
      margin-bottom: 24px;
      color: #333;
    }

    .login-prompt p {
      color: #666;
      margin-bottom: 20px;
    }

    .user-list {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }

    .user-btn {
      padding: 12px;
      text-align: left;
      background: #f5f5f5;
      border: 1px solid #e0e0e0;
      border-radius: 6px;
      cursor: pointer;
      transition: all 0.3s;
    }

    .user-btn:hover {
      background: #e6f7ff;
      border-color: #91d5ff;
    }

    .user-btn .name {
      font-weight: 500;
      color: #333;
    }

    .user-btn .role {
      font-size: 12px;
      color: #999;
      margin-top: 2px;
    }
  `;

  static properties = {
    currentUser: { type: Object },
    activeTab: { type: String },
  };

  constructor() {
    super();
    this.currentUser = null;
    this.activeTab = 'orders';
    this._loadUser();
  }

  async _loadUser() {
    const saved = localStorage.getItem('currentUser');
    if (saved) {
      this.currentUser = JSON.parse(saved);
    }
  }

  async _handleLogin(username) {
    try {
      const result = await login(username);
      this.currentUser = result.user;
      localStorage.setItem('currentUser', JSON.stringify(result.user));
      this.requestUpdate();
      this.dispatchEvent(new CustomEvent('user-changed', { detail: result.user }));
    } catch (err) {
      alert('登录失败: ' + err.message);
    }
  }

  _handleRoleChange(e) {
    const username = e.target.value;
    if (username) {
      this._handleLogin(username);
    }
  }

  _switchTab(tab) {
    this.activeTab = tab;
    this.requestUpdate();
  }

  _handleOrderCreated() {
    this.requestUpdate();
    const list = this.shadowRoot.querySelector('order-list');
    if (list) {
      list.refresh();
    }
  }

  render() {
    if (!this.currentUser) {
      return this._renderLogin();
    }

    return html`
      <div class="app-container">
        <div class="header">
          <div class="logo">
            <div class="logo-icon">🧪</div>
            <span>环境检测仪器维护单系统</span>
          </div>

          <div class="nav-tabs">
            <div class="nav-tab ${this.activeTab === 'orders' ? 'active' : ''}"
                 @click=${() => this._switchTab('orders')}>
              维护单列表
            </div>
            <div class="nav-tab ${this.activeTab === 'batch' ? 'active' : ''}"
                 @click=${() => this._switchTab('batch')}>
              批量处理
            </div>
            <div class="nav-tab ${this.activeTab === 'imports' ? 'active' : ''}"
                 @click=${() => this._switchTab('imports')}>
              导入记录
            </div>
          </div>

          <div class="header-right">
            <div class="role-selector">
              <span style="font-size: 13px;">切换角色:</span>
              <select @change=${this._handleRoleChange} .value=${this.currentUser.username}>
                ${AVAILABLE_USERS.map(user => html`
                  <option value=${user.username}>
                    ${user.name} (${ROLE_LABELS[user.role]})
                  </option>
                `)}
              </select>
            </div>
            <div class="user-info">
              <div class="user-avatar">${this.currentUser.name?.charAt(0) || 'U'}</div>
              <div>
                <div style="font-size: 14px;">${this.currentUser.name}</div>
                <div class="role-tag">${ROLE_LABELS[this.currentUser.role] || this.currentUser.role}</div>
              </div>
            </div>
          </div>
        </div>

        <div class="main-content">
          ${this.activeTab === 'orders' ? html`
            <order-page .currentUser=${this.currentUser}
                        @order-updated=${() => this.requestUpdate()}></order-page>
          ` : ''}
          ${this.activeTab === 'batch' ? html`
            <batch-page .currentUser=${this.currentUser}
                        @batch-completed=${() => this.requestUpdate()}></batch-page>
          ` : ''}
          ${this.activeTab === 'imports' ? html`
            <import-page></import-page>
          ` : ''}
        </div>
      </div>
    `;
  }

  _renderLogin() {
    return html`
      <div class="app-container">
        <div class="login-prompt">
          <h2>🧪 仪器维护单系统</h2>
          <p>请选择用户角色登录系统</p>
          <div class="user-list">
            ${AVAILABLE_USERS.map(user => html`
              <button class="user-btn" @click=${() => this._handleLogin(user.username)}>
                <div class="name">${user.name}</div>
                <div class="role">${ROLE_LABELS[user.role]}</div>
              </button>
            `)}
          </div>
        </div>
      </div>
    `;
  }
}

customElements.define('app-root', AppRoot);
