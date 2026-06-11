import { LitElement, html, css } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { authStore } from '../stores/authStore';
import { getRoleColor } from '../utils/format';
import type { User } from '../types';

@customElement('app-header')
export class AppHeader extends LitElement {
  @state()
  private currentUser: User | null = null;

  private unsubscribe?: () => void;

  static override styles = css`
    .header {
      height: 60px;
      background: #fff;
      border-bottom: 1px solid #f0f0f0;
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 0 24px;
      box-shadow: 0 2px 8px rgba(0, 0, 0, 0.06);
    }

    .header-left {
      display: flex;
      align-items: center;
      gap: 12px;
    }

    .logo {
      font-size: 28px;
    }

    .system-title {
      font-size: 18px;
      font-weight: 600;
      color: #262626;
    }

    .header-right {
      display: flex;
      align-items: center;
      gap: 20px;
    }

    .user-info {
      display: flex;
      align-items: center;
      gap: 12px;
    }

    .user-avatar {
      width: 36px;
      height: 36px;
      border-radius: 50%;
      background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
      color: #fff;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 14px;
      font-weight: 600;
    }

    .user-details {
      display: flex;
      flex-direction: column;
      align-items: flex-end;
    }

    .user-name {
      font-size: 14px;
      font-weight: 500;
      color: #262626;
    }

    .user-role {
      font-size: 12px;
      padding: 2px 8px;
      border-radius: 4px;
      color: #fff;
      margin-top: 2px;
    }

    .logout-btn {
      display: flex;
      align-items: center;
      gap: 6px;
      padding: 8px 16px;
      background: #fff;
      border: 1px solid #d9d9d9;
      border-radius: 6px;
      font-size: 14px;
      color: #595959;
      transition: all 0.3s;
    }

    .logout-btn:hover {
      color: #f5222d;
      border-color: #ffccc7;
      background: #fff2f0;
    }
  `;

  override connectedCallback() {
    super.connectedCallback();
    this.currentUser = authStore.getCurrentUser();
    this.unsubscribe = authStore.subscribe(() => {
      this.currentUser = authStore.getCurrentUser();
    });
  }

  override disconnectedCallback() {
    super.disconnectedCallback();
    if (this.unsubscribe) {
      this.unsubscribe();
    }
  }

  private handleLogout() {
    if (confirm('确定要退出登录吗？')) {
      authStore.logout();
      window.location.href = '/login';
    }
  }

  override render() {
    const user = this.currentUser;
    const roleColor = user ? getRoleColor(user.role) : '#909399';

    return html`
      <header class="header">
        <div class="header-left">
          <span class="logo">🐄</span>
          <span class="system-title">养殖巡检管理系统</span>
        </div>
        <div class="header-right">
          ${user
            ? html`
                <div class="user-info">
                  <div class="user-details">
                    <span class="user-name">${user.real_name}</span>
                    <span class="user-role" style="background: ${roleColor}">${user.role}</span>
                  </div>
                  <div class="user-avatar">${user.real_name.charAt(0)}</div>
                </div>
                <button class="logout-btn" @click="${this.handleLogout}">
                  <span>🚪</span>
                  <span>退出登录</span>
                </button>
              `
            : ''}
        </div>
      </header>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'app-header': AppHeader;
  }
}
