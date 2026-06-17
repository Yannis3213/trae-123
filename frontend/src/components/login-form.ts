import { LitElement, html, css, nothing } from 'lit';
import { customElement, state } from 'lit/decorators.js';

@customElement('login-form')
export class LoginForm extends LitElement {
  @state()
  username = 'consultant';

  @state()
  password = '123456';

  @state()
  submitting = false;

  @state()
  error: string | null = null;

  @state()
  showPassword = false;

  static styles = css`
    :host { display: block; }

    .login-card {
      background: white;
      border-radius: 20px;
      box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.15), 0 0 0 1px rgba(0, 0, 0, 0.05);
      width: 100%;
      max-width: 440px;
      overflow: hidden;
    }

    .login-header {
      padding: 40px 40px 24px;
      text-align: center;
      background: linear-gradient(135deg, #f0fdfa 0%, #ccfbf1 50%, #99f6e4 100%);
      border-bottom: 1px solid #99f6e4;
    }

    .logo-icon {
      width: 64px;
      height: 64px;
      background: white;
      border-radius: 16px;
      display: flex;
      align-items: center;
      justify-content: center;
      margin: 0 auto 16px;
      box-shadow: 0 8px 24px rgba(13, 148, 136, 0.15);
      color: #0d9488;
    }

    .login-title {
      font-size: 22px;
      font-weight: 700;
      color: #0f766e;
      margin-bottom: 4px;
    }

    .login-subtitle {
      font-size: 13px;
      color: #0f766e;
      opacity: 0.8;
    }

    .login-body {
      padding: 32px 40px 24px;
    }

    .form-group {
      margin-bottom: 18px;
    }

    .form-label {
      display: block;
      margin-bottom: 6px;
      font-weight: 500;
      font-size: 13px;
      color: #334155;
    }

    .input-wrapper {
      position: relative;
    }

    .form-input {
      width: 100%;
      padding: 11px 40px 11px 42px;
      border: 1.5px solid #e2e8f0;
      border-radius: 10px;
      background: white;
      color: #1e293b;
      font-size: 14px;
      font-weight: 500;
      transition: all 0.15s ease;
    }

    .form-input::placeholder {
      color: #94a3b8;
      font-weight: 400;
    }

    .form-input:focus {
      outline: none;
      border-color: #0d9488;
      box-shadow: 0 0 0 4px rgba(13, 148, 136, 0.1);
    }

    .input-icon {
      position: absolute;
      left: 14px;
      top: 50%;
      transform: translateY(-50%);
      color: #94a3b8;
      pointer-events: none;
    }

    .toggle-password {
      position: absolute;
      right: 10px;
      top: 50%;
      transform: translateY(-50%);
      background: none;
      border: none;
      cursor: pointer;
      padding: 6px;
      border-radius: 6px;
      color: #94a3b8;
      display: flex;
      align-items: center;
      justify-content: center;
    }

    .toggle-password:hover {
      background: #f1f5f9;
      color: #64748b;
    }

    .role-switcher {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 10px;
      margin-bottom: 20px;
    }

    .role-btn {
      padding: 12px 14px;
      border: 2px solid #e2e8f0;
      background: white;
      border-radius: 10px;
      cursor: pointer;
      transition: all 0.15s ease;
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 4px;
      text-align: left;
    }

    .role-btn:hover {
      border-color: #99f6e4;
      background: #f0fdfa;
    }

    .role-btn.active {
      border-color: #0d9488;
      background: #f0fdfa;
      box-shadow: 0 0 0 3px rgba(13, 148, 136, 0.1);
    }

    .role-name {
      font-size: 14px;
      font-weight: 600;
      color: #1e293b;
      display: flex;
      align-items: center;
      gap: 6px;
    }

    .role-btn.active .role-name {
      color: #0f766e;
    }

    .role-desc {
      font-size: 11px;
      color: #64748b;
    }

    .error-box {
      background: #fef2f2;
      color: #b91c1c;
      padding: 10px 14px;
      border-radius: 8px;
      font-size: 13px;
      margin-bottom: 16px;
      border: 1px solid #fecaca;
      display: flex;
      align-items: center;
      gap: 8px;
    }

    .submit-btn {
      width: 100%;
      padding: 12px 20px;
      background: linear-gradient(135deg, #0d9488 0%, #0f766e 100%);
      color: white;
      border: none;
      border-radius: 10px;
      font-size: 15px;
      font-weight: 600;
      cursor: pointer;
      transition: all 0.15s ease;
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      box-shadow: 0 4px 14px rgba(13, 148, 136, 0.25);
    }

    .submit-btn:hover:not(:disabled) {
      transform: translateY(-1px);
      box-shadow: 0 6px 20px rgba(13, 148, 136, 0.35);
    }

    .submit-btn:active:not(:disabled) {
      transform: translateY(0);
    }

    .submit-btn:disabled {
      opacity: 0.6;
      cursor: not-allowed;
    }

    .spinner {
      width: 18px;
      height: 18px;
      border: 2px solid rgba(255,255,255,0.3);
      border-top-color: white;
      border-radius: 50%;
      animation: spin 0.8s linear infinite;
    }

    @keyframes spin {
      to { transform: rotate(360deg); }
    }

    .quick-tip {
      margin-top: 16px;
      padding: 12px 14px;
      background: #f8fafc;
      border-radius: 10px;
      border: 1px dashed #cbd5e1;
    }

    .tip-title {
      font-size: 12px;
      font-weight: 600;
      color: #475569;
      margin-bottom: 8px;
      display: flex;
      align-items: center;
      gap: 6px;
    }

    .tip-item {
      font-size: 11px;
      color: #64748b;
      padding: 4px 0;
      display: flex;
      align-items: center;
      gap: 6px;
    }

    .tip-code {
      background: white;
      border: 1px solid #e2e8f0;
      padding: 2px 8px;
      border-radius: 4px;
      font-family: ui-monospace, monospace;
      font-size: 11px;
      color: #0f766e;
      font-weight: 500;
    }
  `;

  selectRole(role: 'consultant' | 'leader') {
    this.username = role;
    this.password = '123456';
    this.error = null;
  }

  async handleSubmit(e: SubmitEvent) {
    e.preventDefault();
    if (!this.username.trim() || !this.password.trim()) {
      this.error = '请输入用户名和密码';
      return;
    }
    this.submitting = true;
    this.error = null;
    try {
      this.dispatchEvent(new CustomEvent('login', {
        detail: {
          username: this.username.trim(),
          password: this.password,
        },
      }));
    } catch (err) {
      this.error = err instanceof Error ? err.message : '登录失败';
    } finally {
      this.submitting = false;
    }
  }

  onLoginSuccess() {
    this.submitting = false;
  }

  onLoginError(msg: string) {
    this.submitting = false;
    this.error = msg;
  }

  connectedCallback() {
    super.connectedCallback();
    this.addEventListener('login-success', this.onLoginSuccess as EventListener);
    this.addEventListener('login-error', ((e: CustomEvent<string>) => {
      this.onLoginError(e.detail);
    }) as EventListener);
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this.removeEventListener('login-success', this.onLoginSuccess as EventListener);
  }

  render() {
    const isConsultant = this.username === 'consultant';
    const isLeader = this.username === 'leader';

    return html`
      <div class="login-card">
        <div class="login-header">
          <div class="logo-icon">
            <svg class="icon icon-lg" viewBox="0 0 24 24" style="width: 32px; height: 32px;">
              <path d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z"></path>
            </svg>
          </div>
          <div class="login-title">服务工单管理系统</div>
          <div class="login-subtitle">Service Ticket Management</div>
        </div>

        <div class="login-body">
          <div class="role-switcher">
            <button type="button" class="role-btn ${isConsultant ? 'active' : ''}" @click=${() => this.selectRole('consultant')}>
              <span class="role-name">
                <svg class="icon icon-sm" viewBox="0 0 24 24"><path d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"></path></svg>
                顾问角色
              </span>
              <span class="role-desc">办理工单、补正资料</span>
            </button>
            <button type="button" class="role-btn ${isLeader ? 'active' : ''}" @click=${() => this.selectRole('leader')}>
              <span class="role-name">
                <svg class="icon icon-sm" viewBox="0 0 24 24"><path d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4"></path></svg>
                主管角色
              </span>
              <span class="role-desc">核验、退回、归档</span>
            </button>
          </div>

          <form @submit=${this.handleSubmit}>
            <div class="form-group">
              <label class="form-label">用户名</label>
              <div class="input-wrapper">
                <svg class="icon icon-md input-icon" viewBox="0 0 24 24" style="width: 18px; height: 18px;">
                  <path d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"></path>
                </svg>
                <input
                  type="text"
                  class="form-input"
                  placeholder="请输入用户名"
                  .value=${this.username}
                  @input=${(e: Event) => { this.username = (e.target as HTMLInputElement).value; this.error = null; }}
                  autocomplete="username"
                />
              </div>
            </div>

            <div class="form-group">
              <label class="form-label">密码</label>
              <div class="input-wrapper">
                <svg class="icon icon-md input-icon" viewBox="0 0 24 24" style="width: 18px; height: 18px;">
                  <path d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"></path>
                </svg>
                <input
                  type=${this.showPassword ? 'text' : 'password'}
                  class="form-input"
                  placeholder="请输入密码"
                  .value=${this.password}
                  @input=${(e: Event) => { this.password = (e.target as HTMLInputElement).value; this.error = null; }}
                  autocomplete="current-password"
                />
                <button type="button" class="toggle-password" @click=${() => this.showPassword = !this.showPassword} title=${this.showPassword ? '隐藏密码' : '显示密码'}>
                  ${this.showPassword
                    ? html`<svg class="icon icon-sm" viewBox="0 0 24 24" style="width: 18px; height: 18px;"><path d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21"></path></svg>`
                    : html`<svg class="icon icon-sm" viewBox="0 0 24 24" style="width: 18px; height: 18px;"><path d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"></path><path d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"></path></svg>`}
                </button>
              </div>
            </div>

            ${this.error
              ? html`<div class="error-box">
                  <svg class="icon icon-sm" viewBox="0 0 24 24" style="width: 16px; height: 16px; flex-shrink: 0;"><path d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>
                  ${this.error}
                </div>`
              : nothing}

            <button type="submit" class="submit-btn" ?disabled=${this.submitting}>
              ${this.submitting
                ? html`<span class="spinner"></span><span>登录中...</span>`
                : html`
                    <svg class="icon icon-sm" viewBox="0 0 24 24" style="width: 18px; height: 18px;">
                      <path d="M11 16l-4-4m0 0l4-4m-4 4h14"></path>
                    </svg>
                    登 录
                  `}
            </button>

            <div class="quick-tip">
              <div class="tip-title">
                <svg class="icon icon-sm" viewBox="0 0 24 24" style="width: 14px; height: 14px;"><path d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>
                快速登录
              </div>
              <div class="tip-item">
                顾问账号: <span class="tip-code">consultant / 123456</span>
              </div>
              <div class="tip-item">
                主管账号: <span class="tip-code">leader / 123456</span>
              </div>
            </div>
          </form>
        </div>
      </div>
    `;
  }
}
