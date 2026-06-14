import { LitElement, html, css } from 'lit'
import { getUserStore } from './store/userStore.js'
import './views/registration-view.js'
import './views/verification-view.js'
import './views/review-view.js'
import './views/archive-view.js'
import './views/warning-view.js'

class AppMain extends LitElement {
  static properties = {
    currentUser: { type: Object },
    currentView: { type: String },
    roles: { type: Array },
  }

  constructor() {
    super()
    this.currentUser = null
    this.currentView = 'registration'
    this.roles = []
  }

  firstUpdated() {
    const store = getUserStore()
    store.subscribe((state) => {
      this.currentUser = state.currentUser
      this.roles = state.roles
      this.requestUpdate()
    })
    store.init()
  }

  static styles = css`
    :host { display: block; }
  `

  handleRoleChange(e) {
    const role = e.target.value
    const store = getUserStore()
    store.setRole(role)
    this.currentView = this.getDefaultView(role)
  }

  getDefaultView(role) {
    switch (role) {
      case 'registrar': return 'registration'
      case 'auditor': return 'verification'
      case 'reviewer': return 'review'
      default: return 'registration'
    }
  }

  getMenuItems() {
    const role = this.currentUser?.role || 'registrar'
    switch (role) {
      case 'registrar':
        return [
          { key: 'registration', label: '团长结算单登记', icon: '📋' },
          { key: 'warning', label: '到期预警', icon: '⏰' },
        ]
      case 'auditor':
        return [
          { key: 'verification', label: '过程核验', icon: '✅' },
          { key: 'warning', label: '到期预警', icon: '⏰' },
        ]
      case 'reviewer':
        return [
          { key: 'review', label: '复核归档', icon: '📑' },
          { key: 'archive', label: '结算台账', icon: '📊' },
          { key: 'warning', label: '到期预警', icon: '⏰' },
        ]
      default:
        return []
    }
  }

  getRoleName(role) {
    const names = {
      registrar: '团长结算登记员',
      auditor: '团长结算审核主管',
      reviewer: '社区团购平台复核负责人',
    }
    return names[role] || '未知角色'
  }

  render() {
    if (!this.currentUser) {
      return html`<div class="empty-state">加载中...</div>`
    }

    const menuItems = this.getMenuItems()

    return html`
      <div class="app-container">
        <header class="app-header">
          <div class="app-title">
            <span>🏪</span>
            <span>社区团购平台 - 月底集中处理团长结算单系统</span>
          </div>
          <div class="app-user">
            <div class="role-selector">
              <span>当前角色：</span>
              <select @change=${this.handleRoleChange} .value=${this.currentUser.role}>
                <option value="registrar">团长结算登记员</option>
                <option value="auditor">团长结算审核主管</option>
                <option value="reviewer">社区团购平台复核负责人</option>
              </select>
            </div>
            <span>👤 ${this.currentUser.userName}</span>
          </div>
        </header>

        <div class="main-layout">
          <aside class="sidebar">
            <ul class="sidebar-menu">
              ${menuItems.map(item => html`
                <li class="menu-item ${this.currentView === item.key ? 'active' : ''}"
                    @click=${() => this.currentView = item.key}>
                  <span class="menu-icon">${item.icon}</span>
                  <span>${item.label}</span>
                </li>
              `)}
            </ul>
          </aside>

          <main class="content-area">
            ${this.currentView === 'registration' ? html`<registration-view></registration-view>` : ''}
            ${this.currentView === 'verification' ? html`<verification-view></verification-view>` : ''}
            ${this.currentView === 'review' ? html`<review-view></review-view>` : ''}
            ${this.currentView === 'archive' ? html`<archive-view></archive-view>` : ''}
            ${this.currentView === 'warning' ? html`<warning-view></warning-view>` : ''}
          </main>
        </div>
      </div>
    `
  }
}

customElements.define('app-main', AppMain)

const app = document.getElementById('app')
if (app) {
  const main = document.createElement('app-main')
  app.appendChild(main)
}
