import { LitElement, html, css } from 'lit';
import { api } from '../api.js';

class LoginView extends LitElement {
  static properties = {
    username: { type: String },
    password: { type: String },
    error: { type: String },
    loading: { type: Boolean },
  };
  constructor() {
    super();
    this.username = 'register01';
    this.password = '123456';
    this.error = '';
    this.loading = false;
  }
  async _submit(e) {
    e.preventDefault();
    this.loading = true;
    this.error = '';
    try {
      const user = await api.login(this.username, this.password);
      this.dispatchEvent(new CustomEvent('login', { detail: user, bubbles: true, composed: true }));
    } catch (err) {
      this.error = err.message;
    } finally {
      this.loading = false;
    }
  }
  render() {
    return html`
      <div class="login-wrap">
        <div class="login-box">
          <h2>新闻采编中心</h2>
          <p class="subtitle">批量导入后校验素材申请单系统</p>
          <form @submit=${this._submit}>
            <div class="field">
              <label>用户名</label>
              <input type="text" .value=${this.username} @input=${(e) => this.username = e.target.value} />
            </div>
            <div class="field">
              <label>密码</label>
              <input type="password" .value=${this.password} @input=${(e) => this.password = e.target.value} />
            </div>
            ${this.error ? html`<div style="color:#dc2626;font-size:12px;margin-bottom:12px;">${this.error}</div>` : ''}
            <button type="submit" class="primary" ?disabled=${this.loading}>
              ${this.loading ? '登录中...' : '登 录'}
            </button>
          </form>
          <div class="demo-tips">
            <strong>演示账号</strong>（密码均为 123456）：<br/>
            · register01 — 素材申请登记员（补正）<br/>
            · auditor01 — 素材申请审核主管（办理）<br/>
            · reviewer01 — 新闻采编中心复核负责人（归档）
          </div>
        </div>
      </div>
    `;
  }
  createRenderRoot() { return this; }
}
customElements.define('login-view', LoginView);
