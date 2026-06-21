import { LitElement, html, css } from 'lit'
import { api, ROLE_LABELS } from './api.js'
import './pages/login-page.js'
import './pages/home-page.js'
import './pages/plan-detail.js'

class AppShell extends LitElement {
  static properties = {
    user: { type: Object },
    page: { type: String },
    selectedPlanId: { type: String },
    refreshKey: { type: Number },
  }

  static styles = css`
    :host { display: block; min-height: 100vh; }
    .header {
      background: linear-gradient(135deg, #1e3a5f 0%, #2c5282 100%);
      color: white;
      padding: 12px 24px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      box-shadow: 0 2px 8px rgba(0,0,0,0.1);
    }
    .header h1 { font-size: 18px; font-weight: 600; }
    .header .user-info { display: flex; align-items: center; gap: 12px; font-size: 14px; }
    .header .role-badge {
      background: rgba(255,255,255,0.2);
      padding: 3px 10px;
      border-radius: 12px;
      font-size: 12px;
    }
    .header button {
      background: rgba(255,255,255,0.15);
      color: white;
      border: 1px solid rgba(255,255,255,0.3);
      padding: 5px 14px;
      border-radius: 4px;
      cursor: pointer;
      font-size: 13px;
    }
    .header button:hover { background: rgba(255,255,255,0.25); }
    .nav-breadcrumb {
      background: white;
      padding: 10px 24px;
      border-bottom: 1px solid #e8e8e8;
      font-size: 14px;
      color: #666;
    }
    .nav-breadcrumb a {
      color: #2c5282;
      cursor: pointer;
      text-decoration: none;
    }
    .nav-breadcrumb a:hover { text-decoration: underline; }
    main { padding: 20px 24px; }
  `

  constructor() {
    super()
    this.page = 'login'
    this.user = null
    this.selectedPlanId = null
    this.refreshKey = 0
    this.checkAuth()
    window.addEventListener('auth:logout', () => this.logout())
  }

  async checkAuth() {
    const token = localStorage.getItem('token')
    const savedUser = localStorage.getItem('user')
    if (token && savedUser) {
      try {
        this.user = JSON.parse(savedUser)
        this.page = 'home'
      } catch (e) {
        this.logout()
      }
    }
  }

  onLogin(e) {
    const { user, token } = e.detail
    this.user = user
    localStorage.setItem('token', token)
    localStorage.setItem('user', JSON.stringify(user))
    this.page = 'home'
  }

  logout() {
    localStorage.removeItem('token')
    localStorage.removeItem('user')
    this.user = null
    this.page = 'login'
  }

  onViewPlan(e) {
    this.selectedPlanId = e.detail.id
    this.page = 'detail'
  }

  onBackHome() {
    this.refreshKey++
    this.page = 'home'
    this.selectedPlanId = null
  }

  onDataChanged() {
    this.refreshKey++
  }

  render() {
    if (this.page === 'login' || !this.user) {
      return html`<login-page @login=${this.onLogin}></login-page>`
    }

    return html`
      <div class="header">
        <h1>广告代理公司 - 月底集中处理媒介计划单系统</h1>
        <div class="user-info">
          <span>${this.user.name}</span>
          <span class="role-badge">${ROLE_LABELS[this.user.role]}</span>
          <button @click=${this.logout}>退出</button>
        </div>
      </div>

      <div class="nav-breadcrumb">
        ${this.page === 'home'
          ? html`<span>首页 / 媒介计划单队列</span>`
          : html`<a @click=${this.onBackHome}>首页</a> / <span>媒介计划单详情</span>`}
      </div>

      <main>
        ${this.page === 'home'
          ? html`<home-page .user=${this.user} .refreshKey=${this.refreshKey} @view-plan=${this.onViewPlan}></home-page>`
          : html`<plan-detail .planId=${this.selectedPlanId} .user=${this.user} @back=${this.onBackHome} @data-changed=${this.onDataChanged}></plan-detail>`}
      </main>
    `
  }
}

customElements.define('app-shell', AppShell)
