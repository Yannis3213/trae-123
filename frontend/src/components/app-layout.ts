import { html, css, LitElement } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { authStore } from '../store/auth';
import { getRoleText, getBusinessLineText } from '../utils/format';
import './report-list';
import './report-detail';
import './report-form';
import '../styles/global.css';

type Page = 'list' | 'detail' | 'create' | 'edit';
type BusinessLine = 'registration' | 'verification' | 'archiving' | 'all';

@customElement('app-layout')
export class AppLayout extends LitElement {
  @state()
  private currentPage: Page = 'list';

  @state()
  private selectedReportId: number | null = null;

  @state()
  private activeBusinessLine: BusinessLine = 'registration';

  static styles = css`
    .app {
      display: flex;
      min-height: 100vh;
    }

    .sidebar {
      width: 240px;
      background: #001529;
      color: #fff;
      display: flex;
      flex-direction: column;
      flex-shrink: 0;
    }

    .logo {
      padding: 20px;
      font-size: 16px;
      font-weight: 600;
      text-align: center;
      border-bottom: 1px solid rgba(255, 255, 255, 0.1);
    }

    .nav-menu {
      flex: 1;
      padding: 12px 0;
    }

    .nav-item {
      padding: 12px 24px;
      cursor: pointer;
      font-size: 14px;
      transition: background 0.2s;
      display: flex;
      align-items: center;
      gap: 10px;
    }

    .nav-item:hover {
      background: rgba(255, 255, 255, 0.1);
    }

    .nav-item.active {
      background: #1890ff;
    }

    .nav-icon {
      width: 16px;
      height: 16px;
    }

    .main {
      flex: 1;
      display: flex;
      flex-direction: column;
      overflow: hidden;
    }

    .header {
      height: 56px;
      background: #fff;
      border-bottom: 1px solid #f0f0f0;
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 0 24px;
    }

    .header-title {
      font-size: 18px;
      font-weight: 600;
      color: #1a1a1a;
    }

    .user-info {
      display: flex;
      align-items: center;
      gap: 12px;
    }

    .user-name {
      font-size: 14px;
      color: #333;
    }

    .user-role {
      font-size: 12px;
      color: #1890ff;
      background: #e6f7ff;
      padding: 2px 8px;
      border-radius: 4px;
    }

    .logout-btn {
      padding: 6px 12px;
      font-size: 13px;
      color: #666;
      background: #f5f5f5;
      border: 1px solid #d9d9d9;
      border-radius: 4px;
      cursor: pointer;
    }

    .logout-btn:hover {
      color: #ff4d4f;
      border-color: #ff4d4f;
      background: #fff1f0;
    }

    .content {
      flex: 1;
      padding: 24px;
      overflow-y: auto;
      background: #f5f7fa;
    }
  `;

  connectedCallback() {
    super.connectedCallback();
    const bl = authStore.getBusinessLine() as BusinessLine;
    this.activeBusinessLine = bl;
  }

  private getBusinessLines(): { key: BusinessLine; label: string; icon: string }[] {
    const role = authStore.getRole();
    if (role === 'chief_representative') {
      return [
        { key: 'all', label: '全部业务', icon: '📊' },
        { key: 'registration', label: '进度报告登记', icon: '📝' },
        { key: 'verification', label: '过程核验', icon: '🔍' },
        { key: 'archiving', label: '复核归档', icon: '📦' },
      ];
    }
    const line = authStore.getBusinessLine() as BusinessLine;
    const labels: Record<BusinessLine, string> = {
      registration: '进度报告登记',
      verification: '过程核验',
      archiving: '复核归档',
      all: '全部业务',
    };
    const icons: Record<BusinessLine, string> = {
      registration: '📝',
      verification: '🔍',
      archiving: '📦',
      all: '📊',
    };
    return [{ key: line, label: labels[line], icon: icons[line] }];
  }

  private handleNavClick(key: BusinessLine) {
    this.activeBusinessLine = key;
    this.currentPage = 'list';
    this.selectedReportId = null;
  }

  private handleViewDetail(id: number) {
    this.selectedReportId = id;
    this.currentPage = 'detail';
  }

  private handleBackToList() {
    this.currentPage = 'list';
    this.selectedReportId = null;
  }

  private handleCreate() {
    this.currentPage = 'create';
    this.selectedReportId = null;
  }

  private handleEdit(id: number) {
    this.selectedReportId = id;
    this.currentPage = 'edit';
  }

  private handleFormSaved() {
    this.currentPage = 'list';
    this.selectedReportId = null;
  }

  private handleLogout() {
    authStore.logout();
  }

  render() {
    const user = authStore.getUser();
    const businessLines = this.getBusinessLines();

    return html`
      <div class="app">
        <aside class="sidebar">
          <div class="logo">工程监理系统</div>
          <nav class="nav-menu">
            ${businessLines.map(
              (item) => html`
                <div
                  class="nav-item ${this.activeBusinessLine === item.key &&
                  this.currentPage === 'list'
                    ? 'active'
                    : ''}"
                  @click=${() => this.handleNavClick(item.key)}
                >
                  <span>${item.icon}</span>
                  <span>${item.label}</span>
                </div>
              `
            )}
          </nav>
        </aside>

        <div class="main">
          <header class="header">
            <div class="header-title">
              ${getBusinessLineText(this.activeBusinessLine)}
              ${this.currentPage === 'detail' ? ' / 详情' : ''}
              ${this.currentPage === 'create' ? ' / 新建' : ''}
              ${this.currentPage === 'edit' ? ' / 编辑' : ''}
            </div>
            <div class="user-info">
              <span class="user-name">${user?.full_name}</span>
              <span class="user-role">${getRoleText(user?.role || '')}</span>
              <button class="logout-btn" @click=${this.handleLogout}>退出</button>
            </div>
          </header>

          <main class="content">
            ${this.currentPage === 'list'
              ? html`
                  <report-list
                    .businessLine=${this.activeBusinessLine}
                    @view-detail=${(e: CustomEvent) =>
                      this.handleViewDetail(e.detail.id)}
                    @create-report=${this.handleCreate}
                    @edit-report=${(e: CustomEvent) =>
                      this.handleEdit(e.detail.id)}
                  ></report-list>
                `
              : ''}
            ${this.currentPage === 'detail' && this.selectedReportId
              ? html`
                  <report-detail
                    .reportId=${this.selectedReportId}
                    @back=${this.handleBackToList}
                    @edit-report=${(e: CustomEvent) =>
                      this.handleEdit(e.detail.id)}
                    @status-changed=${this.handleBackToList}
                  ></report-detail>
                `
              : ''}
            ${this.currentPage === 'create'
              ? html`
                  <report-form
                    mode="create"
                    @saved=${this.handleFormSaved}
                    @cancel=${this.handleBackToList}
                  ></report-form>
                `
              : ''}
            ${this.currentPage === 'edit' && this.selectedReportId
              ? html`
                  <report-form
                    mode="edit"
                    .reportId=${this.selectedReportId}
                    @saved=${this.handleFormSaved}
                    @cancel=${this.handleBackToList}
                  ></report-form>
                `
              : ''}
          </main>
        </div>
      </div>
    `;
  }
}
