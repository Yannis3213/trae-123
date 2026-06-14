import { LitElement, html } from 'lit'
import { customElement, property, state } from 'lit/decorators.js'
import { theme } from '../styles/theme.js'
import { api } from '../api-client.js'
import type { Role, RecordStatus, RecordListItem } from '../types.js'

@customElement('ck-record-list')
export class CkRecordList extends LitElement {
  static styles = [theme]

  @property({ type: String }) role: Role | null = null

  @state() private records: RecordListItem[] = []
  @state() private total = 0
  @state() private page = 1
  @state() private pageSize = 20
  @state() private filterStatus: RecordStatus | '' = ''
  @state() private filterBatchNo = ''
  @state() private filterMine = false
  @state() private loading = false
  @state() private selectedIds: Set<string> = new Set()
  @state() private batchAction: 'submit' | 'return' | 'archive' | 'qc_approve' | 'forward_manager' | '' = ''
  @state() private batchRemark = ''
  @state() private batchResult: any = null
  @state() private batchLoading = false

  connectedCallback() {
    super.connectedCallback()
    this.loadRecords()
  }

  private async loadRecords() {
    this.loading = true
    try {
      const result = await api.records.list({
        status: this.filterStatus || undefined,
        batch_no: this.filterBatchNo || undefined,
        role: this.filterMine ? 'mine' : undefined,
        page: this.page,
        pageSize: this.pageSize,
      })
      this.records = result.items
      this.total = result.total
      this.selectedIds = new Set()
    } catch (err: any) {
      console.error('加载记录失败:', err)
    } finally {
      this.loading = false
    }
  }

  private handleSelect(id: string) {
    const next = new Set(this.selectedIds)
    if (next.has(id)) {
      next.delete(id)
    } else {
      next.add(id)
    }
    this.selectedIds = next
  }

  private handleSelectAll() {
    if (this.selectedIds.size === this.records.length) {
      this.selectedIds = new Set()
    } else {
      this.selectedIds = new Set(this.records.map(r => r.id))
    }
  }

  private async handleBatchAction() {
    if (!this.batchAction || this.selectedIds.size === 0) return
    const actionToExecute = this.batchAction
    this.batchLoading = true
    this.batchResult = null
    try {
      const result = await api.records.batchAction(
        Array.from(this.selectedIds),
        actionToExecute as any,
        this.batchRemark || undefined,
      )
      this.batchResult = { ...result, action: actionToExecute }
      this.selectedIds = new Set()
      this.batchAction = ''
      this.batchRemark = ''
      this.loadRecords()
    } catch (err: any) {
      this.batchResult = { error: err.message, action: actionToExecute }
    } finally {
      this.batchLoading = false
    }
  }

  private async handleCreate() {
    try {
      const result = await api.records.create({})
      this.dispatchEvent(new CustomEvent('select-record', { detail: { id: result.id }, bubbles: true, composed: true }))
    } catch (err: any) {
      alert('创建失败: ' + err.message)
    }
  }

  private statusLabel(s: RecordStatus) {
    const map: Record<string, string> = { draft: '草稿', pending_review: '待复核', archived: '已归档' }
    return map[s] || s
  }

  private stepLabel(s: string) {
    const map: Record<string, string> = { food_sample: '食品留样', temperature: '温度记录', anomaly: '异常处置' }
    return map[s] || s
  }

  private stageLabel(s: string) {
    const map: Record<string, string> = { clerk: '文员', qc_review: '品控', manager_approval: '经理', completed: '完成' }
    return map[s] || s
  }

  private batchActionLabel(a: string) {
    const map: Record<string, string> = {
      submit: '批量提交', return: '批量退回', archive: '批量归档',
      qc_approve: '批量品控通过', forward_manager: '批量转交经理',
    }
    return map[a] || a
  }

  render() {
    const totalPages = Math.ceil(this.total / this.pageSize)

    return html`
      <div style="display:flex;flex-direction:column;gap:16px;">
        <div class="card">
          <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px;">
            <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;">
              <select .value=${this.filterStatus} @change=${(e: any) => { this.filterStatus = e.target.value; this.page = 1; this.loadRecords() }}
                style="padding:6px 12px;border:1px solid var(--border);border-radius:var(--radius);">
                <option value="">全部状态</option>
                <option value="draft">草稿</option>
                <option value="pending_review">待复核</option>
                <option value="archived">已归档</option>
              </select>
              <input type="text" placeholder="批次号搜索" .value=${this.filterBatchNo}
                @input=${(e: any) => this.filterBatchNo = e.target.value}
                @keydown=${(e: any) => e.key === 'Enter' && (this.page = 1, this.loadRecords())}
                style="padding:6px 12px;border:1px solid var(--border);border-radius:var(--radius);width:180px;" />
              <label style="display:flex;align-items:center;gap:4px;font-size:13px;cursor:pointer;">
                <input type="checkbox" ?checked=${this.filterMine} @change=${(e: any) => { this.filterMine = e.target.checked; this.page = 1; this.loadRecords() }} />
                仅看我的
              </label>
              <button class="btn btn-sm" @click=${() => { this.page = 1; this.loadRecords() }}>刷新</button>
            </div>
            ${this.role === 'production_clerk' ? html`
              <button class="btn btn-primary" @click=${this.handleCreate}>+ 新建记录</button>
            ` : ''}
          </div>
        </div>

        ${this.selectedIds.size > 0 ? html`
          <div class="card" style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;">
            <span style="font-weight:500;">已选 ${this.selectedIds.size} 条</span>
            <select .value=${this.batchAction} @change=${(e: any) => this.batchAction = e.target.value}
              style="padding:6px 12px;border:1px solid var(--border);border-radius:var(--radius);">
              <option value="">选择操作</option>
              ${this.role === 'production_clerk' ? html`<option value="submit">批量提交</option>` : ''}
              ${this.role === 'qc_supervisor' ? html`
                <option value="qc_approve">批量品控通过</option>
                <option value="forward_manager">批量转交经理</option>
              ` : ''}
              ${this.role === 'qc_supervisor' || this.role === 'production_manager' ? html`<option value="return">批量退回</option>` : ''}
              ${this.role === 'production_manager' ? html`<option value="archive">批量归档</option>` : ''}
            </select>
            <input type="text" placeholder="备注(可选)" .value=${this.batchRemark}
              @input=${(e: any) => this.batchRemark = e.target.value}
              style="padding:6px 12px;border:1px solid var(--border);border-radius:var(--radius);width:200px;" />
            <button class="btn btn-primary btn-sm" ?disabled=${!this.batchAction || this.batchLoading}
              @click=${this.handleBatchAction}>
              ${this.batchLoading ? '处理中...' : '执行'}
            </button>
          </div>
        ` : ''}

        ${this.batchResult ? html`
          <div class="card">
            <div class="alert ${this.batchResult.error ? 'alert-error' : 'alert-success'}">
              ${this.batchResult.error
                ? html`
                    <span class="tag" style="margin-right:8px;">${this.batchActionLabel(this.batchResult.action)}</span>
                    ${this.batchResult.error}
                  `
                : html`
                    <span class="tag" style="margin-right:8px;">${this.batchActionLabel(this.batchResult.action)}</span>
                    批量操作完成：成功 ${this.batchResult.successCount} 条，失败 ${this.batchResult.failCount} 条，共 ${this.batchResult.total} 条
                    ${this.batchResult.batchAuditId ? html`<span style="margin-left:12px;font-size:12px;color:var(--text-secondary);">审计号: ${this.batchResult.batchAuditId.slice(0, 8)}...</span>` : ''}
                  `}
            </div>
            ${this.batchResult.results ? html`
              <table>
                <thead><tr><th>批次号</th><th>结果</th><th>原因</th></tr></thead>
                <tbody>
                  ${this.batchResult.results.map((r: any) => {
                    const rec = this.records.find((x: any) => x.id === r.id)
                    return html`
                    <tr>
                      <td style="font-weight:500;">${rec?.batchNo || r.id?.slice(0, 8) + '...'}</td>
                      <td>${r.success ? html`<span class="tag tag-archived">成功</span>` : html`<span class="tag tag-draft">失败</span>`}</td>
                      <td style="color:${!r.success ? 'var(--error)' : 'inherit'};">${r.error || '-'}</td>
                    </tr>
                  `})}
                </tbody>
              </table>
            ` : ''}
          </div>
        ` : ''}

        <div class="card">
          ${this.loading ? html`<div class="loading">加载中...</div>` : ''}
          ${!this.loading && this.records.length === 0 ? html`<div class="empty">暂无记录</div>` : ''}
          ${!this.loading && this.records.length > 0 ? html`
            <table>
              <thead>
                <tr>
                  <th style="width:40px;">
                    <input type="checkbox" ?checked=${this.selectedIds.size === this.records.length && this.records.length > 0}
                      @change=${this.handleSelectAll} />
                  </th>
                  <th>批次号</th>
                  <th>状态</th>
                  <th>阶段</th>
                  <th>当前步骤</th>
                  <th>食品留样</th>
                  <th>温度</th>
                  <th>异常</th>
                  <th>创建人</th>
                  <th>更新时间</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                ${this.records.map(r => html`
                  <tr>
                    <td><input type="checkbox" ?checked=${this.selectedIds.has(r.id)} @change=${() => this.handleSelect(r.id)} /></td>
                    <td style="font-weight:500;">
                      ${r.batchNo}
                      ${r.isOverdue ? html`<span class="tag tag-error" style="margin-left:4px;">逾期</span>` : ''}
                      ${r.returnedCount > 0 ? html`<span class="tag tag-warning" style="margin-left:4px;">退${r.returnedCount}</span>` : ''}
                    </td>
                    <td><span class="tag tag-${r.status}">${this.statusLabel(r.status)}</span></td>
                    <td><span class="tag" style="background:#eef2ff;color:#4f46e5;">${this.stageLabel(r.processingStage)}</span></td>
                    <td>${this.stepLabel(r.currentStep)}</td>
                    <td>${r.foodSample?.sampleName || '-'}</td>
                    <td>${r.temperature ? `${r.temperature.tempValue}${r.temperature.unit}` : '-'}
                      ${r.temperature && !r.temperature.isNormal ? html`<span style="color:var(--error);font-size:12px;">异常</span>` : ''}
                    </td>
                    <td>${r.hasAnomaly ? html`<span style="color:var(--error);">是</span>` : '否'}</td>
                    <td>${r.creatorName}</td>
                    <td style="font-size:12px;">${r.updatedAt?.slice(0, 16)}</td>
                    <td>
                      <button class="btn btn-sm" @click=${() => this.dispatchEvent(new CustomEvent('select-record', { detail: { id: r.id }, bubbles: true, composed: true }))}>
                        查看
                      </button>
                    </td>
                  </tr>
                `)}
              </tbody>
            </table>

            <div style="display:flex;align-items:center;justify-content:space-between;margin-top:16px;font-size:13px;">
              <span>共 ${this.total} 条，第 ${this.page}/${totalPages || 1} 页</span>
              <div style="display:flex;gap:8px;">
                <button class="btn btn-sm" ?disabled=${this.page <= 1} @click=${() => { this.page--; this.loadRecords() }}>上一页</button>
                <button class="btn btn-sm" ?disabled=${this.page >= totalPages} @click=${() => { this.page++; this.loadRecords() }}>下一页</button>
              </div>
            </div>
          ` : ''}
        </div>
      </div>
    `
  }
}
