import { LitElement, html, css } from 'lit';

export class HomePage extends LitElement {
  static get properties() {
    return {
      currentUser: { type: Object },
      orders: { type: Array },
      stats: { type: Object },
      activeTab: { type: String },
      loading: { type: Boolean },
      showTimeoutDialog: { type: Boolean },
      timeoutOrder: { type: Object },
      timeoutDisposal: { type: String },
    };
  }

  constructor() {
    super();
    this.orders = [];
    this.stats = {};
    this.activeTab = 'all';
    this.loading = true;
    this.showTimeoutDialog = false;
    this.timeoutOrder = null;
    this.timeoutDisposal = '';
  }

  static get styles() {
    return css`
      :host { display: block; }
      .node-tag {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        padding: 2px 8px;
        border-radius: 10px;
        font-size: 12px;
        background: #ecf5ff;
        color: #409eff;
      }
      .node-tag.booking { background: #f0f9eb; color: #67c23a; }
      .node-tag.verification { background: #fdf6ec; color: #e6a23c; }
      .node-tag.feedback { background: #f0f5ff; color: #909399; }
      .node-tag.completed { background: #f0f9eb; color: #67c23a; }
      .responsible-cell { display: flex; flex-direction: column; gap: 2px; }
      .responsible-name { font-weight: 500; color: #303133; }
      .responsible-reason { font-size: 12px; color: #909399; }
      .audit-remark-cell {
        max-width: 200px;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        font-size: 12px;
        color: #e6a23c;
      }
      .timeout-action {
        background: #fdf6ec;
        color: #e6a23c;
        border: 1px solid #f5dab1;
        padding: 4px 12px;
        border-radius: 4px;
        cursor: pointer;
        font-size: 12px;
      }
      .timeout-action:hover { background: #faecd8; }
      .timeout-action.danger {
        background: #fef0f0;
        color: #f56c6c;
        border-color: #fbc4c4;
      }
      .timeout-action.danger:hover { background: #fde2e2; }
      .dialog-mask {
        position: fixed; top: 0; left: 0; right: 0; bottom: 0;
        background: rgba(0,0,0,0.5); display: flex; align-items: center;
        justify-content: center; z-index: 1000;
      }
      .dialog {
        background: #fff; border-radius: 8px; padding: 24px;
        min-width: 420px; max-width: 500px;
      }
      .dialog-title { font-size: 16px; font-weight: 600; margin-bottom: 16px; }
      .dialog-footer { display: flex; justify-content: flex-end; gap: 8px; margin-top: 20px; }
      .form-textarea {
        width: 100%; min-height: 80px; padding: 8px 12px; border: 1px solid #dcdfe6;
        border-radius: 4px; font-size: 14px; box-sizing: border-box; resize: vertical;
      }
      .form-textarea:focus { outline: none; border-color: #409eff; }
      .timeout-info {
        background: #fdf6ec; border: 1px solid #f5dab1; padding: 12px;
        border-radius: 4px; margin-bottom: 16px; font-size: 13px; color: #e6a23c;
      }
      .timeout-info.overdue {
        background: #fef0f0; border-color: #fbc4c4; color: #f56c6c;
      }
      .timeout-info p { margin: 4px 0; }
      .action-group { display: flex; gap: 6px; flex-wrap: wrap; }
      .link-btn {
        color: #409eff; background: none; border: none; cursor: pointer;
        padding: 4px 8px; font-size: 13px;
      }
      .link-btn:hover { color: #66b1ff; }
    `;
  }

  firstUpdated() { this.loadData(); }

  updated(changedProps) {
    if (changedProps.has('currentUser')) { this.loadData(); }
  }

  async loadData() {
    this.loading = true;
    try {
      const [statsRes, ordersRes] = await Promise.all([
        fetch('/api/course-orders/dashboard/stats'),
        fetch('/api/course-orders'),
      ]);
      this.stats = await statsRes.json();
      this.orders = await ordersRes.json();
    } catch (e) { console.error('加载数据失败', e); }
    this.loading = false;
  }

  async handleTabChange(tab) {
    this.activeTab = tab;
    this.loading = true;
    try {
      const statusMap = {
        all: undefined,
        pending_fix: 'pending_fix',
        reviewing: 'reviewing',
        completed: 'completed',
      };
      const url = `/api/course-orders${statusMap[tab] ? `?status=${statusMap[tab]}` : ''}`;
      const res = await fetch(url);
      this.orders = await res.json();
    } catch (e) { console.error('加载数据失败', e); }
    this.loading = false;
  }

  goToDetail(id) { window.location.hash = `#/detail/${id}`; }

  openTimeoutDialog(order) {
    this.timeoutOrder = order;
    this.timeoutDisposal = '';
    this.showTimeoutDialog = true;
  }

  closeTimeoutDialog() { this.showTimeoutDialog = false; this.timeoutOrder = null; }

  async handleTimeoutDisposal() {
    if (!this.timeoutDisposal.trim()) { alert('请填写处置措施'); return; }
    try {
      const res = await fetch(`/api/course-orders/${this.timeoutOrder.id}/handle-timeout`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          operatorId: this.currentUser?.id,
          disposal: this.timeoutDisposal,
        }),
      });
      if (res.ok) {
        alert('处置记录已保存');
        this.showTimeoutDialog = false;
        this.loadData();
      } else { const err = await res.json(); alert(err.message || '处置失败'); }
    } catch (e) { alert('操作失败'); }
  }

  canHandleTimeout(order) {
    if (!this.currentUser) return false;
    if (!['supervisor', 'manager'].includes(this.currentUser.role)) return false;
    return order.warningLevel === 'overdue' || order.warningLevel === 'warning';
  }

  render() {
    return html`
      <div class="page-header">
        <h1 class="page-title">私教课程单管理</h1>
        <div class="user-info">
          <span>当前用户：${this.currentUser?.name || '未登录'}</span>
        </div>
      </div>

      <div class="stats-grid">
        <div class="stat-card">
          <div class="stat-label">课程单总数</div>
          <div class="stat-value">${this.stats.total || 0}</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">待补正</div>
          <div class="stat-value warning">${this.stats.pending || 0}</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">复核中</div>
          <div class="stat-value">${this.stats.reviewing || 0}</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">已办结</div>
          <div class="stat-value success">${this.stats.completed || 0}</div>
        </div>
      </div>

      <div class="stats-grid" style="grid-template-columns: repeat(3, 1fr);">
        <div class="stat-card">
          <div class="stat-label">正常</div>
          <div class="stat-value success">${this.stats.normalCount || 0}</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">临期</div>
          <div class="stat-value warning">${this.stats.warningCount || 0}</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">逾期</div>
          <div class="stat-value danger">${this.stats.overdueCount || 0}</div>
        </div>
      </div>

      <div class="card">
        <div class="tabs">
          <div class="tab-item ${this.activeTab === 'all' ? 'active' : ''}" @click="${() => this.handleTabChange('all')}">全部</div>
          <div class="tab-item ${this.activeTab === 'pending_fix' ? 'active' : ''}" @click="${() => this.handleTabChange('pending_fix')}">待补正</div>
          <div class="tab-item ${this.activeTab === 'reviewing' ? 'active' : ''}" @click="${() => this.handleTabChange('reviewing')}">复核中</div>
          <div class="tab-item ${this.activeTab === 'completed' ? 'active' : ''}" @click="${() => this.handleTabChange('completed')}">办结</div>
        </div>

        ${this.loading
          ? html`<div class="empty">加载中...</div>`
          : this.orders.length === 0
          ? html`<div class="empty">暂无数据</div>`
          : html`
              <table class="table">
                <thead>
                  <tr>
                    <th>课程单号</th>
                    <th>会员姓名</th>
                    <th>当前节点</th>
                    <th>状态</th>
                    <th>预警级别</th>
                    <th>责任人</th>
                    <th>审计备注</th>
                    <th>截止日期</th>
                    <th>操作</th>
                  </tr>
                </thead>
                <tbody>
                  ${this.orders.map((order) => html`
                    <tr>
                      <td><code>${order.orderNo}</code></td>
                      <td>${order.memberName}</td>
                      <td><span class="node-tag ${order.currentNode}">${order.nodeLabel}</span></td>
                      <td>${this.getStatusTag(order.status)}</td>
                      <td>${this.getWarningTag(order.warningLevel, order.daysLeft)}</td>
                      <td>
                        <div class="responsible-cell">
                          <span class="responsible-name">${order.responsibleInfo?.name || '-'}</span>
                          <span class="responsible-reason">${order.responsibleInfo?.reason || ''}</span>
                        </div>
                      </td>
                      <td class="audit-remark-cell" title="${order.auditRemark || ''}">
                        ${order.auditRemark || '-'}
                      </td>
                      <td>${this.formatDate(order.deadline)}</td>
                      <td>
                        <div class="action-group">
                          <button class="link-btn" @click="${() => this.goToDetail(order.id)}">详情</button>
                          ${this.canHandleTimeout(order) ? html`
                            <button
                              class="timeout-action ${order.warningLevel === 'overdue' ? 'danger' : ''}"
                              @click="${() => this.openTimeoutDialog(order)}"
                            >
                              ${order.warningLevel === 'overdue' ? '逾期处置' : '临期处置'}
                            </button>` : ''}
                        </div>
                      </td>
                    </tr>
                  `)}
                </tbody>
              </table>
            `}
      </div>

      ${this.showTimeoutDialog && this.timeoutOrder ? html`
        <div class="dialog-mask" @click="${this.closeTimeoutDialog}">
          <div class="dialog" @click="${(e) => e.stopPropagation()}">
            <div class="dialog-title">
              ${this.timeoutOrder.warningLevel === 'overdue' ? '逾期处置' : '临期处置'}
              - ${this.timeoutOrder.orderNo}
            </div>
            <div class="timeout-info ${this.timeoutOrder.warningLevel}">
              <p><strong>当前节点：</strong>${this.timeoutOrder.nodeLabel}</p>
              <p><strong>责任人：</strong>${this.timeoutOrder.responsibleInfo?.name || '-'}</p>
              <p><strong>超时原因：</strong>${this.timeoutOrder.timeoutReason || '无'}</p>
            </div>
            <div style="margin-bottom: 8px; color: #606266; font-size: 14px;">处置措施：</div>
            <textarea
              class="form-textarea"
              .value="${this.timeoutDisposal}"
              @input="${(e) => (this.timeoutDisposal = e.target.value)}"
              placeholder="请填写处置措施，如：已电话通知责任人、已安排加班跟进、已协调其他人员支援..."
            ></textarea>
            <div class="dialog-footer">
              <button class="btn" @click="${this.closeTimeoutDialog}">取消</button>
              <button class="btn btn-primary" @click="${this.handleTimeoutDisposal}">确认处置</button>
            </div>
          </div>
        </div>` : ''}
    `;
  }

  getStatusTag(status) {
    const map = {
      pending_fix: { text: '待补正', class: 'tag-warning' },
      reviewing: { text: '复核中', class: 'tag-primary' },
      completed: { text: '办结', class: 'tag-success' },
    };
    const info = map[status] || { text: status, class: 'tag-info' };
    return html`<span class="tag ${info.class}">${info.text}</span>`;
  }

  getWarningTag(level, daysLeft) {
    const map = {
      normal: { text: '正常', class: 'tag-success', dot: 'status-normal' },
      warning: { text: '临期', class: 'tag-warning', dot: 'status-warning' },
      overdue: { text: '逾期', class: 'tag-danger', dot: 'status-overdue' },
    };
    const info = map[level] || { text: level, class: 'tag-info', dot: '' };
    const daysText = daysLeft >= 0 ? `剩${daysLeft}天` : `逾期${Math.abs(daysLeft)}天`;
    return html`
      <span class="tag ${info.class}">
        <span class="status-dot ${info.dot}"></span>
        ${info.text} (${daysText})
      </span>
    `;
  }

  formatDate(dateStr) {
    if (!dateStr) return '-';
    const d = new Date(dateStr);
    return d.toLocaleDateString('zh-CN');
  }
}

customElements.define('home-page', HomePage);
