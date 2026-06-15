import { LitElement, html, css } from 'lit'
import { Router } from '@lit-labs/router'
import './components/app-header.js'
import './components/login-page.js'
import './components/dashboard-page.js'
import './components/application-list.js'
import './components/application-detail.js'
import './components/batch-import.js'
import './components/transfer-docs-module.js'
import './components/correction-module.js'
import './components/completion-module.js'
import { api } from './api.js'

class App extends LitElement {
  static properties = {
    authenticated: { type: Boolean },
    user: { type: Object },
    currentPage: { type: String }
  }

  static styles = css`
    .app-container {
      min-height: 100vh;
    }
    .main-content {
      padding: 20px;
      max-width: 1600px;
      margin: 0 auto;
    }
    .login-wrapper {
      display: flex;
      align-items: center;
      justify-content: center;
      min-height: 100vh;
      background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
    }
  `

  constructor() {
    super()
    this.authenticated = false
    this.user = null
    this.currentPage = 'dashboard'
    this.checkAuth()
    
    window.addEventListener('auth-changed', (e) => {
      this.authenticated = e.detail.authenticated
      this.user = e.detail.user || null
    })

    window.addEventListener('navigate', (e) => {
      this.currentPage = e.detail.page
      if (e.detail.params) {
        this.pageParams = e.detail.params
      }
    })
  }

  async checkAuth() {
    const token = localStorage.getItem('token')
    if (token) {
      try {
        this.user = await api.getMe()
        this.authenticated = true
        window.dispatchEvent(new CustomEvent('auth-changed', { 
          detail: { authenticated: true, user: this.user } 
        }))
      } catch (e) {
        localStorage.removeItem('token')
        this.authenticated = false
      }
    }
  }

  handleLogout() {
    localStorage.removeItem('token')
    localStorage.removeItem('user')
    this.authenticated = false
    this.user = null
    window.dispatchEvent(new CustomEvent('auth-changed', { 
      detail: { authenticated: false } 
    }))
  }

  renderPage() {
    switch(this.currentPage) {
      case 'dashboard':
        return html`<dashboard-page .user="${this.user}"></dashboard-page>`
      case 'applications':
        return html`<application-list 
          .user="${this.user}" 
          .pageParams="${this.pageParams}">
        </application-list>`
      case 'detail':
        return html`<application-detail 
          .applicationId="${this.pageParams?.id}" 
          .user="${this.user}">
        </application-detail>`
      case 'batch-import':
        return html`<batch-import .user="${this.user}"></batch-import>`
      case 'transfer-docs':
        return html`<transfer-docs-module .user="${this.user}"></transfer-docs-module>`
      case 'correction':
        return html`<correction-module .user="${this.user}"></correction-module>`
      case 'completion':
        return html`<completion-module .user="${this.user}"></completion-module>`
      default:
        return html`<dashboard-page .user="${this.user}"></dashboard-page>`
    }
  }

  render() {
    if (!this.authenticated) {
      return html`
        <div class="login-wrapper">
          <login-page @login-success="${(e) => {
            this.authenticated = true
            this.user = e.detail.user
          }}"></login-page>
        </div>
      `
    }

    return html`
      <div class="app-container">
        <app-header 
          .user="${this.user}" 
          .currentPage="${this.currentPage}"
          @logout="${this.handleLogout}">
        </app-header>
        <div class="main-content">
          ${this.renderPage()}
        </div>
      </div>
    `
  }
}

customElements.define('app-root', App)

const appRoot = document.getElementById('app')
if (appRoot) {
  appRoot.innerHTML = ''
  const root = document.createElement('app-root')
  appRoot.appendChild(root)
}
