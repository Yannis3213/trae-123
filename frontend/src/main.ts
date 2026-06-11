import { LitElement, html, css } from 'lit';
import { customElement, state, provide } from 'lit/decorators.js';
import { createStore, storeContext } from './utils/store';
import type { Store } from './utils/store';
import './pages/login-page';
import './pages/registration-page';
import './pages/verification-page';
import './pages/review-page';
import './pages/detail-page';

@customElement('app-root')
export class AppRoot extends LitElement {
  @provide({ context: storeContext })
  store: Store = createStore();

  @state()
  private currentRoute = '';

  @state()
  private detailId = '';

  static override styles = css`
    :host {
      display: block;
      min-height: 100vh;
    }
    .app-layout {
      display: flex;
      min-height: 100vh;
    }
    .sidebar {
      width: 220px;
      background: #304156;
      color: #fff;
      flex-shrink: 0;
    }
    .logo {
      height: 60px;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 18px;
      font-weight: 600;
      background: #2b2f3a;
      border-bottom: 1px solid #1f2d3d;
    }
    .nav-menu {
      padding: 16px 0;
    }
    .nav-item {
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 14px 24px;
      cursor: pointer;
      transition: all 0.3s;
      color: #bfcbd9;
      font-size: 14px;
    }
    .nav-item:hover {
      background: #263445;
      color: #fff;
    }
    .nav-item.active {
      background: #409eff;
      color: #fff;
    }
    .nav-icon {
      width: 18px;
      text-align: center;
    }
    .main-content {
      flex: 1;
      display: flex;
      flex-direction: column;
      overflow: hidden;
    }
    .header {
      height: 60px;
      background: #fff;
      box-shadow: 0 1px 4px rgba(0, 21, 41, 0.08);
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 0 24px;
    }
    .header-title {
      font-size: 16px;
      font-weight: 500;
      color: #303133;
    }
    .user-info {
      display: flex;
      align-items: center;
      gap: 12px;
    }
    .user-name {
      font-size: 14px;
      color: #606266;
    }
    .user-role {
      font-size: 12px;
      color: #909399;
      padding: 2px 8px;
      background: #f0f2f5;
      border-radius: 10px;
    }
    .logout-btn {
      padding: 6px 12px;
      border: 1px solid #dcdfe6;
      background: #fff;
      border-radius: 4px;
      cursor: pointer;
      font-size: 13px;
      color: #606266;
      transition: all 0.3s;
    }
    .logout-btn:hover {
      border-color: #f56c6c;
      color: #f56c6c;
    }
    .page-content {
      flex: 1;
      overflow: auto;
      background: #f0f2f5;
    }
  `;

  private roleLabels: Record<string, string> = {
    '饲养员': '饲养员',
    '兽医主管': '兽医主管',
    '场长': '场长',
  };

  override firstUpdated() {
    this.handleRouteChange();
    window.addEventListener('hashchange', () => this.handleRouteChange());
  }

  private handleRouteChange() {
    const hash = window.location.hash || '#/login';
    this.store.setState({ currentRoute: hash });
    this.currentRoute = hash;

    const detailMatch = hash.match(/#\/detail\/(.+)/);
    if (detailMatch) {
      this.detailId = detailMatch[1];
    } else {
      this.detailId = '';
    }

    const state = this.store.getState();
    if (!state.token && hash !== '#/login') {
      window.location.hash = '#/login';
    }
  }

  override render() {
    const state = this.store.getState();

    if (!state.token || this.currentRoute === '#/login') {
      return html`<login-page></login-page>`;
    }

    return html`
      <div class="app-layout">
        <div class="sidebar">
          <div class="logo">养殖巡检系统</div>
          <nav class="nav-menu">
            ${this.getNavItems().map(
              (item) => html`
                <div
                  class="nav-item ${this.isActive(item.route) ? 'active' : ''}"
                  @click="${() => this.store.navigate(item.route)}"
                >
                  <span class="nav-icon">${item.icon}</span>
                  <span>${item.label}</span>
                </div>
              `
            )}
          </nav>
        </div>
        <div class="main-content">
          <div class="header">
            <div class="header-title">${this.getPageTitle()}</div>
            <div class="user-info">
              <span class="user-name">${state.user?.realName}</span>
              <span class="user-role">
                ${this.roleLabels[state.user?.role || '']}
              </span>
              <button class="logout-btn" @click="${this.handleLogout}">
                退出登录
              </button>
            </div>
          </div>
          <div class="page-content">
            ${this.renderPage()}
          </div>
        </div>
      </div>
    `;
  }

  private getNavItems() {
    const state = this.store.getState();
    const role = state.user?.role;

    const items: { route: string; label: string; icon: string }[] = [];

    if (role === '饲养员' || role === '兽医主管' || role === '场长') {
      items.push({ route: '#/registration', label: '养殖巡检单登记', icon: '📝' });
    }
    if (role === '兽医主管' || role === '场长') {
      items.push({ route: '#/verification', label: '过程核验', icon: '🔍' });
    }
    if (role === '场长') {
      items.push({ route: '#/review', label: '复核归档', icon: '📋' });
    }

    return items;
  }

  private isActive(route: string) {
    if (this.currentRoute.startsWith('#/detail/')) {
      return false;
    }
    return this.currentRoute === route;
  }

  private getPageTitle() {
    if (this.currentRoute === '#/registration') return '养殖巡检单登记';
    if (this.currentRoute === '#/verification') return '过程核验';
    if (this.currentRoute === '#/review') return '复核归档';
    if (this.currentRoute.startsWith('#/detail/')) return '巡检单详情';
    return '';
  }

  private renderPage() {
    if (this.currentRoute === '#/registration') {
      return html`<registration-page></registration-page>`;
    }
    if (this.currentRoute === '#/verification') {
      return html`<verification-page></verification-page>`;
    }
    if (this.currentRoute === '#/review') {
      return html`<review-page></review-page>`;
    }
    if (this.currentRoute.startsWith('#/detail/')) {
      return html`<detail-page .id="${this.detailId}"></detail-page>`;
    }
    return html`<div style="padding: 40px; text-align: center;">页面不存在</div>`;
  }

  private handleLogout() {
    this.store.logout();
    window.location.hash = '#/login';
  }
}
