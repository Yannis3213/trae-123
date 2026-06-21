import { LitElement, html, css } from 'lit'
import { api } from '../api.js'

class LoginPage extends LitElement {
  static properties = {
    username: { type: String },
    password: { type: String },
    error: { type: String },
    loading: { type: Boolean },
  }

  static styles = css`
    :host {
      display: flex;
      align-items: center;
      justify-content: center;
      min-height: 100vh;
      background: linear-gradient(135deg, #1e3a5f 0%, #2c5282 50%, #4299e1 100%);
    }
    .login-card {
      background: white;
      padding: 40px 48px;
      border-radius: 10px;
      box-shadow: 0 20px 60px rgba(0,0,0,0.2);
      width: 380px;
    }
    .login-card h1 {
      color: #1e3a5f;
      font-size: 22px;
      text-align: center;
      margin-bottom: 8px;
    }
    .login-card .subtitle {
      color: #666;
      text-align: center;
      font-size: 13px;
      margin-bottom: 28px;
    }
    .form-group { margin-bottom: 18px; }
    label {
      display: block;
      color: #333;
      font-size: 14px;
      margin-bottom: 6px;
      font-weight: 500;
    }
    input {
      width: 100%;
      padding: 10px 12px;
      border: 1px solid #d9d9d9;
      border-radius: 5px;
      font-size: 14px;
      box-sizing: border-box;
      transition: border-color 0.2s;
    }
    input:focus {
      outline: none;
      border-color: #2c5282;
    }
    button {
      width: 100%;
      padding: 11px;
      background: linear-gradient(135deg, #2c5282, #4299e1);
      color: white;
      border: none;
      border-radius: 5px;
      font-size: 15px;
      cursor: pointer;
      margin-top: 8px;
      font-weight: 500;
    }
    button:disabled {
      background: #a0aec0;
      cursor: not-allowed;
    }
    .error {
      color: #e53e3e;
      background: #fff5f5;
      border: 1px solid #fed7d7;
      padding: 10px;
      border-radius: 5px;
      font-size: 13px;
      margin-bottom: 16px;
    }
    .demo-hint {
      margin-top: 24px;
      padding: 14px;
      background: #f7fafc;
      border-radius: 6px;
      border: 1px solid #e2e8f0;
    }
    .demo-hint h3 { font-size: 13px; color: #2c5282; margin-bottom: 8px; }
    .demo-hint ul { font-size: 12px; color: #4a5568; padding-left: 18px; line-height: 1.8; }
    .demo-hint code {
      background: white;
      padding: 1px 5px;
      border-radius: 3px;
      border: 1px solid #e2e8f0;
      color: #2c5282;
    }
  `

  constructor() {
    super()
    this.username = ''
    this.password = ''
    this.error = ''
    this.loading = false
  }

  async handleLogin(e) {
    e.preventDefault()
    this.error = ''
    if (!this.username || !this.password) {
      this.error = '请输入用户名和密码'
      return
    }
    this.loading = true
    try {
      const res = await api.login(this.username, this.password)
      this.dispatchEvent(new CustomEvent('login', { detail: res }))
    } catch (err) {
      this.error = err.message || '登录失败'
    } finally {
      this.loading = false
    }
  }

  render() {
    return html`
      <div class="login-card">
        <h1>媒介计划单管理系统</h1>
        <p class="subtitle">月底集中处理平台</p>
        ${this.error ? html`<div class="error">${this.error}</div>` : ''}
        <form @submit=${this.handleLogin}>
          <div class="form-group">
            <label>用户名</label>
            <input type="text" .value=${this.username}
              @input=${e => this.username = e.target.value}
              placeholder="请输入用户名" autocomplete="username">
          </div>
          <div class="form-group">
            <label>密码</label>
            <input type="password" .value=${this.password}
              @input=${e => this.password = e.target.value}
              placeholder="请输入密码" autocomplete="current-password">
          </div>
          <button type="submit" ?disabled=${this.loading}>
            ${this.loading ? '登录中...' : '登 录'}
          </button>
        </form>

        <div class="demo-hint">
          <h3>演示账号（密码均为 <code>password123</code>）：</h3>
          <ul>
            <li><code>client_exec</code> — 客户执行（发起/补正）</li>
            <li><code>creative_dir</code> — 创意主管（处理/派发）</li>
            <li><code>account_dir</code> — 客户总监（复核/归档）</li>
          </ul>
        </div>
      </div>
    `
  }
}

customElements.define('login-page', LoginPage)
