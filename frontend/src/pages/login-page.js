import { LitElement, html, css } from 'lit';
import { api, setAuth } from '../utils/api.js';

class LoginPage extends LitElement {
  static properties = {
    username: { type: String },
    password: { type: String },
    loading: { type: Boolean },
    errorMsg: { type: String }
  };

  constructor() {
    super();
    this.username = '';
    this.password = '';
    this.loading = false;
    this.errorMsg = '';
  }

  static styles = css`
    .login-wrapper {
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
      padding: 20px;
    }
    .login-card {
      background: #fff;
      border-radius: 12px;
      padding: 40px;
      width: 100%;
      max-width: 420px;
      box-shadow: 0 20px 60px rgba(0,0,0,0.15);
    }
    .login-title {
      font-size: 22px;
      font-weight: 600;
      color: #333;
      margin-bottom: 8px;
      text-align: center;
    }
    .login-subtitle {
      font-size: 13px;
      color: #888;
      text-align: center;
      margin-bottom: 28px;
    }
    .form-group {
      margin-bottom: 18px;
    }
    .form-label {
      display: block;
      font-size: 13px;
      color: #555;
      margin-bottom: 6px;
    }
    .form-input {
      width: 100%;
      padding: 10px 12px;
      border: 1px solid #ddd;
      border-radius: 6px;
      font-size: 14px;
      outline: none;
      transition: border-color .2s;
    }
    .form-input:focus {
      border-color: #667eea;
    }
    .login-btn {
      width: 100%;
      padding: 11px;
      background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
      color: #fff;
      border: none;
      border-radius: 6px;
      font-size: 15px;
      cursor: pointer;
      margin-top: 8px;
    }
    .login-btn:hover {
      opacity: .9;
    }
    .login-btn:disabled {
      opacity: .6;
      cursor: not-allowed;
    }
    .error-msg {
      color: #f5222d;
      font-size: 13px;
      margin-top: 10px;
      text-align: center;
    }
    .demo-section {
      margin-top: 24px;
      padding-top: 20px;
      border-top: 1px solid #eee;
    }
    .demo-title {
      font-size: 13px;
      color: #666;
      margin-bottom: 10px;
    }
    .demo-accounts {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .demo-item {
      padding: 10px 12px;
      background: #f5f7fa;
      border-radius: 6px;
      cursor: pointer;
      transition: background .2s;
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    .demo-item:hover {
      background: #e8ecf1;
    }
    .demo-name {
      font-weight: 500;
      color: #333;
      font-size: 14px;
    }
    .demo-role {
      font-size: 12px;
      color: #888;
      background: #e8ecf1;
      padding: 2px 8px;
      border-radius: 10px;
    }
    .demo-user {
      font-size: 12px;
      color: #999;
      margin-top: 2px;
    }
  `;

  handleInput(e, field) {
    this[field] = e.target.value;
    this.errorMsg = '';
  }

  async handleLogin() {
    if (!this.username || !this.password) {
      this.errorMsg = '请输入用户名和密码';
      return;
    }
    this.loading = true;
    this.errorMsg = '';
    const res = await api.login(this.username, this.password);
    this.loading = false;
    if (res.code === 0) {
      setAuth(res.data.token, res.data.user);
      location.hash = '#/dashboard';
    } else {
      this.errorMsg = res.message || '登录失败';
    }
  }

  quickLogin(username) {
    this.username = username;
    this.password = '123456';
    this.handleLogin();
  }

  handleKeydown(e) {
    if (e.key === 'Enter') {
      this.handleLogin();
    }
  }

  render() {
    return html`
      <div class="login-wrapper">
        <div class="login-card">
          <div class="login-title">外贸公司-月底集中处理报关单证单系统</div>
          <div class="login-subtitle">单证制作 · 报关校验 · 放行回写</div>

          <div class="form-group">
            <label class="form-label">用户名</label>
            <input class="form-input" type="text" .value=${this.username}
                   @input=${e => this.handleInput(e, 'username')}
                   @keydown=${e => this.handleKeydown(e)}
                   placeholder="请输入用户名" />
          </div>
          <div class="form-group">
            <label class="form-label">密码</label>
            <input class="form-input" type="password" .value=${this.password}
                   @input=${e => this.handleInput(e, 'password')}
                   @keydown=${e => this.handleKeydown(e)}
                   placeholder="请输入密码" />
          </div>

          <button class="login-btn" @click=${this.handleLogin} ?disabled=${this.loading}>
            ${this.loading ? '登录中...' : '登录'}
          </button>

          ${this.errorMsg ? html`<div class="error-msg">${this.errorMsg}</div>` : ''}

          <div class="demo-section">
            <div class="demo-title">演示账号（点击快速登录，密码均为 123456）</div>
            <div class="demo-accounts">
              <div class="demo-item" @click=${() => this.quickLogin('salesman')}>
                <div>
                  <div class="demo-name">李业务</div>
                  <div class="demo-user">salesman</div>
                </div>
                <span class="demo-role">外贸业务员</span>
              </div>
              <div class="demo-item" @click=${() => this.quickLogin('supervisor')}>
                <div>
                  <div class="demo-name">王单证</div>
                  <div class="demo-user">supervisor</div>
                </div>
                <span class="demo-role">单证主管</span>
              </div>
              <div class="demo-item" @click=${() => this.quickLogin('manager')}>
                <div>
                  <div class="demo-name">张经理</div>
                  <div class="demo-user">manager</div>
                </div>
                <span class="demo-role">业务经理</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;
  }
}

customElements.define('login-page', LoginPage);
