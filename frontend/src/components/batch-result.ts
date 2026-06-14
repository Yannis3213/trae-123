import { LitElement, html } from 'lit'
import { customElement, property, state } from 'lit/decorators.js'
import { theme } from '../styles/theme.js'
import { api } from '../api-client.js'

@customElement('ck-batch-result')
export class CkBatchResult extends LitElement {
  static styles = [theme]

  @property({ type: Object }) data: any = null
  @state() private retrying = false
  @state() private retryResult: any = null

  private async handleRetry() {
    if (!this.data?.batchId) return
    const failedIds = this.data.details
      ?.filter((d: any) => !d.success || d.status === 'failed')
      ?.map((d: any) => d.id)
      ?.filter(Boolean)

    if (!failedIds?.length) {
      alert('没有可重试的失败记录')
      return
    }

    this.retrying = true
    try {
      this.retryResult = await api.batch.retry(this.data.batchId, failedIds)
    } catch (err: any) {
      this.retryResult = { error: err.message }
    } finally {
      this.retrying = false
    }
  }

  render() {
    if (!this.data) return html``

    const d = this.data
    const hasFailed = d.failCount > 0

    return html`
      <div style="display:flex;flex-direction:column;gap:16px;">
        <div class="card">
          <h3 style="margin-bottom:16px;">批量导入结果</h3>

          <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:16px;margin-bottom:20px;">
            <div style="text-align:center;padding:16px;background:#fafafa;border-radius:var(--radius);">
              <div style="font-size:24px;font-weight:600;">${d.totalCount}</div>
              <div style="font-size:12px;color:var(--text-secondary);">总计</div>
            </div>
            <div style="text-align:center;padding:16px;background:var(--success-bg);border-radius:var(--radius);">
              <div style="font-size:24px;font-weight:600;color:var(--success);">${d.successCount}</div>
              <div style="font-size:12px;color:var(--text-secondary);">成功</div>
            </div>
            <div style="text-align:center;padding:16px;background:var(--error-bg);border-radius:var(--radius);">
              <div style="font-size:24px;font-weight:600;color:var(--error);">${d.failCount}</div>
              <div style="font-size:12px;color:var(--text-secondary);">失败</div>
            </div>
          </div>

          <div style="margin-bottom:12px;font-size:13px;color:var(--text-secondary);">
            批次号: ${d.batchNo} | 来源: ${d.source} | 导入时间: ${d.importedAt?.slice(0, 16) || '-'}
          </div>

          ${d.details?.length ? html`
            <table>
              <thead><tr><th>行号</th><th>结果</th><th>批次号</th><th>原因</th></tr></thead>
              <tbody>
                ${d.details.map((item: any) => {
                  const isSuccess = item.success || item.status === 'success'
                  const batchNo = item.rawData?.batch_no || item.recordId?.slice(0, 8) || '-'
                  const errMsg = item.error || item.errorMessage || '-'
                  return html`
                  <tr>
                    <td>第 ${(item.rowIndex ?? 0) + 1} 行</td>
                    <td>${isSuccess
                      ? html`<span class="tag tag-archived">成功</span>`
                      : html`<span class="tag tag-draft">失败</span>`
                    }</td>
                    <td>${batchNo}</td>
                    <td style="color:${!isSuccess ? 'var(--error)' : 'inherit'};">${errMsg}</td>
                  </tr>
                `})}
              </tbody>
            </table>
          ` : ''}

          <div style="display:flex;gap:8px;margin-top:16px;">
            ${hasFailed ? html`
              <button class="btn btn-primary" ?disabled=${this.retrying} @click=${this.handleRetry}>
                ${this.retrying ? '重试中...' : '重试失败项'}
              </button>
            ` : ''}
            <button class="btn" @click=${() => this.dispatchEvent(new CustomEvent('go-back', { bubbles: true, composed: true }))}>继续导入</button>
            <button class="btn" @click=${() => this.dispatchEvent(new CustomEvent('go-list', { bubbles: true, composed: true }))}>查看记录列表</button>
          </div>
        </div>

        ${this.retryResult ? html`
          <div class="card">
            <h4 style="margin-bottom:12px;">重试结果</h4>
            ${this.retryResult.error ? html`<div class="alert alert-error">${this.retryResult.error}</div>` : html`
              <div class="alert alert-success">重试完成: 成功 ${this.retryResult.successCount} 条, 失败 ${this.retryResult.failCount} 条</div>
              ${this.retryResult.results?.length ? html`
                <table>
                  <thead><tr><th>ID</th><th>结果</th><th>原因</th></tr></thead>
                  <tbody>
                    ${this.retryResult.results.map((r: any) => html`
                      <tr>
                        <td style="font-family:monospace;font-size:12px;">${r.id?.slice(0, 8)}...</td>
                        <td>${r.success ? html`<span class="tag tag-archived">成功</span>` : html`<span class="tag tag-draft">失败</span>`}</td>
                        <td>${r.error || '-'}</td>
                      </tr>
                    `)}
                  </tbody>
                </table>
              ` : ''}
            `}
          </div>
        ` : ''}
      </div>
    `
  }
}
