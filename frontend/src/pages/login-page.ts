import { LitElement, html, css } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { api } from '../utils/api';
import type { User } from '../utils/types';
import { ROLE_LABELS } from '../utils/types';

@customElement('login-page')
export class LoginPage extends LitElement {
  @state() users: User[] = [];
  @state() loading: boolean = false;
  @state() error: string = '';

  static styles = css`
    :host {
      display: block;
    }
  `;

  async firstUpdated() {
    await this.loadUsers();
  }

  async loadUsers() {
    try {
      this.loading = true;
      this.users = await api.getUsers();
    } catch (e: any) {
      this.error = e.message;
    } finally {
      this.loading = false;
    }
  }

  async handleSelectUser(user: User) {
    try {
      this.loading = true;
      this.error = '';
      const result = await api.simulateUser(user.username);
      this.dispatchEvent(new CustomEvent('login', {
        detail: { user: result.user, token: result.token },
        bubbles: true,
        composed: true,
      }));
    } catch (e: any) {
      this.error = e.message;
    } finally {
      this.loading = false;
    }
  }

  render() {
    return html`
      <div class="login-page">
        <div class="login-card">
          <h1 class="login-title">✈️ 航空地服特殊服务单系统</h1>
          <p class="login-subtitle">批量导入后校验 - 请选择身份登录</p>

          ${this.error ? html`<div style="color: #dc2626; margin-bottom: 16px; font-size: 13px;">${this.error}</div>` : ''}

          <div class="user-select-list">
            ${this.loading
              ? html`<div style="text-align: center; padding: 20px; color: #6b7280;">加载中...</div>`
              : this.users.map(user => html`
                <div class="user-select-item" @click=${() => this.handleSelectUser(user)}>
                  <div class="user-select-name">${user.display_name}</div>
                  <div class="user-select-role">${ROLE_LABELS[user.role]} · 默认密码 123456</div>
                </div>
              `)
            }
          </div>

          <div style="margin-top: 20px; padding-top: 16px; border-top: 1px solid #e5e7eb;">
            <p style="font-size: 12px; color: #6b7280; line-height: 1.6;">
              <strong>演示说明：</strong><br>
              • 值机员：维护入口数据，执行补正操作<br>
              • 行李主管：核对过程，执行办理操作<br>
              • 站点经理：确认结果，执行复核操作
            </p>
          </div>
        </div>
      </div>
    `;
  }
}
