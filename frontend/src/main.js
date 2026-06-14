import { LitElement, html, css } from 'lit';
import { api, ROLES, STATUS_MAP } from './api.js';
import './components/app-root.js';
import './components/header-bar.js';
import './components/statistics-panel.js';
import './components/transfer-list.js';
import './components/transfer-detail.js';
import './components/batch-import.js';
import './components/batch-results.js';
import './components/role-switcher.js';
import './components/filter-panel.js';
import './components/process-dialog.js';
import './components/return-dialog.js';
import './components/audit-trail.js';

class AppRoot extends LitElement {
  static styles = css`
    :host {
      display: block;
      min-height: 100vh;
    }
    .app-container {
      max-width: 1600px;
      margin: 0 auto;
      padding: 0 24px 24px;
    }
    .main-content {
      display: grid;
      grid-template-columns: 1fr 500px;
      gap: 16px;
      margin-top: 16px;
    }
    @media (max-width: 1200px) {
      .main-content {
        grid-template-columns: 1fr;
      }
    }
    .list-section {
      background: #fff;
      border-radius: 8px;
      padding: 16px;
      min-height: 600px;
    }
    .detail-section {
      background: #fff;
      border-radius: 8px;
      padding: 16px;
      min-height: 600px;
      position: sticky;
      top: 16px;
    }
    .section-title {
      font-size: 16px;
      font-weight: 600;
      margin-bottom: 16px;
      color: #262626;
      display: flex;
      align-items: center;
      justify-content: space-between;
    }
    .tabs {
      display: flex;
      gap: 8px;
      margin-bottom: 16px;
      border-bottom: 1px solid #f0f0f0;
    }
    .tab {
      padding: 8px 16px;
      cursor: pointer;
      border-bottom: 2px solid transparent;
      color: #595959;
      font-size: 14px;
      transition: all 0.2s;
    }
    .tab:hover {
      color: #1890ff;
    }
    .tab.active {
      color: #1890ff;
      border-bottom-color: #1890ff;
      font-weight: 500;
    }
    .empty-state {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      padding: 80px 20px;
      color: #8c8c8c;
    }
    .empty-state svg {
      width: 80px;
      height: 80px;
      margin-bottom: 16px;
      opacity: 0.5;
    }
  `;

  static properties = {
    currentView: { type: String },
    selectedTransfer: { type: Object },
    statistics: { type: Object },
    currentUser: { type: Object },
    refreshKey: { type: Number },
  };

  constructor() {
    super();
    this.currentView = 'list';
    this.selectedTransfer = null;
    this.statistics = null;
    this.currentUser = api.getCurrentUser();
    this.refreshKey = 0;
  }

  firstUpdated() {
    this.loadStatistics();
  }

  async loadStatistics() {
    try {
      this.statistics = await api.getStatistics();
    } catch (error) {
      console.error('加载统计数据失败:', error);
    }
  }

  handleRoleChange(e) {
    this.currentUser = e.detail;
    api.setCurrentUser(e.detail);
    this.refreshKey++;
    this.loadStatistics();
  }

  handleSelectTransfer(e) {
    this.selectedTransfer = e.detail;
  }

  async handleSelectTransferById(e) {
    const id = e.detail?.id || e.detail;
    if (!id) return;
    try {
      this.selectedTransfer = await api.getTransfer(id);
    } catch (error) {
      console.error('加载异动详情失败:', error);
    }
  }

  handleCloseDetail() {
    this.selectedTransfer = null;
  }

  handleRefresh() {
    this.refreshKey++;
    this.loadStatistics();
    if (this.selectedTransfer) {
      this.reloadSelectedTransfer();
    }
  }

  async reloadSelectedTransfer() {
    if (this.selectedTransfer) {
      try {
        this.selectedTransfer = await api.getTransfer(this.selectedTransfer.id);
      } catch (error) {
        console.error('刷新详情失败:', error);
      }
    }
  }

  handleProcessSuccess() {
    this.handleRefresh();
  }

  async handleBatchProcess(e) {
    const ids = e.detail?.ids || [];
    if (ids.length === 0) return;

    const role = this.currentUser?.role;
    let budgetCheckResult = '';
    let salaryAdjustmentRemark = '';
    let confirmationRemark = '';

    if (role === 'compensation') {
      budgetCheckResult = prompt('请输入预算校验结果（预算内/预算外-已审批/预算外-待审批）：', '预算内');
      if (!budgetCheckResult) return;
      salaryAdjustmentRemark = prompt('请输入薪酬调整说明：', '按标准薪酬体系调整');
      if (!salaryAdjustmentRemark) return;
    }

    if (role === 'hrbp') {
      confirmationRemark = prompt('请输入生效确认备注：', '确认无误，同步生效');
    }

    const remark = prompt(`请输入批量处理备注（共 ${ids.length} 条）：`, '批量处理');
    if (remark === null) return;

    try {
      const result = await api.batchProcess({
        transferIDs: ids,
        budgetCheckResult,
        salaryAdjustmentRemark,
        confirmationRemark,
        remark,
      });
      alert(`批量处理完成！成功：${result.successCount} 条，失败：${result.failCount} 条`);
      this.handleRefresh();
    } catch (error) {
      alert('批量处理失败：' + (error.message || '未知错误'));
    }
  }

  render() {
    return html`
      <div class="app-container">
        <header-bar
          .currentUser=${this.currentUser}
          .statistics=${this.statistics}
          @role-change=${this.handleRoleChange}
          @refresh=${this.handleRefresh}
        ></header-bar>

        <statistics-panel
          .statistics=${this.statistics}
          .currentUser=${this.currentUser}
          key="stats-${this.refreshKey}"
        ></statistics-panel>

        <div class="main-content">
          <div class="list-section">
            <div class="section-title">
              <span>异动申请列表</span>
              <div style="display: flex; gap: 8px;">
                <role-switcher
                  .currentUser=${this.currentUser}
                  @role-change=${this.handleRoleChange}
                ></role-switcher>
              </div>
            </div>

            <div class="tabs">
              <div
                class="tab ${this.currentView === 'list' ? 'active' : ''}"
                @click=${() => (this.currentView = 'list')}
              >
                申请列表
              </div>
              <div
                class="tab ${this.currentView === 'batch' ? 'active' : ''}"
                @click=${() => (this.currentView = 'batch')}
              >
                批量导入
              </div>
              <div
                class="tab ${this.currentView === 'batchResults' ? 'active' : ''}"
                @click=${() => (this.currentView = 'batchResults')}
              >
                批量结果
              </div>
            </div>

            ${this.currentView === 'list'
              ? html`
                  <transfer-list
                    .currentUser=${this.currentUser}
                    .selectedId=${this.selectedTransfer?.id}
                    @select=${this.handleSelectTransfer}
                    @batch-process=${this.handleBatchProcess}
                    @refresh=${this.handleRefresh}
                    key="list-${this.refreshKey}"
                  ></transfer-list>
                `
              : ''}
            ${this.currentView === 'batch'
              ? html`
                  <batch-import
                    .currentUser=${this.currentUser}
                    @import-success=${this.handleRefresh}
                    @view-results=${(e) => {
                      this.currentView = 'batchResults';
                      this._lastBatchId = e.detail.batchId;
                    }}
                  ></batch-import>
                `
              : ''}
            ${this.currentView === 'batchResults'
              ? html`
                  <batch-results
                    .currentUser=${this.currentUser}
                    .initialBatchId=${this._lastBatchId}
                    @refresh=${this.handleRefresh}
                    @select-transfer=${this.handleSelectTransferById}
                  ></batch-results>
                `
              : ''}
          </div>

          <div class="detail-section">
            ${this.selectedTransfer
              ? html`
                  <transfer-detail
                    .transfer=${this.selectedTransfer}
                    .currentUser=${this.currentUser}
                    @close=${this.handleCloseDetail}
                    @refresh=${this.handleRefresh}
                    @process-success=${this.handleProcessSuccess}
                  ></transfer-detail>
                `
              : html`
                  <div class="empty-state">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
                      <polyline points="14 2 14 8 20 8"></polyline>
                      <line x1="9" y1="13" x2="15" y2="13"></line>
                      <line x1="9" y1="17" x2="15" y2="17"></line>
                    </svg>
                    <p>请从左侧列表选择一条异动申请查看详情</p>
                  </div>
                `}
          </div>
        </div>
      </div>
    `;
  }
}

customElements.define('app-root', AppRoot);
