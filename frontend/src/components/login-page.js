import { LitElement, html, css } from 'lit'
import { api } from '../api.js'

class LoginPage extends LitElement {
  static properties = {
    loading: { type: Boolean },
    error: { type: String }
  }

  static styles = css`
    .login-card {
      background: white;
      padding: 40px;
      border-radius: 12px;
      box-shadow: 0 10px 40px rgba(0,0,0,0.2);
      width: 400px;
    }
    .login-title {
      font-size: 24px;
      font-weight: 600;
      color: #333;
      margin-bottom: 8px;
      text-align: center;
    }
    .login-subtitle {
      color: #666;
      font-size: 14px;
      text-align: center;
      margin-bottom: 32px;
    }
    .form-group {
      margin-bottom: 20px;
    }
    .form-label {
      display: block;
      margin-bottom: 8px;
      font-size: 14px;
      color: #555;
      font-weight: 500;
    }
    .form-input {
      width: 100%;
      padding: 12px 16px;
      border: 1px solid #ddd;
      border-radius: 8px;
      font-size: 14px;
      transition: border-color 0.2s;
      box-sizing: border-box;
    }
    .form-input:focus {
      outline: none;
      border-color: #667eea;
    }
    .login-btn {
      width: 100%;
      padding: 12px;
      background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
      color: white;
      border: none;
      border-radius: 8px;
      font-size: 16px;
      font-weight: 500;
      cursor: pointer;
      transition: transform 0.2s, opacity 0.2s;
    }
    .login-btn:hover:not(:disabled) {
      transform: translateY(-1px);
    }
    .login-btn:disabled {
      opacity: 0.7;
      cursor: not-allowed;
    }
    .error-message {
      background: #fff2f0;
      border: 1px solid #ffccc7;
      color: #cf1322;
      padding: 12px;
      border-radius: 6px;
      margin-bottom: 16px;
      font-size: 13px;
    }
    .demo-accounts {
      margin-top: 24px;
      padding-top: 20px;
      border-top: 1px solid #eee;
    }
    .demo-title {
      font-size: 13px;
      color: #888;
      margin-bottom: 12px;
    }
    .account-list {
      display: grid;
      gap: 8px;
    }
    .account-item {
      display: flex;
      justify-content: space-between;
      padding: 8px 12px;
      background: #f5f5f5;
      border-radius: 6px;
      font-size: 12px;
      cursor: pointer;
      transition: background 0.2s;
    }
    .account-item:hover {
      background: #e8e8e8;
    }
    .account-role {
      color: #667eea;
      font-weight: 500;
    }
  `

  constructor() {
    super()
    this.loading = false
    this.error = ''
    this.username = ''
    this.password = ''
  }

  handleInput(e, field) {
    this[field] = e.target.value
    this.error = ''
  }

  async handleLogin(e) {
    e.preventDefault()
    if (!this.username || !this.password) {
      this.error = '请输入用户名和密码'
      return
    }

    this.loading = true
    this.error = ''

    try {
      const result = await api.login(this.username, this.password)
      localStorage.setItem('token', result.access_token)
      
      const user = await api.getMe()
      localStorage.setItem('user', JSON.stringify(user))
      
      this.dispatchEvent(new CustomEvent('login-success', { 
        detail: { user, token: result.access_token } 
      }))
    } catch (err) {
      this.error = err.message
    } finally {
      this.loading = false
    }
  }

  selectAccount(username, password) {
    this.username = username
    this.password = password
    this.requestUpdate()
  }

  render() {
    return html`
      <div class="login-card">
        <h1 class="login-title">🚗 二手车过户申请系统</h1>
        <p class="login-subtitle">批量导入后校验过户申请系统</p>

        ${this.error ? html`<div class="error-message">${this.error}</div>` : ''}

        <form @submit="${this.handleLogin}">
          <div class="form-group">
            <label class="form-label">用户名</label>
            <input 
              class="form-input" 
              type="text" 
              .value="${this.username}"
              @input="${(e) => this.handleInput(e, 'username')}"
              placeholder="请输入用户名">
          </div>
          <div class="form-group">
            <label class="form-label">密码</label>
            <input 
              class="form-input" 
              type="password" 
              .value="${this.password}"
              @input="${(e) => this.handleInput(e, 'password')}"
              placeholder="请输入密码">
          </div>
          <button class="login-btn" type="submit" ?disabled="${this.loading}">
            ${this.loading ? '登录中...' : '登 录'}
          </button>
        </form>

        <div class="demo-accounts">
          <div class="demo-title">演示账号 (点击快速填充):</div>
          <div class="account-list">
            <div class="account-item" @click="${() => this.selectAccount('admin', 'admin123')}">
              <span>admin / admin123</span>
              <span class="account-role">系统管理员</span>
            </div>
            <div class="account-item" @click="${() => this.selectAccount('consultant', 'consult123')}">
              <span>consultant / consult123</span>
              <span class="account-role">车源顾问</span>
            </div>
            <div class="account-item" @click="${() => this.selectAccount('appraiser', 'appraise123')}">
              <span>appraiser / appraise123</span>
              <span class="account-role">评估师</span>
            </div>
            <div class="account-item" @click="${() => this.selectAccount('manager', 'manage123')}">
              <span>manager / manage123</span>
              <span class="account-role">门店经理</span>
            </div>
          </div>
        </div>
      </div>
    `
  }
}

customElements.define('login-page', LoginPage)
