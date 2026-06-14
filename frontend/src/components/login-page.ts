import { LitElement, html, css } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { api } from '../api';
import type { UserInfo } from '../types';

@customElement('login-page')
export class LoginPage extends LitElement {
  @state() username = '';
  @state() password = '';
  @state() loading = false;
  @state() error = '';

  static styles = css`
    :host { display: block; }
  `;

  async handleLogin(e: Event) {
    e.preventDefault();
    if (!this.username || !this.password) {
      this.error = '请输入用户名和密码';
      return;
    }

    this.loading = true;
    this.error = '';

    try {
      const response = await api.login(this.username, this.password);
      const event = new CustomEvent('login', {
        detail: { token: response.token, user: response.user as UserInfo },
        bubbles: true,
        composed: true,
      });
      this.dispatchEvent(event);
    } catch (err: any) {
      this.error = err.message || '登录失败';
    } finally {
      this.loading = false;
    }
  }

  quickLogin(username: string) {
    this.username = username;
    this.password = 'password123';
  }

  render() {
    return html`
      <div class="login-container">
        <div class="card login-card">
          <h1 class="login-title">制造工厂</h1>
          <p class="login-subtitle">月底集中处理设备点检单系统</p>
          
          <form @submit=${this.handleLogin}>
            <div class="form-group">
              <label class="form-label">用户名</label>
              <input
                type="text"
                class="form-input"
                .value=${this.username}
                @input=${(e: any) => (this.username = e.target.value)}
                placeholder="请输入用户名"
              />
            </div>
            
            <div class="form-group">
              <label class="form-label">密码</label>
              <input
                type="password"
                class="form-input"
                .value=${this.password}
                @input=${(e: any) => (this.password = e.target.value)}
                placeholder="请输入密码"
              />
            </div>

            ${this.error ? html`<div class="alert alert-error">${this.error}</div>` : ''}

            <button
              type="submit"
              class="btn btn-primary btn-lg w-full"
              ?disabled=${this.loading}
            >
              ${this.loading ? '登录中...' : '登 录'}
            </button>
          </form>

          <div class="demo-accounts">
            <strong>演示账号（密码均为 password123）：</strong>
            <div style="display: flex; gap: 8px; margin-top: 8px; flex-wrap: wrap;">
              <button type="button" class="btn btn-sm btn-secondary" @click=${() => this.quickLogin('planner')}>
                生产计划员
              </button>
              <button type="button" class="btn btn-sm btn-secondary" @click=${() => this.quickLogin('foreman')}>
                车间主任
              </button>
              <button type="button" class="btn btn-sm btn-secondary" @click=${() => this.quickLogin('manager')}>
                厂务经理
              </button>
            </div>
          </div>
        </div>
      </div>
    `;
  }
}
