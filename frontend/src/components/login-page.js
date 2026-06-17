import { LitElement, html, css } from 'lit';
import { api } from '../utils/api.js';

class LoginPage extends LitElement {
  static properties = {
    username: { type: String },
    password: { type: String },
    error: { type: String },
    loading: { type: Boolean }
  };

  constructor() {
    super();
    this.username = '';
    this.password = '';
    this.error = '';
    this.loading = false;
  }

  async handleLogin(e) {
    e.preventDefault();
    if (!this.username || !this.password) {
      this.error = '请输入用户名和密码';
      return;
    }

    this.loading = true;
    this.error = '';

    try {
      const user = await api.login(this.username, this.password);
      api.setAuth(user.token, user);
      this.dispatchEvent(new CustomEvent('login-success', { detail: user }));
    } catch (err) {
      this.error = err.message || '登录失败';
    } finally {
      this.loading = false;
    }
  }

  fillCredentials(username, password) {
    this.username = username;
    this.password = password;
    this.error = '';
  }

  render() {
    return html`
      <div class="login-container">
        <div class="login-card">
          <div class="login-header">
            <div class="logo">🏦</div>
            <h1>小贷公司-批量导入后校验抵押资料单系统</h1>
            <p class="subtitle">抵押资料、估值复核、归档确认 全流程闭环</p>
          </div>

          <form @submit=${this.handleLogin} class="login-form">
            ${this.error ? html`<div class="error-banner">${this.error}</div>` : ''}

            <div class="form-item">
              <label>用户名</label>
              <input
                type="text"
                .value=${this.username}
                @input=${(e) => this.username = e.target.value}
                placeholder="请输入用户名"
              />
            </div>

            <div class="form-item">
              <label>密码</label>
              <input
                type="password"
                .value=${this.password}
                @input=${(e) => this.password = e.target.value}
                placeholder="请输入密码"
                @keydown=${(e) => e.key === 'Enter' && this.handleLogin(e)}
              />
            </div>

            <button type="submit" class="btn btn-primary btn-block" ?disabled=${this.loading}>
              ${this.loading ? '登录中...' : '登 录'}
            </button>
          </form>

          <div class="demo-accounts">
            <div class="demo-title">演示账号（点击快捷填充）</div>
            <div class="account-list">
              <div class="account-item" @click=${() => this.fillCredentials('registrar01', '123456')}>
                <div class="account-role">抵押资料登记员</div>
                <div class="account-user">registrar01 / 123456</div>
              </div>
              <div class="account-item" @click=${() => this.fillCredentials('supervisor01', '123456')}>
                <div class="account-role">抵押资料审核主管</div>
                <div class="account-user">supervisor01 / 123456</div>
              </div>
              <div class="account-item" @click=${() => this.fillCredentials('reviewer01', '123456')}>
                <div class="account-role">小贷公司复核负责人</div>
                <div class="account-user">reviewer01 / 123456</div>
              </div>
              <div class="account-item" @click=${() => this.fillCredentials('creditor01', '123456')}>
                <div class="account-role">信贷员</div>
                <div class="account-user">creditor01 / 123456</div>
              </div>
              <div class="account-item" @click=${() => this.fillCredentials('risk01', '123456')}>
                <div class="account-role">风控审核</div>
                <div class="account-user">risk01 / 123456</div>
              </div>
              <div class="account-item" @click=${() => this.fillCredentials('loansup01', '123456')}>
                <div class="account-role">贷后主管</div>
                <div class="account-user">loansup01 / 123456</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  static styles = css`
    .login-container {
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
      padding: 20px;
    }

    .login-card {
      background: white;
      border-radius: 12px;
      padding: 40px;
      width: 100%;
      max-width: 520px;
      box-shadow: 0 20px 60px rgba(0, 0, 0, 0.3);
    }

    .login-header {
      text-align: center;
      margin-bottom: 32px;
    }

    .logo {
      font-size: 48px;
      margin-bottom: 16px;
    }

    .login-header h1 {
      font-size: 20px;
      color: #333;
      margin-bottom: 8px;
      font-weight: 600;
    }

    .subtitle {
      color: #666;
      font-size: 14px;
    }

    .login-form {
      margin-bottom: 24px;
    }

    .error-banner {
      background: #fff1f0;
      border: 1px solid #ffccc7;
      color: #cf1322;
      padding: 12px;
      border-radius: 4px;
      margin-bottom: 16px;
      font-size: 14px;
    }

    .btn-block {
      width: 100%;
      padding: 12px;
      font-size: 16px;
      margin-top: 8px;
    }

    .btn-block:disabled {
      opacity: 0.6;
      cursor: not-allowed;
    }

    .demo-accounts {
      border-top: 1px solid #eee;
      padding-top: 20px;
    }

    .demo-title {
      font-size: 13px;
      color: #666;
      margin-bottom: 12px;
      text-align: center;
    }

    .account-list {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 8px;
    }

    .account-item {
      padding: 10px 12px;
      border: 1px solid #e8e8e8;
      border-radius: 6px;
      cursor: pointer;
      transition: all 0.2s;
      font-size: 12px;
    }

    .account-item:hover {
      border-color: #1890ff;
      background: #e6f7ff;
    }

    .account-role {
      font-weight: 500;
      color: #333;
      margin-bottom: 2px;
    }

    .account-user {
      color: #999;
      font-size: 11px;
    }
  `;
}

customElements.define('login-page', LoginPage);
