import { LitElement, html, css } from 'lit';
import { ROLES } from '../api.js';

export class RoleSwitcher extends LitElement {
  static styles = css`
    :host { display: inline-block; }
    .role-switcher {
      display: flex;
      gap: 4px;
      background: #f5f5f5;
      padding: 4px;
      border-radius: 6px;
    }
    .role-btn {
      padding: 6px 12px;
      border: none;
      background: transparent;
      color: #595959;
      font-size: 12px;
      border-radius: 4px;
      cursor: pointer;
      transition: all 0.2s;
      white-space: nowrap;
    }
    .role-btn:hover {
      background: #e6e6e6;
      color: #262626;
    }
    .role-btn.active {
      background: #1890ff;
      color: #fff;
    }
  `;

  static properties = {
    currentUser: { type: Object },
  };

  handleRoleClick(role) {
    const userMap = {
      personnel: { role: 'personnel', userId: 'user_001', userName: '人事专员-李明' },
      compensation: { role: 'compensation', userId: 'user_002', userName: '薪酬主管-王芳' },
      hrbp: { role: 'hrbp', userId: 'user_003', userName: 'HRBP负责人-张伟' },
    };
    this.dispatchEvent(new CustomEvent('role-change', {
      detail: userMap[role],
    }));
  }

  render() {
    const currentRole = this.currentUser?.role || 'personnel';
    return html`
      <div class="role-switcher">
        ${Object.values(ROLES).map(
          (role) => html`
            <button
              class="role-btn ${currentRole === role.key ? 'active' : ''}"
              @click=${() => this.handleRoleClick(role.key)}
              title="切换为${role.name}角色"
            >
              ${role.name}
            </button>
          `
        )}
      </div>
    `;
  }
}

customElements.define('role-switcher', RoleSwitcher);
