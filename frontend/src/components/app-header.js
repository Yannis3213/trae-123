import { LitElement, html, css } from 'lit'

class AppHeader extends LitElement {
  static properties = {
    user: { type: Object },
    currentPage: { type: String }
  }

  static styles = css`
    .header {
      background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
      color: white;
      padding: 0 24px;
      box-shadow: 0 2px 8px rgba(0,0,0,0.15);
    }
    .header-inner {
      max-width: 1600px;
      margin: 0 auto;
      display: flex;
      align-items: center;
      justify-content: space-between;
      height: 64px;
    }
    .logo {
      font-size: 20px;
      font-weight: 600;
      display: flex;
      align-items: center;
      gap: 10px;
    }
    .nav {
      display: flex;
      gap: 4px;
    }
    .nav-item {
      padding: 8px 16px;
      border-radius: 6px;
      cursor: pointer;
      font-size: 14px;
      transition: all 0.2s;
      opacity: 0.85;
    }
    .nav-item:hover {
      background: rgba(255,255,255,0.15);
      opacity: 1;
    }
    .nav-item.active {
      background: rgba(255,255,255,0.25);
      opacity: 1;
      font-weight: 500;
    }
    .user-section {
      display: flex;
      align-items: center;
      gap: 16px;
    }
    .user-info {
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .role-badge {
      background: rgba(255,255,255,0.25);
      padding: 4px 10px;
      border-radius: 12px;
      font-size: 12px;
    }
    .logout-btn {
      background: rgba(255,255,255,0.2);
      border: none;
      color: white;
      padding: 6px 14px;
      border-radius: 6px;
      cursor: pointer;
      font-size: 13px;
      transition: background 0.2s;
    }
    .logout-btn:hover {
      background: rgba(255,255,255,0.35);
    }
    .module-nav {
      background: rgba(255,255,255,0.1);
      padding: 12px 24px;
    }
    .module-nav-inner {
      max-width: 1600px;
      margin: 0 auto;
      display: flex;
      gap: 8px;
    }
    .module-item {
      padding: 8px 20px;
      border-radius: 6px;
      cursor: pointer;
      font-size: 14px;
      background: rgba(255,255,255,0.1);
      transition: all 0.2s;
      color: white;
      border: none;
    }
    .module-item:hover {
      background: rgba(255,255,255,0.25);
    }
    .module-item.active {
      background: white;
      color: #667eea;
      font-weight: 500;
    }
    .module-item.disabled {
      opacity: 0.5;
      cursor: not-allowed;
    }
  `

  navigate(page) {
    window.dispatchEvent(new CustomEvent('navigate', { detail: { page } }))
  }

  handleLogout() {
    this.dispatchEvent(new CustomEvent('logout'))
  }

  canAccessModule(module) {
    if (!this.user) return false
    const role = this.user.role
    if (role === 'admin') return true
    
    const permissions = {
      'transfer-docs': ['车源顾问'],
      'correction': ['评估师'],
      'completion': ['门店经理'],
      'batch-import': ['车源顾问']
    }
    return permissions[module]?.includes(role) || false
  }

  render() {
    const isModulePage = ['transfer-docs', 'correction', 'completion'].includes(this.currentPage)
    
    return html`
      <div class="header">
        <div class="header-inner">
          <div class="logo">
            <span>🚗</span>
            <span>二手车过户申请校验系统</span>
          </div>
          
          <nav class="nav">
            <div 
              class="nav-item ${this.currentPage === 'dashboard' ? 'active' : ''}"
              @click="${() => this.navigate('dashboard')}">
              工作台
            </div>
            <div 
              class="nav-item ${this.currentPage === 'applications' ? 'active' : ''}"
              @click="${() => this.navigate('applications')}">
              过户申请
            </div>
            ${this.canAccessModule('batch-import') ? html`
              <div 
                class="nav-item ${this.currentPage === 'batch-import' ? 'active' : ''}"
                @click="${() => this.navigate('batch-import')}">
                批量导入
              </div>
            ` : ''}
          </nav>

          <div class="user-section">
            <div class="user-info">
              <span>${this.user?.full_name || this.user?.username}</span>
              <span class="role-badge">${this.user?.role}</span>
            </div>
            <button class="logout-btn" @click="${this.handleLogout}">退出</button>
          </div>
        </div>

        ${isModulePage ? html`
          <div class="module-nav">
            <div class="module-nav-inner">
              <button 
                class="module-item ${this.currentPage === 'transfer-docs' ? 'active' : ''} ${!this.canAccessModule('transfer-docs') ? 'disabled' : ''}"
                @click="${() => this.canAccessModule('transfer-docs') && this.navigate('transfer-docs')}"
                ?disabled="${!this.canAccessModule('transfer-docs')}">
                📄 过户资料
              </button>
              <button 
                class="module-item ${this.currentPage === 'correction' ? 'active' : ''} ${!this.canAccessModule('correction') ? 'disabled' : ''}"
                @click="${() => this.canAccessModule('correction') && this.navigate('correction')}"
                ?disabled="${!this.canAccessModule('correction')}">
                ✏️ 材料补正
              </button>
              <button 
                class="module-item ${this.currentPage === 'completion' ? 'active' : ''} ${!this.canAccessModule('completion') ? 'disabled' : ''}"
                @click="${() => this.canAccessModule('completion') && this.navigate('completion')}"
                ?disabled="${!this.canAccessModule('completion')}">
                ✅ 办结回写
              </button>
            </div>
          </div>
        ` : ''}
      </div>
    `
  }
}

customElements.define('app-header', AppHeader)
