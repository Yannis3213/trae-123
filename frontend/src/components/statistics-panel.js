import { LitElement, html, css } from 'lit';
import { api, STATUS_MAP, ROLES } from '../api.js';

export class StatisticsPanel extends LitElement {
  static styles = css`
    :host {
      display: block;
      margin-top: 16px;
    }
    .stats-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
      gap: 16px;
    }
    .stat-card {
      background: #fff;
      border-radius: 8px;
      padding: 16px 20px;
      border-left: 4px solid;
      box-shadow: 0 2px 8px rgba(0, 0, 0, 0.06);
      transition: transform 0.2s, box-shadow 0.2s;
    }
    .stat-card:hover {
      transform: translateY(-2px);
      box-shadow: 0 4px 16px rgba(0, 0, 0, 0.1);
    }
    .stat-card.pending { border-left-color: #1890ff; }
    .stat-card.approved { border-left-color: #faad14; }
    .stat-card.synced { border-left-color: #52c41a; }
    .stat-card.returned { border-left-color: #f5222d; }
    .stat-card.overdue { border-left-color: #fa8c16; }
    .stat-card.missing { border-left-color: #eb2f96; }
    .stat-card.today { border-left-color: #722ed1; }
    .stat-card.total { border-left-color: #8c8c8c; }

    .stat-label {
      font-size: 13px;
      color: #595959;
      margin-bottom: 8px;
    }
    .stat-value {
      font-size: 28px;
      font-weight: 600;
      color: #262626;
      line-height: 1.2;
    }
    .stat-sub {
      font-size: 12px;
      color: #8c8c8c;
      margin-top: 4px;
    }
    .role-hint {
      margin-top: 12px;
      padding: 10px 16px;
      background: #e6f7ff;
      border-radius: 6px;
      border: 1px solid #91d5ff;
      font-size: 13px;
      color: #0050b3;
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .role-hint svg { flex-shrink: 0; }
  `;

  static properties = {
    statistics: { type: Object },
    currentUser: { type: Object },
  };

  getRoleHint() {
    const role = this.currentUser?.role;
    const roleInfo = ROLES[role] || ROLES.personnel;

    const hints = {
      personnel: '您当前为人事专员，负责处理「待审核」和「已退回」的异动申请，完成初审后提交给薪酬主管。',
      compensation: '您当前为薪酬主管，负责处理「审核通过」的异动申请，进行预算校验和薪酬调整确认。',
      hrbp: '您当前为HRBP负责人，负责最终确认「审核通过」的异动申请，完成后状态将变为「已同步」。',
    };

    return hints[role] || hints.personnel;
  }

  render() {
    const stats = this.statistics || {};

    return html`
      <div class="stats-grid">
        <div class="stat-card pending">
          <div class="stat-label">待审核</div>
          <div class="stat-value">${stats.pendingCount ?? '-'}</div>
          <div class="stat-sub">人事专员待处理</div>
        </div>
        <div class="stat-card approved">
          <div class="stat-label">审核通过</div>
          <div class="stat-value">${stats.approvedCount ?? '-'}</div>
          <div class="stat-sub">薪酬主管/HRBP待处理</div>
        </div>
        <div class="stat-card synced">
          <div class="stat-label">已同步</div>
          <div class="stat-value">${stats.syncedCount ?? '-'}</div>
          <div class="stat-sub">已完成全部流程</div>
        </div>
        <div class="stat-card returned">
          <div class="stat-label">已退回</div>
          <div class="stat-value">${stats.returnedCount ?? '-'}</div>
          <div class="stat-sub">需要补正材料</div>
        </div>
        <div class="stat-card overdue">
          <div class="stat-label">已逾期</div>
          <div class="stat-value">${stats.overdueCount ?? '-'}</div>
          <div class="stat-sub">超过截止时间</div>
        </div>
        <div class="stat-card missing">
          <div class="stat-label">缺材料</div>
          <div class="stat-value">${stats.missingCount ?? '-'}</div>
          <div class="stat-sub">材料不完整</div>
        </div>
        <div class="stat-card today">
          <div class="stat-label">今日处理</div>
          <div class="stat-value">${stats.todayProcessed ?? '-'}</div>
          <div class="stat-sub">今日更新记录数</div>
        </div>
        <div class="stat-card total">
          <div class="stat-label">总申请数</div>
          <div class="stat-value">${stats.totalTransfers ?? '-'}</div>
          <div class="stat-sub">系统全部记录</div>
        </div>
      </div>
      <div class="role-hint">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <circle cx="12" cy="12" r="10"></circle>
          <line x1="12" y1="16" x2="12" y2="12"></line>
          <line x1="12" y1="8" x2="12.01" y2="8"></line>
        </svg>
        ${this.getRoleHint()}
      </div>
    `;
  }
}

customElements.define('statistics-panel', StatisticsPanel);
