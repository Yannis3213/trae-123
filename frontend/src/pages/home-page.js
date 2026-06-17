import { LitElement, html, css } from 'lit';

export class HomePage extends LitElement {
  static get properties() {
    return {
      currentUser: { type: Object },
      orders: { type: Array },
      stats: { type: Object },
      activeTab: { type: String },
      loading: { type: Boolean },
    };
  }

  constructor() {
    super();
    this.orders = [];
    this.stats = {};
    this.activeTab = 'all';
    this.loading = true;
  }

  static get styles() {
    return css`
      :host {
        display: block;
      }
    `;
  }

  firstUpdated() {
    this.loadData();
  }

  updated(changedProps) {
    if (changedProps.has('currentUser')) {
      this.loadData();
    }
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
    } catch (e) {
      console.error('加载数据失败', e);
    }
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
    } catch (e) {
      console.error('加载数据失败', e);
    }
    this.loading = false;
  }

  goToDetail(id) {
    window.location.hash = `#/detail/${id}`;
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
          <div
            class="tab-item ${this.activeTab === 'all' ? 'active' : ''}"
            @click="${() => this.handleTabChange('all')}"
          >
            全部
          </div>
          <div
            class="tab-item ${this.activeTab === 'pending_fix' ? 'active' : ''}"
            @click="${() => this.handleTabChange('pending_fix')}"
          >
            待补正
          </div>
          <div
            class="tab-item ${this.activeTab === 'reviewing' ? 'active' : ''}"
            @click="${() => this.handleTabChange('reviewing')}"
          >
            复核中
          </div>
          <div
            class="tab-item ${this.activeTab === 'completed' ? 'active' : ''}"
            @click="${() => this.handleTabChange('completed')}"
          >
            办结
          </div>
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
                    <th>课程名称</th>
                    <th>状态</th>
                    <th>预警级别</th>
                    <th>剩余课时</th>
                    <th>责任人</th>
                    <th>截止日期</th>
                    <th>操作</th>
                  </tr>
                </thead>
                <tbody>
                  ${this.orders.map(
                    (order) => html`
                      <tr>
                        <td><code>${order.orderNo}</code></td>
                        <td>${order.memberName}</td>
                        <td>${order.courseName}</td>
                        <td>${this.getStatusTag(order.status)}</td>
                        <td>${this.getWarningTag(order.warningLevel, order.daysLeft)}</td>
                        <td>${order.remainingSessions} / ${order.totalSessions}</td>
                        <td>${order.consultant?.name || '-'}</td>
                        <td>${this.formatDate(order.deadline)}</td>
                        <td>
                          <button
                            class="link-btn"
                            @click="${() => this.goToDetail(order.id)}"
                          >
                            查看详情
                          </button>
                        </td>
                      </tr>
                    `,
                  )}
                </tbody>
              </table>
            `}
      </div>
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
