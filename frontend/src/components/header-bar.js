import { LitElement, html, css } from 'lit';
import { ROLES } from '../api.js';

export class HeaderBar extends LitElement {
  static styles = css`
    :host {
      display: block;
      background: linear-gradient(135deg, #1890ff 0%, #096dd9 100%);
      color: #fff;
      padding: 16px 0;
      border-radius: 0 0 8px 8px;
    }
    .header-content {
      max-width: 1600px;
      margin: 0 auto;
      padding: 0 24px;
      display: flex;
      align-items: center;
      justify-content: space-between;
    }
    .logo-section {
      display: flex;
      align-items: center;
      gap: 12px;
    }
    .logo {
      width: 40px;
      height: 40px;
      background: rgba(255, 255, 255, 0.2);
      border-radius: 8px;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 20px;
    }
    .title-group h1 {
      font-size: 18px;
      font-weight: 600;
      margin: 0;
    }
    .title-group p {
      font-size: 12px;
      opacity: 0.8;
      margin: 2px 0 0;
    }
    .user-section {
      display: flex;
      align-items: center;
      gap: 16px;
    }
    .user-info {
      text-align: right;
    }
    .user-name {
      font-weight: 500;
      font-size: 14px;
    }
    .user-role {
      font-size: 12px;
      opacity: 0.8;
    }
    .refresh-btn {
      background: rgba(255, 255, 255, 0.2);
      color: #fff;
      border: none;
      padding: 8px 16px;
      border-radius: 4px;
      cursor: pointer;
      transition: background 0.2s;
      display: flex;
      align-items: center;
      gap: 6px;
    }
    .refresh-btn:hover {
      background: rgba(255, 255, 255, 0.3);
    }
    .role-select {
      background: rgba(255, 255, 255, 0.2);
      color: #fff;
      border: 1px solid rgba(255, 255, 255, 0.3);
      padding: 6px 12px;
      border-radius: 4px;
      cursor: pointer;
      font-size: 13px;
    }
    .role-select option {
      color: #262626;
    }
  `;

  static properties = {
    currentUser: { type: Object },
    statistics: { type: Object },
  };

  handleRoleChange(e) {
    const role = e.target.value;
    const userMap = {
      personnel: { role: 'personnel', userId: 'user_001', userName: '人事专员-李明' },
      compensation: { role: 'compensation', userId: 'user_002', userName: '薪酬主管-王芳' },
      hrbp: { role: 'hrbp', userId: 'user_003', userName: 'HRBP负责人-张伟' },
    };
    this.dispatchEvent(new CustomEvent('role-change', {
      detail: userMap[role] || userMap.personnel,
    }));
  }

  handleRefresh() {
    this.dispatchEvent(new CustomEvent('refresh'));
  }

  render() {
    const role = ROLES[this.currentUser?.role] || ROLES.personnel;
    return html`
      <div class="header-content">
        <div class="logo-section">
          <div class="logo">📋</div>
          <div class="title-group">
            <h1>企业人事共享中心</h1>
            <p>批量导入后校验异动申请系统</p>
          </div>
        </div>
        <div class="user-section">
          <select
            class="role-select"
            .value=${this.currentUser?.role || 'personnel'}
            @change=${this.handleRoleChange}
          >
            <option value="personnel">人事专员</option>
            <option value="compensation">薪酬主管</option>
            <option value="hrbp">HRBP负责人</option>
          </select>
          <button class="refresh-btn" @click=${this.handleRefresh}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <polyline points="23 4 23 10 17 10"></polyline>
              <polyline points="1 20 1 14 7 14"></polyline>
              <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"></path>
            </svg>
            刷新
          </button>
          <div class="user-info">
            <div class="user-name">${this.currentUser?.userName || '未登录'}</div>
            <div class="user-role">${role.name}</div>
          </div>
        </div>
      </div>
    `;
  }
}

customElements.define('header-bar', HeaderBar);
