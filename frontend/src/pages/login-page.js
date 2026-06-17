import { LitElement, html, css } from 'lit';
import { api, setToken, setUser } from '../api.js';

class LoginPage extends LitElement {
  static styles = css`
    .login-wrap {
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
    }
    .login-box {
      width: 360px;
      background: #fff;
      border-radius: 8px;
      padding: 32px;
      box-shadow: 0 4px 20px rgba(0,0,0,0.15);
    }
    .title {
      font-size: 20px;
      font-weight: bold;
      text-align: center;
      margin-bottom: 8px;
      color: #333;
    }
    .subtitle {
      font-size: 13px;
      color: #999;
      text-align: center;
      margin-bottom: 24px;
    }
    .form-item { margin-bottom: 16px; }
    .form-item label {
      display: block;
      font-size: 13px;
      color: #666;
      margin-bottom: 6px;
    }
    .form-item input {
      width: 100%;
      height: 38px;
      padding: 0 12px;
      border: 1px solid #d9d9d9;
      border-radius: 4px;
      font-size: 14px;
      box-sizing: border-box;
    }
    .form-item input:focus {
      outline: none;
      border-color: #1890ff;
    }
    .login-btn {
      width: 100%;
      height: 40px;
      background: #1890ff;
      color: #fff;
      border: none;
      border-radius: 4px;
      font-size: 15px;
      cursor: pointer;
      margin-top: 8px;
    }
    .login-btn:hover { background: #40a9ff; }
    .login-btn:disabled { background: #d9d9d9; cursor: not-allowed; }
    .error {
      color: #ff4d4f;
      font-size: 13px;
      margin-bottom: 12px;
      text-align: center;
    }
    .demo-accounts {
      margin-top: 20px;
      padding-top: 16px;
      border-top: 1px solid #f0f0f0;
      font-size: 12px;
      color: #999;
    }
    .demo-accounts p { margin-bottom: 6px; font-weight: 500; color: #666; }
    .demo-accounts ul { list-style: none; padding: 0; }
    .demo-accounts li {
      padding: 4px 0;
      display: flex;
      justify-content: space-between;
    }
    .demo-accounts .quick-btn {
      color: #1890ff;
      cursor: pointer;
      text-decoration: underline;
    }
  `;

  static properties = {
    username: { type: String },
    password: { type: String },
    loading: { type: Boolean },
    error: { type: String }
  };

  constructor() {
    super();
    this.username = '';
    this.password = '';
    this.loading = false;
    this.error = '';
  }

  handleInput(e, field) {
    this[field] = e.target.value;
    this.error = '';
  }

  async handleLogin() {
    if (!this.username || !this.password) {
      this.error = '请输入用户名和密码';
      return;
    }
    this.loading = true;
    this.error = '';
    try {
      const result = await api.login(this.username, this.password);
      setToken(result.token);
      setUser(result.user);
      window.dispatchEvent(new CustomEvent('login-success', { detail: { user: result.user } }));
    } catch (e) {
      this.error = e.message;
    } finally {
      this.loading = false;
    }
  }

  quickLogin(username) {
    this.username = username;
    this.password = '123456';
    this.handleLogin();
  }

  render() {
    return html`
      <div class="login-wrap">
        <div class="login-box">
          <div class="title">货运物流公司</div>
          <div class="subtitle">运费结算单管理系统</div>
          ${this.error ? html`<div class="error">${this.error}</div>` : ''}
          <div class="form-item">
            <label>用户名</label>
            <input type="text" .value=${this.username} @input=${e => this.handleInput(e, 'username')} placeholder="请输入用户名">
          </div>
          <div class="form-item">
            <label>密码</label>
            <input type="password" .value=${this.password} @input=${e => this.handleInput(e, 'password')} placeholder="请输入密码" @keydown=${e => e.key === 'Enter' && this.handleLogin()}>
          </div>
          <button class="login-btn" ?disabled=${this.loading} @click=${this.handleLogin}>
            ${this.loading ? '登录中...' : '登 录'}
          </button>
          <div class="demo-accounts">
            <p>演示账号 (一键登录)</p>
            <ul>
              <li>调度主管 <span class="quick-btn" @click=${() => this.quickLogin('dispatch')}>dispatch / 123456</span></li>
              <li>运营经理 <span class="quick-btn" @click=${() => this.quickLogin('operations')}>operations / 123456</span></li>
              <li>客服专员 <span class="quick-btn" @click=${() => this.quickLogin('service')}>service / 123456</span></li>
              <li>管理员 <span class="quick-btn" @click=${() => this.quickLogin('admin')}>admin / 123456</span></li>
            </ul>
          </div>
        </div>
      </div>
    `;
  }
}

customElements.define('login-page', LoginPage);
