import { LitElement, html, css } from 'lit'
import { api } from '../api.js'

class DashboardPage extends LitElement {
  static properties = {
    user: { type: Object },
    statistics: { type: Object },
    loading: { type: Boolean },
    queueResult: { type: Object }
  }

  static styles = css`
    .page-title {
      font-size: 24px;
      font-weight: 600;
      margin-bottom: 24px;
      color: #333;
    }
    .stats-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
      gap: 16px;
      margin-bottom: 24px;
    }
    .stat-card {
      background: white;
      padding: 20px;
      border-radius: 10px;
      box-shadow: 0 2px 8px rgba(0,0,0,0.08);
    }
    .stat-label {
      font-size: 13px;
      color: #888;
      margin-bottom: 8px;
    }
    .stat-value {
      font-size: 28px;
      font-weight: 600;
      color: #333;
    }
    .stat-card.warning .stat-value {
      color: #faad14;
    }
    .stat-card.danger .stat-value {
      color: #ff4d4f;
    }
    .stat-card.success .stat-value {
      color: #52c41a;
    }
    .action-section {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
      gap: 16px;
      margin-bottom: 24px;
    }
    .action-card {
      background: white;
      padding: 24px;
      border-radius: 10px;
      box-shadow: 0 2px 8px rgba(0,0,0,0.08);
      cursor: pointer;
      transition: transform 0.2s, box-shadow 0.2s;
    }
    .action-card:hover {
      transform: translateY(-2px);
      box-shadow: 0 4px 16px rgba(0,0,0,0.12);
    }
    .action-card.disabled {
      opacity: 0.5;
      cursor: not-allowed;
    }
    .action-icon {
      font-size: 32px;
      margin-bottom: 12px;
    }
    .action-title {
      font-size: 16px;
      font-weight: 600;
      margin-bottom: 6px;
      color: #333;
    }
    .action-desc {
      font-size: 13px;
      color: #888;
      line-height: 1.5;
    }
    .queue-result {
      background: white;
      padding: 20px;
      border-radius: 10px;
      box-shadow: 0 2px 8px rgba(0,0,0,0.08);
      margin-top: 20px;
    }
    .queue-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 16px;
    }
    .queue-title {
      font-size: 16px;
      font-weight: 600;
    }
    .btn {
      padding: 8px 16px;
      border: none;
      border-radius: 6px;
      cursor: pointer;
      font-size: 14px;
      transition: all 0.2s;
    }
    .btn-primary {
      background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
      color: white;
    }
    .btn-primary:hover {
      opacity: 0.9;
    }
    .btn:disabled {
      opacity: 0.6;
      cursor: not-allowed;
    }
    .queue-summary {
      display: flex;
      gap: 24px;
      margin-bottom: 16px;
      padding-bottom: 16px;
      border-bottom: 1px solid #eee;
    }
    .queue-summary-item {
      display: flex;
      flex-direction: column;
    }
    .queue-summary-label {
      font-size: 12px;
      color: #888;
    }
    .queue-summary-value {
      font-size: 18px;
      font-weight: 600;
    }
    .queue-list {
      max-height: 300px;
      overflow-y: auto;
    }
    .queue-item {
      padding: 12px;
      border-radius: 6px;
      margin-bottom: 8px;
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    .queue-item.has-issues {
      background: #fff2f0;
      border-left: 3px solid #ff4d4f;
    }
    .queue-item.overdue {
      background: #fffbe6;
      border-left: 3px solid #faad14;
    }
    .queue-item.ok {
      background: #f6ffed;
      border-left: 3px solid #52c41a;
    }
    .queue-item-info {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .queue-item-no {
      font-weight: 500;
    }
    .queue-item-issues {
      font-size: 12px;
      color: #ff4d4f;
    }
    .queue-item-status {
      font-size: 12px;
      padding: 2px 8px;
      border-radius: 10px;
      background: #e6f7ff;
      color: #1890ff;
    }
    .view-link {
      color: #667eea;
      cursor: pointer;
      font-size: 13px;
    }
    .view-link:hover {
      text-decoration: underline;
    }
  `

  constructor() {
    super()
    this.statistics = null
    this.loading = true
    this.queueResult = null
  }

  firstUpdated() {
    this.loadData()
  }

  async loadData() {
    this.loading = true
    try {
      this.statistics = await api.getStatistics()
    } catch (e) {
      console.error('Failed to load statistics:', e)
    } finally {
      this.loading = false
    }
  }

  async refreshQueue() {
    try {
      this.queueResult = await api.refreshQueue()
    } catch (e) {
      alert(e.message)
    }
  }

  navigate(page, params) {
    window.dispatchEvent(new CustomEvent('navigate', { detail: { page, params } }))
  }

  canAccessModule(module) {
    if (!this.user) return false
    const role = this.user.role
    if (role === 'admin') return true
    const permissions = {
      'transfer-docs': ['车源顾问'],
      'correction': ['评估师'],
      'completion': ['门店经理'],
      'batch-import': ['车源顾问']
    }
    return permissions[module]?.includes(role) || false
  }

  render() {
    return html`
      <h2 class="page-title">工作台</h2>

      <div class="stats-grid">
        <div class="stat-card">
          <div class="stat-label">过户申请总数</div>
          <div class="stat-value">${this.statistics?.total || 0}</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">待派发</div>
          <div class="stat-value">${this.statistics?.pending || 0}</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">处理中</div>
          <div class="stat-value">${this.statistics?.processing || 0}</div>
        </div>
        <div class="stat-card success">
          <div class="stat-label">已关闭</div>
          <div class="stat-value">${this.statistics?.closed || 0}</div>
        </div>
        <div class="stat-card danger">
          <div class="stat-label">已逾期</div>
          <div class="stat-value">${this.statistics?.overdue || 0}</div>
        </div>
        <div class="stat-card warning">
          <div class="stat-label">缺少过户资料</div>
          <div class="stat-value">${this.statistics?.missing_docs || 0}</div>
        </div>
        <div class="stat-card warning">
          <div class="stat-label">缺少材料补正</div>
          <div class="stat-value">${this.statistics?.missing_correction || 0}</div>
        </div>
        <div class="stat-card warning">
          <div class="stat-label">缺少办结回写</div>
          <div class="stat-value">${this.statistics?.missing_completion || 0}</div>
        </div>
      </div>

      <div class="action-section">
        <div 
          class="action-card ${!this.canAccessModule('transfer-docs') ? 'disabled' : ''}"
          @click="${() => this.canAccessModule('transfer-docs') && this.navigate('transfer-docs')}">
          <div class="action-icon">📄</div>
          <div class="action-title">过户资料</div>
          <div class="action-desc">上传和审核过户所需的基础资料，包括购车发票、行驶证等</div>
        </div>
        <div 
          class="action-card ${!this.canAccessModule('correction') ? 'disabled' : ''}"
          @click="${() => this.canAccessModule('correction') && this.navigate('correction')}">
          <div class="action-icon">✏️</div>
          <div class="action-title">材料补正</div>
          <div class="action-desc">处理材料补正请求，补充或修正缺失的证明文件</div>
        </div>
        <div 
          class="action-card ${!this.canAccessModule('completion') ? 'disabled' : ''}"
          @click="${() => this.canAccessModule('completion') && this.navigate('completion')}">
          <div class="action-icon">✅</div>
          <div class="action-title">办结回写</div>
          <div class="action-desc">完成最终审核，录入过户证书编号并归档</div>
        </div>
        <div 
          class="action-card"
          @click="${() => this.navigate('applications')}">
          <div class="action-icon">📋</div>
          <div class="action-title">过户申请列表</div>
          <div class="action-desc">查看所有过户申请，支持按状态、处理人等筛选</div>
        </div>
        ${this.canAccessModule('batch-import') ? html`
          <div 
            class="action-card"
            @click="${() => this.navigate('batch-import')}">
            <div class="action-icon">📥</div>
            <div class="action-title">批量导入</div>
            <div class="action-desc">从Excel或CSV批量导入过户申请数据</div>
          </div>
        ` : ''}
      </div>

      <div class="queue-result">
        <div class="queue-header">
          <div class="queue-title">🔄 队列刷新校验</div>
          <button class="btn btn-primary" @click="${this.refreshQueue}">
            ${this.queueResult ? '重新刷新' : '刷新队列'}
          </button>
        </div>

        ${this.queueResult ? html`
          <div class="queue-summary">
            <div class="queue-summary-item">
              <span class="queue-summary-label">检查总数</span>
              <span class="queue-summary-value">${this.queueResult.checked_count}</span>
            </div>
            <div class="queue-summary-item">
              <span class="queue-summary-label">存在问题</span>
              <span class="queue-summary-value" style="color: #ff4d4f;">${this.queueResult.has_issues_count}</span>
            </div>
            <div class="queue-summary-item">
              <span class="queue-summary-label">已逾期</span>
              <span class="queue-summary-value" style="color: #faad14;">${this.queueResult.overdue_count}</span>
            </div>
          </div>
          <div class="queue-list">
            ${this.queueResult.results.map(item => html`
              <div class="queue-item ${item.has_issues ? 'has-issues' : item.is_overdue ? 'overdue' : 'ok'}">
                <div class="queue-item-info">
                  <span class="queue-item-no">${item.application_no}</span>
                  <span class="queue-item-status">${item.status}</span>
                  ${item.has_issues ? html`
                    <span class="queue-item-issues">问题: ${item.issues.join(', ')}</span>
                  ` : ''}
                </div>
                <span class="view-link" @click="${() => this.navigate('detail', { id: item.application_id })}">
                  查看详情
                </span>
              </div>
            `)}
          </div>
        ` : html`
          <div style="color: #888; text-align: center; padding: 20px;">
            点击"刷新队列"按钮检查所有处理中申请的状态
          </div>
        `}
      </div>
    `
  }
}

customElements.define('dashboard-page', DashboardPage)
