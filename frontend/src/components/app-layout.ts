import { LitElement, html, css } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { authStore } from '../stores/authStore';
import './app-header';
import type { UserRole } from '../types';

@customElement('app-layout')
export class AppLayout extends LitElement {
  @state()
  private activeMenu = 'register';

  @state()
  private menus: { key: string; label: string; icon: string }[] = [];

  private unsubscribe?: () => void;

  static override styles = css`
    .layout {
      display: flex;
      flex-direction: column;
      height: 100vh;
      overflow: hidden;
    }

    .main-container {
      display: flex;
      flex: 1;
      overflow: hidden;
    }

    .sidebar {
      width: 220px;
      background: #001529;
      color: #fff;
      display: flex;
      flex-direction: column;
      flex-shrink: 0;
    }

    .sidebar-header {
      padding: 20px 16px;
      border-bottom: 1px solid #1f1f1f;
    }

    .sidebar-title {
      font-size: 14px;
      color: #8c8c8c;
      margin-bottom: 8px;
    }

    .sidebar-role {
      font-size: 16px;
      font-weight: 600;
      color: #fff;
    }

    .menu-list {
      flex: 1;
      padding: 16px 0;
      overflow-y: auto;
    }

    .menu-item {
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 12px 24px;
      cursor: pointer;
      transition: all 0.3s;
      color: rgba(255, 255, 255, 0.65);
      border-left: 3px solid transparent;
    }

    .menu-item:hover {
      background: #1890ff;
      color: #fff;
    }

    .menu-item.active {
      background: #1890ff;
      color: #fff;
      border-left-color: #fff;
    }

    .menu-icon {
      font-size: 18px;
    }

    .menu-label {
      font-size: 14px;
    }

    .content-area {
      flex: 1;
      overflow: auto;
      background: #f5f5f5;
    }

    .page-content {
      padding: 24px;
    }

    .page-header {
      background: #fff;
      padding: 16px 24px;
      border-bottom: 1px solid #f0f0f0;
      margin-bottom: 24px;
      border-radius: 8px;
    }

    .page-title {
      font-size: 20px;
      font-weight: 600;
      color: #262626;
      margin: 0;
    }

    .page-desc {
      font-size: 14px;
      color: #8c8c8c;
      margin-top: 4px;
    }

    .content-card {
      background: #fff;
      border-radius: 8px;
      padding: 24px;
      box-shadow: 0 2px 8px rgba(0, 0, 0, 0.06);
    }

    .welcome-section {
      text-align: center;
      padding: 60px 20px;
    }

    .welcome-icon {
      font-size: 80px;
      margin-bottom: 24px;
    }

    .welcome-title {
      font-size: 28px;
      font-weight: 600;
      color: #262626;
      margin-bottom: 12px;
    }

    .welcome-desc {
      font-size: 16px;
      color: #8c8c8c;
    }

    .stats-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
      gap: 20px;
      margin-top: 40px;
    }

    .stat-card {
      background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
      color: #fff;
      padding: 24px;
      border-radius: 8px;
      text-align: center;
    }

    .stat-card:nth-child(2) {
      background: linear-gradient(135deg, #f093fb 0%, #f5576c 100%);
    }

    .stat-card:nth-child(3) {
      background: linear-gradient(135deg, #4facfe 0%, #00f2fe 100%);
    }

    .stat-card:nth-child(4) {
      background: linear-gradient(135deg, #43e97b 0%, #38f9d7 100%);
    }

    .stat-number {
      font-size: 32px;
      font-weight: 700;
      margin-bottom: 8px;
    }

    .stat-label {
      font-size: 14px;
      opacity: 0.9;
    }
  `;

  override connectedCallback() {
    super.connectedCallback();
    this.menus = authStore.getMenuByRole();
    this.unsubscribe = authStore.subscribe(() => {
      this.menus = authStore.getMenuByRole();
    });
  }

  override disconnectedCallback() {
    super.disconnectedCallback();
    if (this.unsubscribe) {
      this.unsubscribe();
    }
  }

  private handleMenuClick(key: string) {
    this.activeMenu = key;
  }

  private getPageTitle(): string {
    const menu = this.menus.find((m) => m.key === this.activeMenu);
    return menu?.label || '养殖巡检管理系统';
  }

  private getPageDesc(): string {
    const descMap: Record<string, string> = {
      register: '创建和管理养殖巡检单，记录巡检数据',
      verify: '核验巡检单数据，确保信息真实有效',
      review: '复核巡检单并完成归档',
    };
    return descMap[this.activeMenu] || '';
  }

  override render() {
    const user = authStore.getCurrentUser();
    const role = user?.role as UserRole;

    return html`
      <div class="layout">
        <app-header></app-header>
        <div class="main-container">
          <aside class="sidebar">
            <div class="sidebar-header">
              <div class="sidebar-title">当前角色</div>
              <div class="sidebar-role">${role || '-'}</div>
            </div>
            <nav class="menu-list">
              ${this.menus.map(
                (menu) => html`
                  <div
                    class="menu-item ${this.activeMenu === menu.key ? 'active' : ''}"
                    @click="${() => this.handleMenuClick(menu.key)}"
                  >
                    <span class="menu-icon">${menu.icon}</span>
                    <span class="menu-label">${menu.label}</span>
                  </div>
                `
              )}
            </nav>
          </aside>
          <main class="content-area">
            <div class="page-content">
              <div class="page-header">
                <h1 class="page-title">${this.getPageTitle()}</h1>
                <p class="page-desc">${this.getPageDesc()}</p>
              </div>
              <div class="content-card">
                <div class="welcome-section">
                  <div class="welcome-icon">🐄</div>
                  <div class="welcome-title">欢迎使用养殖巡检管理系统</div>
                  <div class="welcome-desc">
                    当前登录用户：${user?.real_name || '-'}（${role || '-'}）
                  </div>
                  <div class="stats-grid">
                    <div class="stat-card">
                      <div class="stat-number">--</div>
                      <div class="stat-label">待处理</div>
                    </div>
                    <div class="stat-card">
                      <div class="stat-number">--</div>
                      <div class="stat-label">处理中</div>
                    </div>
                    <div class="stat-card">
                      <div class="stat-number">--</div>
                      <div class="stat-label">已完成</div>
                    </div>
                    <div class="stat-card">
                      <div class="stat-number">--</div>
                      <div class="stat-label">已归档</div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </main>
        </div>
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'app-layout': AppLayout;
  }
}
