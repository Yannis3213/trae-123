import { LitElement, html } from 'lit';
import { api, setToken, setUser } from '../api.js';

class LoginPage extends LitElement {
  static properties = {
    username: { type: String },
    password: { type: String },
    loading: { type: Boolean },
    error: { type: String },
  };

  constructor() {
    super();
    this.username = '';
    this.password = '';
    this.loading = false;
    this.error = '';
  }

  onInput(e) {
    this[e.target.name] = e.target.value;
  }

  async onSubmit(e) {
    e.preventDefault();
    if (!this.username || !this.password) {
      this.error = '请输入用户名和密码';
      return;
    }
    this.loading = true;
    this.error = '';
    try {
      const res = await api.login({ username: this.username, password: this.password });
      setToken(res.token);
      setUser(res.user);
      this.dispatchEvent(new CustomEvent('logged-in', { bubbles: true, composed: true }));
    } catch (err) {
      this.error = err.message || '登录失败';
    } finally {
      this.loading = false;
    }
  }

  pickDemo(username) {
    this.username = username;
    this.password = '123456';
  }

  render() {
    return html`
      <div class="login-wrap">
        <div class="login-card">
          <h1>证券营业部 交易核查单系统</h1>
          <div class="subtitle">月底集中处理 · 理财顾问 / 合规专员 / 营业部经理 分工协作</div>
          <form @submit=${this.onSubmit}>
            <div class="form-row">
              <label>用户名</label>
              <input name="username" .value=${this.username} @input=${this.onInput} autocomplete="username" placeholder="请输入账号"/>
            </div>
            <div class="form-row">
              <label>密码</label>
              <input name="password" type="password" .value=${this.password} @input=${this.onInput} autocomplete="current-password" placeholder="请输入密码"/>
            </div>
            ${this.error ? html`<div style="color:#dc2626; font-size:13px; margin:-6px 0 12px">${this.error}</div>` : ''}
            <button class="btn primary" type="submit" style="width:100%; justify-content:center; padding:10px" ?disabled=${this.loading}>
              ${this.loading ? '登录中...' : '登 录'}
            </button>
          </form>

          <div class="login-tips">
            <b>🎯 演示账号（密码统一：123456）</b><br/>
            • <a href="javascript:void 0" @click=${() => this.pickDemo('advisor1')}>advisor1</a> - 张伟（理财顾问 / 登记员）<br/>
            • <a href="javascript:void 0" @click=${() => this.pickDemo('advisor2')}>advisor2</a> - 李娜（理财顾问 / 登记员）<br/>
            • <a href="javascript:void 0" @click=${() => this.pickDemo('compliance1')}>compliance1</a> - 王磊（合规专员 / 审核主管）<br/>
            • <a href="javascript:void 0" @click=${() => this.pickDemo('manager1')}>manager1</a> - 赵敏（营业部经理 / 复核负责人）
          </div>
        </div>
      </div>
    `;
  }

  createRenderRoot() { return this; }
}

customElements.define('login-page', LoginPage);
