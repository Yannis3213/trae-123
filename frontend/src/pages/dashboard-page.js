import { LitElement, html, css } from 'lit';
import { api, getCurrentUser } from '../utils/api.js';

class DashboardPage extends LitElement {
  static properties = {
    stats: { type: Object },
    loading: { type: Boolean }
  };

  constructor() {
    super();
    this.stats = {};
    this.loading = true;
  }

  static styles = css`
    .page { }
    .stats-row {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 16px;
      margin-bottom: 20px;
    }
    .stat-card {
      background: #fff;
      border-radius: 8px;
      padding: 20px;
      box-shadow: 0 2px 8px rgba(0,0,0,0.06);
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
    .stat-value.pending { color: #fa8c16; }
    .stat-value.approved { color: #1890ff; }
    .stat-value.synced { color: #52c41a; }
    .stat-value.overdue { color: #f5222d; }

    .workspace-section {
      margin-bottom: 20px;
    }
    .section-title {
      font-size: 16px;
      font-weight: 500;
      color: #333;
      margin-bottom: 12px;
      padding-left: 10px;
      border-left: 3px solid #1890ff;
    }
    .workspaces {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 16px;
    }
    .workspace-card {
      background: #fff;
      border-radius: 8px;
      padding: 24px;
      box-shadow: 0 2px 8px rgba(0,0,0,0.06);
      cursor: pointer;
      transition: all .3s;
      border-top: 3px solid transparent;
    }
    .workspace-card:hover {
      transform: translateY(-2px);
      box-shadow: 0 4px 16px rgba(0,0,0,0.1);
    }
    .workspace-card.make { border-top-color: #1890ff; }
    .workspace-card.check { border-top-color: #fa8c16; }
    .workspace-card.release { border-top-color: #52c41a; }

    .workspace-icon {
      width: 48px;
      height: 48px;
      border-radius: 10px;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 24px;
      margin-bottom: 14px;
    }
    .workspace-card.make .workspace-icon { background: #e6f7ff; }
    .workspace-card.check .workspace-icon { background: #fff7e6; }
    .workspace-card.release .workspace-icon { background: #f6ffed; }

    .workspace-name {
      font-size: 16px;
      font-weight: 500;
      color: #333;
      margin-bottom: 6px;
    }
    .workspace-desc {
      font-size: 13px;
      color: #888;
      margin-bottom: 12px;
      line-height: 1.5;
    }
    .workspace-count {
      font-size: 13px;
      color: #666;
    }
    .workspace-count .num {
      font-weight: 600;
      font-size: 16px;
      margin-right: 4px;
    }
    .workspace-card.make .num { color: #1890ff; }
    .workspace-card.check .num { color: #fa8c16; }
    .workspace-card.release .num { color: #52c41a; }

    .quick-section {
      background: #fff;
      border-radius: 8px;
      padding: 20px;
      box-shadow: 0 2px 8px rgba(0,0,0,0.06);
    }
    .quick-grid {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 16px;
      margin-top: 12px;
    }
    .quick-item {
      padding: 14px;
      background: #f5f7fa;
      border-radius: 6px;
      cursor: pointer;
      text-align: center;
      transition: background .2s;
    }
    .quick-item:hover {
      background: #e8ecf1;
    }
    .quick-item-title {
      font-size: 14px;
      color: #333;
      margin-bottom: 4px;
    }
    .quick-item-sub {
      font-size: 12px;
      color: #888;
    }
    .alert-row {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 16px;
      margin-bottom: 20px;
    }
    .alert-card {
      background: #fff;
      border-radius: 8px;
      padding: 16px 20px;
      box-shadow: 0 2px 8px rgba(0,0,0,0.06);
      display: flex;
      align-items: center;
      gap: 12px;
    }
    .alert-icon {
      width: 40px;
      height: 40px;
      border-radius: 50%;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 20px;
    }
    .alert-card.overdue .alert-icon { background: #fff1f0; }
    .alert-card.approaching .alert-icon { background: #fff7e6; }
    .alert-card.rejected .alert-icon { background: #fffbe6; }

    .alert-content .num {
      font-size: 20px;
      font-weight: 600;
      color: #333;
    }
    .alert-card.overdue .num { color: #f5222d; }
    .alert-card.approaching .num { color: #fa8c16; }
    .alert-card.rejected .num { color: #faad14; }

    .alert-content .label {
      font-size: 13px;
      color: #888;
    }
  `;

  async connectedCallback() {
    super.connectedCallback();
    await this.loadStats();
  }

  async loadStats() {
    this.loading = true;
    const res = await api.getStats();
    if (res.code === 0) {
      this.stats = res.data;
    }
    this.loading = false;
  }

  goMake() {
    location.hash = '#/list?status=待审核';
  }
  goCheck() {
    location.hash = '#/list?status=待审核';
  }
  goRelease() {
    location.hash = '#/list?status=审核通过';
  }
  goBatch() {
    location.hash = '#/batch';
  }

  render() {
    const s = this.stats;
    return html`
      <div class="page">
        <div class="stats-row">
          <div class="stat-card">
            <div class="stat-label">全部报关单证单</div>
            <div class="stat-value">${s.total ?? '-'}</div>
          </div>
          <div class="stat-card">
            <div class="stat-label">待审核（单证制作）</div>
            <div class="stat-value pending">${s.pending ?? '-'}</div>
          </div>
          <div class="stat-card">
            <div class="stat-label">审核通过（待放行）</div>
            <div class="stat-value approved">${s.approved ?? '-'}</div>
          </div>
          <div class="stat-card">
            <div class="stat-label">已同步（已闭环）</div>
            <div class="stat-value synced">${s.synced ?? '-'}</div>
          </div>
        </div>

        <div class="alert-row">
          <div class="alert-card overdue">
            <div class="alert-icon">🔴</div>
            <div class="alert-content">
              <div class="num">${s.overdue ?? 0}</div>
              <div class="label">逾期单据</div>
            </div>
          </div>
          <div class="alert-card approaching">
            <div class="alert-icon">🟠</div>
            <div class="alert-content">
              <div class="num">${s.approaching ?? 0}</div>
              <div class="label">临期单据（3天内）</div>
            </div>
          </div>
          <div class="alert-card rejected">
            <div class="alert-icon">🟡</div>
            <div class="alert-content">
              <div class="num">${s.rejected ?? 0}</div>
              <div class="label">退回补正</div>
            </div>
          </div>
        </div>

        <div class="workspace-section">
          <div class="section-title">三大主工作区</div>
          <div class="workspaces">
            <div class="workspace-card make" @click=${this.goMake}>
              <div class="workspace-icon">📝</div>
              <div class="workspace-name">单证制作</div>
              <div class="workspace-desc">外贸业务员录入客户、产品、HS编码等信息，发起报关单证</div>
              <div class="workspace-count">
                <span class="num">${s.pending ?? 0}</span>
                条待审核
              </div>
            </div>
            <div class="workspace-card check" @click=${this.goCheck}>
              <div class="workspace-icon">🔍</div>
              <div class="workspace-name">报关校验</div>
              <div class="workspace-desc">单证主管审核材料完整性，通过或退回补正，逾期自动拦截</div>
              <div class="workspace-count">
                <span class="num">${s.pending ?? 0}</span>
                条待校验
              </div>
            </div>
            <div class="workspace-card release" @click=${this.goRelease}>
              <div class="workspace-icon">✅</div>
              <div class="workspace-name">放行回写</div>
              <div class="workspace-desc">业务经理对已校验通过的单证确认放行，完成闭环回写</div>
              <div class="workspace-count">
                <span class="num">${s.approved ?? 0}</span>
                条待放行
              </div>
            </div>
          </div>
        </div>

        <div class="quick-section">
          <div class="section-title">快捷入口</div>
          <div class="quick-grid">
            <div class="quick-item" @click=${() => location.hash = '#/list'}>
              <div class="quick-item-title">📋 报关单证单列表</div>
              <div class="quick-item-sub">查看全部单证，支持搜索筛选</div>
            </div>
            <div class="quick-item" @click=${this.goBatch}>
              <div class="quick-item-title">⚡ 月底集中处理</div>
              <div class="quick-item-sub">批量报关校验、批量放行回写</div>
            </div>
            <div class="quick-item" @click=${() => location.hash = '#/list'}>
              <div class="quick-item-title">➕ 新建报关单证单</div>
              <div class="quick-item-sub">外贸业务员发起新单证制作</div>
            </div>
          </div>
        </div>
      </div>
    `;
  }
}

customElements.define('dashboard-page', DashboardPage);
