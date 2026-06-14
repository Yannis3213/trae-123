import { LitElement, html } from 'lit'
import { customElement, state } from 'lit/decorators.js'
import { theme } from '../styles/theme.js'
import { authStore } from '../auth-store.js'

@customElement('ck-login-view')
export class CkLoginView extends LitElement {
  static styles = [theme]

  @state() private username = ''
  @state() private password = ''
  @state() private error = ''
  @state() private loading = false

  private async handleSubmit(e: Event) {
    e.preventDefault()
    this.error = ''
    if (!this.username || !this.password) {
      this.error = '请输入用户名和密码'
      return
    }
    this.loading = true
    try {
      await authStore.login(this.username, this.password)
      this.dispatchEvent(new CustomEvent('login-success', { bubbles: true, composed: true }))
    } catch (err: any) {
      this.error = err.message || '登录失败'
    } finally {
      this.loading = false
    }
  }

  render() {
    return html`
      <div style="display:flex;align-items:center;justify-content:center;min-height:100vh;background:linear-gradient(135deg,#667eea 0%,#764ba2 100%);">
        <div class="card" style="width:400px;padding:40px;">
          <h2 style="text-align:center;margin-bottom:8px;font-size:22px;">中央厨房-留样记录系统</h2>
          <p style="text-align:center;color:var(--text-secondary);margin-bottom:32px;font-size:13px;">批量导入后校验留样记录</p>

          ${this.error ? html`<div class="alert alert-error">${this.error}</div>` : ''}

          <form @submit=${this.handleSubmit}>
            <div class="form-group">
              <label>用户名</label>
              <input type="text" .value=${this.username} @input=${(e: any) => this.username = e.target.value} placeholder="请输入用户名" />
            </div>
            <div class="form-group">
              <label>密码</label>
              <input type="password" .value=${this.password} @input=${(e: any) => this.password = e.target.value} placeholder="请输入密码" />
            </div>
            <button class="btn btn-primary" type="submit" ?disabled=${this.loading} style="width:100%;margin-top:8px;height:40px;font-size:15px;">
              ${this.loading ? '登录中...' : '登 录'}
            </button>
          </form>

          <div style="margin-top:24px;padding:16px;background:#fafafa;border-radius:var(--radius);font-size:12px;color:var(--text-secondary);">
            <div style="font-weight:600;margin-bottom:8px;color:var(--text);">演示账号</div>
            <div style="display:grid;gap:4px;">
              <div>排产文员：clerk1 / 123456</div>
              <div>品控主管：qc1 / 123456</div>
              <div>生产经理：mgr1 / 123456</div>
            </div>
          </div>
        </div>
      </div>
    `
  }
}
