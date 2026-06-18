import { html, css, LitElement } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { authApi } from '../services/api';
import { authStore } from '../store/auth';
import '../styles/global.css';

@customElement('login-page')
export class LoginPage extends LitElement {
  @state()
  private username = '';

  @state()
  private password = '';

  @state()
  private loading = false;

  @state()
  private error = '';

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
      background: #fff;
      border-radius: 12px;
      padding: 40px;
      width: 100%;
      max-width: 400px;
      box-shadow: 0 10px 40px rgba(0, 0, 0, 0.2);
    }

    .login-title {
      font-size: 24px;
      font-weight: 600;
      text-align: center;
      margin-bottom: 8px;
      color: #1a1a1a;
    }

    .login-subtitle {
      font-size: 14px;
      color: #666;
      text-align: center;
      margin-bottom: 32px;
    }

    .form-item {
      margin-bottom: 20px;
    }

    .form-label {
      display: block;
      margin-bottom: 8px;
      font-size: 14px;
      font-weight: 500;
      color: #333;
    }

    .form-input {
      width: 100%;
      padding: 10px 14px;
      font-size: 14px;
      border: 1px solid #d9d9d9;
      border-radius: 6px;
      transition: all 0.2s;
      font-family: inherit;
    }

    .form-input:focus {
      outline: none;
      border-color: #667eea;
      box-shadow: 0 0 0 3px rgba(102, 126, 234, 0.1);
    }

    .login-btn {
      width: 100%;
      padding: 12px;
      font-size: 16px;
      font-weight: 600;
      color: #fff;
      background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
      border: none;
      border-radius: 6px;
      cursor: pointer;
      transition: transform 0.2s, box-shadow 0.2s;
    }

    .login-btn:hover:not(:disabled) {
      transform: translateY(-1px);
      box-shadow: 0 4px 12px rgba(102, 126, 234, 0.4);
    }

    .login-btn:disabled {
      opacity: 0.6;
      cursor: not-allowed;
    }

    .error-message {
      background: #fff2f0;
      border: 1px solid #ffccc7;
      color: #cf1322;
      padding: 10px 14px;
      border-radius: 6px;
      margin-bottom: 20px;
      font-size: 14px;
    }

    .demo-accounts {
      margin-top: 24px;
      padding-top: 24px;
      border-top: 1px solid #f0f0f0;
    }

    .demo-title {
      font-size: 13px;
      color: #999;
      margin-bottom: 12px;
      text-align: center;
    }

    .demo-list {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }

    .demo-item {
      font-size: 12px;
      color: #666;
      display: flex;
      justify-content: space-between;
      padding: 6px 10px;
      background: #fafafa;
      border-radius: 4px;
      cursor: pointer;
      transition: background 0.2s;
    }

    .demo-item:hover {
      background: #f0f0f0;
    }

    .demo-role {
      font-weight: 500;
    }

    .demo-account {
      color: #999;
    }
  `;

  private handleInput(e: Event, field: 'username' | 'password') {
    const target = e.target as HTMLInputElement;
    this[field] = target.value;
  }

  private async handleSubmit(e: Event) {
    e.preventDefault();
    if (!this.username || !this.password) {
      this.error = '请输入用户名和密码';
      return;
    }

    this.loading = true;
    this.error = '';

    try {
      const response = await authApi.login(this.username, this.password);
      authStore.setAuth(response.access_token, response.user);
    } catch (err) {
      this.error = err instanceof Error ? err.message : '登录失败';
    } finally {
      this.loading = false;
    }
  }

  private quickLogin(username: string) {
    this.username = username;
    this.password = '123456';
  }

  render() {
    return html`
      <div class="login-container">
        <div class="login-card">
          <h1 class="login-title">进度报告管理系统</h1>
          <p class="login-subtitle">工程监理公司-月底集中处理</p>

          ${this.error ? html`<div class="error-message">${this.error}</div>` : ''}

          <form @submit=${this.handleSubmit}>
            <div class="form-item">
              <label class="form-label">用户名</label>
              <input
                type="text"
                class="form-input"
                .value=${this.username}
                @input=${(e: Event) => this.handleInput(e, 'username')}
                placeholder="请输入用户名"
              />
            </div>

            <div class="form-item">
              <label class="form-label">密码</label>
              <input
                type="password"
                class="form-input"
                .value=${this.password}
                @input=${(e: Event) => this.handleInput(e, 'password')}
                placeholder="请输入密码"
              />
            </div>

            <button type="submit" class="login-btn" ?disabled=${this.loading}>
              ${this.loading ? '登录中...' : '登 录'}
            </button>
          </form>

          <div class="demo-accounts">
            <div class="demo-title">演示账号（密码均为 123456）</div>
            <div class="demo-list">
              <div class="demo-item" @click=${() => this.quickLogin('registrar')}>
                <span class="demo-role">进度登记员</span>
                <span class="demo-account">registrar</span>
              </div>
              <div class="demo-item" @click=${() => this.quickLogin('supervisor')}>
                <span class="demo-role">进度审核主管</span>
                <span class="demo-account">supervisor</span>
              </div>
              <div class="demo-item" @click=${() => this.quickLogin('chief')}>
                <span class="demo-role">复核负责人</span>
                <span class="demo-account">chief</span>
              </div>
              <div class="demo-item" @click=${() => this.quickLogin('representative')}>
                <span class="demo-role">总监代表</span>
                <span class="demo-account">representative</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;
  }
}
