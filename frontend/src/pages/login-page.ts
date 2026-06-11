import { LitElement, html, css } from 'lit';
import { customElement, property, state, consume } from 'lit/decorators.js';
import { authApi } from '../utils/api';
import { storeContext } from '../utils/store';
import type { Store } from '../utils/store';
import type { UserRole } from '../types/inspection';

@customElement('login-page')
export class LoginPage extends LitElement {
  @consume({ context: storeContext, subscribe: true })
  @property({ attribute: false })
  store!: Store;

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
    }
    .login-card {
      width: 400px;
      background: #fff;
      border-radius: 12px;
      padding: 40px;
      box-shadow: 0 20px 40px rgba(0, 0, 0, 0.15);
    }
    .login-title {
      text-align: center;
      font-size: 24px;
      font-weight: 600;
      color: #303133;
      margin-bottom: 8px;
    }
    .login-subtitle {
      text-align: center;
      font-size: 14px;
      color: #909399;
      margin-bottom: 32px;
    }
    .form-item {
      margin-bottom: 20px;
    }
    .form-label {
      display: block;
      font-size: 14px;
      color: #606266;
      margin-bottom: 8px;
    }
    .form-input {
      width: 100%;
      padding: 12px 16px;
      border: 1px solid #dcdfe6;
      border-radius: 6px;
      font-size: 14px;
      outline: none;
      box-sizing: border-box;
      transition: all 0.3s;
    }
    .form-input:focus {
      border-color: #409eff;
      box-shadow: 0 0 0 3px rgba(64, 158, 255, 0.1);
    }
    .btn {
      width: 100%;
      padding: 12px;
      border-radius: 6px;
      border: none;
      cursor: pointer;
      font-size: 16px;
      font-weight: 500;
      transition: all 0.3s;
    }
    .btn-primary {
      background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
      color: #fff;
    }
    .btn-primary:hover {
      transform: translateY(-1px);
      box-shadow: 0 4px 12px rgba(102, 126, 234, 0.4);
    }
    .btn-primary:disabled {
      opacity: 0.6;
      cursor: not-allowed;
      transform: none;
      box-shadow: none;
    }
    .error-message {
      padding: 12px;
      background: #fef0f0;
      border: 1px solid #fde2e2;
      border-radius: 6px;
      color: #f56c6c;
      font-size: 13px;
      margin-bottom: 20px;
    }
    .demo-tips {
      margin-top: 24px;
      padding: 16px;
      background: #f5f7fa;
      border-radius: 6px;
      font-size: 12px;
      color: #909399;
      line-height: 1.6;
    }
    .demo-tips strong {
      color: #606266;
    }
  `;

  render() {
    return html`
      <div class="login-container">
        <div class="login-card">
          <h1 class="login-title">养殖巡检管理系统</h1>
          <p class="login-subtitle">请登录您的账号</p>

          ${this.error
            ? html`<div class="error-message">${this.error}</div>`
            : ''}

          <div class="form-item">
            <label class="form-label">用户名</label>
            <input
              type="text"
              class="form-input"
              placeholder="请输入用户名"
              .value="${this.username}"
              @input="${(e: Event) => {
                const target = e.target as HTMLInputElement;
                this.username = target.value;
                this.error = '';
              }}"
              @keydown="${(e: KeyboardEvent) => {
                if (e.key === 'Enter') this.handleLogin();
              }}"
            />
          </div>

          <div class="form-item">
            <label class="form-label">密码</label>
            <input
              type="password"
              class="form-input"
              placeholder="请输入密码"
              .value="${this.password}"
              @input="${(e: Event) => {
                const target = e.target as HTMLInputElement;
                this.password = target.value;
                this.error = '';
              }}"
              @keydown="${(e: KeyboardEvent) => {
                if (e.key === 'Enter') this.handleLogin();
              }}"
            />
          </div>

          <button
            class="btn btn-primary"
            @click="${this.handleLogin}"
            .disabled="${this.loading || !this.username || !this.password}"
          >
            ${this.loading ? '登录中...' : '登录'}
          </button>

          <div class="demo-tips">
            <strong>测试账号：</strong><br />
            饲养员：siyangyuan / 123456<br />
            兽医主管：shouyizhuguan / 123456<br />
            场长：changzhang / 123456
          </div>
        </div>
      </div>
    `;
  }

  private async handleLogin() {
    if (!this.username || !this.password) {
      this.error = '请输入用户名和密码';
      return;
    }

    this.loading = true;
    this.error = '';

    try {
      const result = await authApi.login({
        username: this.username,
        password: this.password,
      });
      this.store.login(result.accessToken, result.user);

      const role = result.user.role as UserRole;
      if (role === '饲养员') {
        this.store.navigate('#/registration');
      } else if (role === '兽医主管') {
        this.store.navigate('#/verification');
      } else if (role === '场长') {
        this.store.navigate('#/review');
      } else {
        this.store.navigate('#/registration');
      }
    } catch (error) {
      console.error('登录失败:', error);
      this.error = '用户名或密码错误，请重试';
    } finally {
      this.loading = false;
    }
  }
}
