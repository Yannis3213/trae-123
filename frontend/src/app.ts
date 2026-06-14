import { LitElement, html } from 'lit'
import { customElement, state } from 'lit/decorators.js'
import { theme } from './styles/theme.js'
import { authStore } from './auth-store.js'
import type { Role } from './types.js'
import './components/login-view.js'
import './components/record-list.js'
import './components/record-detail.js'
import './components/batch-import.js'
import './components/batch-result.js'

type View = 'list' | 'detail' | 'batch' | 'batch-result'

@customElement('ck-app')
export class CkApp extends LitElement {
  static styles = [theme]

  @state() private view: View = 'list'
  @state() private selectedRecordId: string | null = null
  @state() private batchResultData: any = null
  @state() private isLoggedIn = false
  @state() private currentRole: Role | null = null
  @state() private displayName = ''

  private unsub: (() => void) | null = null

  connectedCallback() {
    super.connectedCallback()
    this.unsub = authStore.subscribe(() => {
      this.isLoggedIn = authStore.isLoggedIn
      this.currentRole = authStore.role
      this.displayName = authStore.displayName
    })
    authStore.init()
  }

  disconnectedCallback() {
    super.disconnectedCallback()
    this.unsub?.()
  }

  private navigate(view: View, data?: any) {
    if (view === 'detail' && data) {
      this.selectedRecordId = data
    }
    if (view === 'batch-result' && data) {
      this.batchResultData = data
    }
    this.view = view
  }

  private async handleLogout() {
    await authStore.logout()
    this.view = 'list'
  }

  render() {
    if (!this.isLoggedIn) {
      return html`
        <ck-login-view
          @login-success=${() => { this.isLoggedIn = true; this.currentRole = authStore.role; this.displayName = authStore.displayName }}
        ></ck-login-view>
      `
    }

    const roleLabel: Record<string, string> = {
      production_clerk: '排产文员',
      qc_supervisor: '品控主管',
      production_manager: '生产经理',
    }

    return html`
      <div style="display:flex;flex-direction:column;min-height:100vh;">
        <header style="background:#001529;color:#fff;padding:0 24px;display:flex;align-items:center;justify-content:space-between;height:56px;flex-shrink:0;">
          <div style="display:flex;align-items:center;gap:16px;">
            <span style="font-size:18px;font-weight:600;">中央厨房-留样记录系统</span>
            <nav style="display:flex;gap:4px;">
              <button class="btn btn-sm" style="color:${this.view === 'list' ? '#1890ff' : 'rgba(255,255,255,0.65)'};background:transparent;border:none;font-size:14px;cursor:pointer;"
                @click=${() => this.navigate('list')}>记录列表</button>
              <button class="btn btn-sm" style="color:${this.view === 'batch' ? '#1890ff' : 'rgba(255,255,255,0.65)'};background:transparent;border:none;font-size:14px;cursor:pointer;"
                @click=${() => this.navigate('batch')}>批量导入</button>
            </nav>
          </div>
          <div style="display:flex;align-items:center;gap:12px;">
            <span style="font-size:13px;">${this.displayName} (${roleLabel[this.currentRole!] || ''})</span>
            <button class="btn btn-sm" style="color:rgba(255,255,255,0.65);background:transparent;border:1px solid rgba(255,255,255,0.3);"
              @click=${this.handleLogout}>退出</button>
          </div>
        </header>

        <main style="flex:1;padding:20px 24px;overflow:auto;">
          ${this.view === 'list' ? html`
            <ck-record-list
              .role=${this.currentRole}
              @select-record=${(e: CustomEvent) => this.navigate('detail', e.detail.id)}
            ></ck-record-list>
          ` : ''}
          ${this.view === 'detail' && this.selectedRecordId ? html`
            <ck-record-detail
              .recordId=${this.selectedRecordId}
              .role=${this.currentRole}
              .userId=${authStore.user?.id || ''}
              @go-back=${() => this.navigate('list')}
              @refresh-list=${() => this.navigate('list')}
            ></ck-record-detail>
          ` : ''}
          ${this.view === 'batch' ? html`
            <ck-batch-import
              .role=${this.currentRole}
              @import-done=${(e: CustomEvent) => this.navigate('batch-result', e.detail)}
            ></ck-batch-import>
          ` : ''}
          ${this.view === 'batch-result' && this.batchResultData ? html`
            <ck-batch-result
              .data=${this.batchResultData}
              @go-back=${() => this.navigate('batch')}
              @go-list=${() => this.navigate('list')}
            ></ck-batch-result>
          ` : ''}
        </main>
      </div>
    `
  }
}
