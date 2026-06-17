import { LitElement, html, css } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { authStore } from '../context/auth-context';
import { authApi } from '../services/auth-api';
import type { UserRole } from '../types';
import { ROLE_LABELS } from '../types';

@customElement('login-page')
export class LoginPage extends LitElement {
  @state() private selectedRole: UserRole = 'service_advisor';
  @state() private username = '';
  @state() private password = '';
  @state() private error = '';
  @state() private loading = false;

  static styles = css`
    :host {
      display: block;
      height: 100vh;
      width: 100vw;
      background: linear-gradient(135deg, #1e3a8a 0%, #3b82f6 50%, #1e40af 100%);
      display: flex;
      align-items: center;
      justify-content: center;
    }

    .login-card {
      background: white;
      border-radius: 16px;
      box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.25);
      width: 420px;
      max-width: 90%;
      overflow: hidden;
    }

    .login-header {
      padding: 32px;
      text-align: center;
      background: linear-gradient(135deg, #1e3a8a, #3b82f6);
      color: white;
    }

    .login-icon {
      font-size: 48px;
      margin-bottom: 12px;
    }

    .login-title {
      font-size: 20px;
      font-weight: 600;
      margin-bottom: 4px;
    }

    .login-subtitle {
      font-size: 13px;
      opacity: 0.8;
    }

    .login-body {
      padding: 32px;
    }

    .role-tabs {
      display: flex;
      margin-bottom: 24px;
      background: #f1f5f9;
      border-radius: 8px;
      padding: 4px;
    }

    .role-tab {
      flex: 1;
      padding: 10px;
      text-align: center;
      font-size: 13px;
      font-weight: 500;
      color: #64748b;
      cursor: pointer;
      border-radius: 6px;
      transition: all 150ms ease;
    }

    .role-tab:hover {
      color: #1e293b;
    }

    .role-tab.active {
      background: white;
      color: #1e3a8a;
      box-shadow: 0 1px 3px 0 rgb(0 0 0 / 0.1);
    }

    .form-group {
      margin-bottom: 20px;
    }

    .form-label {
      display: block;
      margin-bottom: 6px;
      font-size: 13px;
      font-weight: 500;
      color: #374151;
    }

    .form-input {
      width: 100%;
      padding: 10px 12px;
      border: 1px solid #e2e8f0;
      border-radius: 6px;
      font-size: 14px;
      transition: border-color 150ms ease, box-shadow 150ms ease;
      box-sizing: border-box;
    }

    .form-input:focus {
      outline: none;
      border-color: #3b82f6;
      box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.1);
    }

    .login-btn {
      width: 100%;
      padding: 12px;
      background: #1e3a8a;
      color: white;
      border: none;
      border-radius: 6px;
      font-size: 14px;
      font-weight: 600;
      cursor: pointer;
      transition: background 150ms ease;
    }

    .login-btn:hover {
      background: #1e40af;
    }

    .login-btn:disabled {
      opacity: 0.6;
      cursor: not-allowed;
    }

    .error-message {
      padding: 10px 12px;
      background: #fee2e2;
      color: #991b1b;
      border-radius: 6px;
      font-size: 13px;
      margin-bottom: 16px;
    }

    .demo-accounts {
      margin-top: 24px;
      padding: 16px;
      background: #f0fdf4;
      border: 1px solid #bbf7d0;
      border-radius: 8px;
    }

    .demo-title {
      font-size: 13px;
      font-weight: 600;
      color: #166534;
      margin-bottom: 8px;
    }

    .demo-item {
      font-size: 12px;
      color: #15803d;
      padding: 4px 0;
      cursor: pointer;
    }

    .demo-item:hover {
      text-decoration: underline;
    }
  `;

  private handleRoleSelect(role: UserRole) {
    this.selectedRole = role;
  }

  private async handleLogin() {
    if (!this.username || !this.password) {
      this.error = '请输入账号和密码';
      return;
    }

    this.loading = true;
    this.error = '';

    try {
      const response = await authApi.login(this.username, this.password, this.selectedRole);
      authStore.login(response.user, response.token);
      window.location.hash = '#/';
    } catch (err: unknown) {
      this.error = err instanceof Error ? err.message : '登录失败，请重试';
    } finally {
      this.loading = false;
    }
  }

  private fillDemoAccount(role: UserRole) {
    this.selectedRole = role;
    const demoAccounts: Record<UserRole, { username: string; password: string }> = {
      service_advisor: { username: 'advisor', password: '123456' },
      technician: { username: 'technician', password: '123456' },
      aftersales_manager: { username: 'manager', password: '123456' },
    };
    const account = demoAccounts[role];
    this.username = account.username;
    this.password = account.password;
  }

  private handleKeyDown(e: KeyboardEvent) {
    if (e.key === 'Enter') {
      this.handleLogin();
    }
  }

  render() {
    return html`
      <div class="login-card">
        <div class="login-header">
          <div class="login-icon">🚗</div>
          <div class="login-title">汽车4S店保养服务单系统</div>
          <div class="login-subtitle">批量导入后校验管理平台</div>
        </div>
        <div class="login-body">
          <div class="role-tabs">
            ${(['service_advisor', 'technician', 'aftersales_manager'] as UserRole[]).map(
              (role) => html`
                <div
                  class="role-tab ${this.selectedRole === role ? 'active' : ''}"
                  @click=${() => this.handleRoleSelect(role)}
                >
                  ${ROLE_LABELS[role]}
                </div>
              `
            )}
          </div>

          ${this.error ? html`<div class="error-message">${this.error}</div>` : ''}

          <div class="form-group">
            <label class="form-label">账号</label>
            <input
              type="text"
              class="form-input"
              .value=${this.username}
              @input=${(e: Event) => (this.username = (e.target as HTMLInputElement).value)}
              @keydown=${this.handleKeyDown}
              placeholder="请输入账号"
            />
          </div>

          <div class="form-group">
            <label class="form-label">密码</label>
            <input
              type="password"
              class="form-input"
              .value=${this.password}
              @input=${(e: Event) => (this.password = (e.target as HTMLInputElement).value)}
              @keydown=${this.handleKeyDown}
              placeholder="请输入密码"
            />
          </div>

          <button class="login-btn" ?disabled=${this.loading} @click=${this.handleLogin}>
            ${this.loading ? '登录中...' : '登 录'}
          </button>

          <div class="demo-accounts">
            <div class="demo-title">🎯 演示账号（点击快速填充）</div>
            ${(['service_advisor', 'technician', 'aftersales_manager'] as UserRole[]).map(
              (role) => html`
                <div class="demo-item" @click=${() => this.fillDemoAccount(role)}>
                  ${ROLE_LABELS[role]}：${role === 'service_advisor' ? 'advisor' : role === 'technician' ? 'technician' : 'manager'} / 123456
                </div>
              `
            )}
          </div>
        </div>
      </div>
    `;
  }
}
