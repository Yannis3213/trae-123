import { LitElement, html } from 'lit'
import { customElement, property, state } from 'lit/decorators.js'
import { theme } from '../styles/theme.js'
import { api } from '../api-client.js'
import type { Role } from '../types.js'

@customElement('ck-batch-import')
export class CkBatchImport extends LitElement {
  static styles = [theme]

  @property({ type: String }) role: Role | null = null

  @state() private importSource = 'offline_ledger'
  @state() private importText = ''
  @state() private loading = false
  @state() private error = ''
  @state() private history: any[] = []
  @state() private showHistory = false

  connectedCallback() {
    super.connectedCallback()
    this.loadHistory()
  }

  private async loadHistory() {
    try {
      this.history = await api.batch.history()
    } catch { }
  }

  private parseCsvLike(text: string): any[] {
    const lines = text.trim().split('\n').filter(l => l.trim())
    if (lines.length < 2) return []

    const headers = lines[0].split('\t').map(h => h.trim())
    const records: any[] = []

    for (let i = 1; i < lines.length; i++) {
      const values = lines[i].split('\t').map(v => v.trim())
      const record: any = {}
      headers.forEach((h, idx) => {
        record[h] = values[idx] || ''
      })
      records.push(record)
    }
    return records
  }

  private getDemoData(): string {
    return `batch_no\tsample_name\tsample_amount\tsample_time\tsample_method\tkeeper\tstorage_location\ttemp_value\ttemp_unit\trecorded_at\trecorder\tequipment\tis_normal\thas_anomaly\tanomaly_type\tanomaly_desc\tdisposal_method
LS-DEMO-001\t麻婆豆腐\t200g\t2026-06-15 08:00:00\t密封留样\t张三\tA区冷藏柜\t3.8\t°C\t2026-06-15 08:30:00\t李四\t温度计-A01\t1\t0\t\t
LS-DEMO-002\t糖醋排骨\t180g\t2026-06-15 08:00:00\t密封留样\t张三\tB区冷藏柜\t7.5\t°C\t2026-06-15 08:30:00\t李四\t温度计-A01\t0\t1\ttemp_abnormal\t温度超标\tcorrect
LS-DEMO-003\t清炒时蔬\t150g\t2026-06-15 08:00:00\t密封留样\t张三\tA区冷藏柜\t4.2\t°C\t2026-06-15 08:30:00\t李四\t温度计-B02\t1\t0\t\t`
  }

  private async handleImport() {
    this.error = ''
    this.loading = true

    try {
      const records = this.parseCsvLike(this.importText)
      if (records.length === 0) {
        this.error = '未能解析有效数据，请检查格式（首行为表头，Tab分隔）'
        this.loading = false
        return
      }

      const mappedRecords = records.map(r => ({
        batch_no: r.batch_no || '',
        sample_name: r.sample_name || '',
        sample_amount: r.sample_amount || '',
        sample_time: r.sample_time || '',
        sample_method: r.sample_method || '',
        keeper: r.keeper || '',
        storage_location: r.storage_location || '',
        temp_value: r.temp_value ? parseFloat(r.temp_value) : undefined,
        temp_unit: r.temp_unit || '°C',
        recorded_at: r.recorded_at || '',
        recorder: r.recorder || '',
        equipment: r.equipment || '',
        is_normal: r.is_normal !== '0',
        has_anomaly: r.has_anomaly === '1',
        anomaly_type: r.anomaly_type || '',
        anomaly_desc: r.anomaly_desc || '',
        disposal_method: r.disposal_method || '',
        disposal_result: r.disposal_result || '',
        handler: r.handler || '',
        handled_at: r.handled_at || '',
      }))

      const result = await api.batch.import_(this.importSource, mappedRecords)
      this.dispatchEvent(new CustomEvent('import-done', { detail: result, bubbles: true, composed: true }))
      this.importText = ''
      this.loadHistory()
    } catch (err: any) {
      this.error = err.message
    } finally {
      this.loading = false
    }
  }

  render() {
    return html`
      <div style="display:flex;flex-direction:column;gap:16px;">
        <div class="card">
          <h3 style="margin-bottom:16px;">批量导入留样记录</h3>

          ${this.error ? html`<div class="alert alert-error">${this.error}</div>` : ''}

          <div class="form-group">
            <label>数据来源</label>
            <select .value=${this.importSource} @change=${(e: any) => this.importSource = e.target.value}
              style="padding:6px 12px;border:1px solid var(--border);border-radius:var(--radius);width:200px;">
              <option value="offline_ledger">离线台账</option>
              <option value="external_system">外部系统</option>
              <option value="manual_batch">手动批量</option>
            </select>
          </div>

          <div class="form-group">
            <label>导入数据 (Tab分隔，首行为表头)</label>
            <textarea .value=${this.importText}
              @input=${(e: any) => this.importText = e.target.value}
              style="width:100%;min-height:200px;font-family:monospace;font-size:12px;"
              placeholder="batch_no	sample_name	sample_amount	..."></textarea>
          </div>

          <div style="display:flex;gap:8px;align-items:center;">
            <button class="btn btn-primary" ?disabled=${this.loading || !this.importText} @click=${this.handleImport}>
              ${this.loading ? '导入中...' : '开始导入'}
            </button>
            <button class="btn" @click=${() => this.importText = this.getDemoData()}>填充演示数据</button>
            <button class="btn" @click=${() => this.showHistory = !this.showHistory}>
              ${this.showHistory ? '隐藏' : '查看'}导入历史
            </button>
          </div>

          <div style="margin-top:12px;padding:12px;background:#fafafa;border-radius:var(--radius);font-size:12px;">
            <div style="font-weight:600;margin-bottom:6px;">导入格式说明</div>
            <div>表头字段（Tab分隔）:</div>
            <code style="display:block;padding:8px;background:#f5f5f5;border-radius:4px;margin-top:4px;white-space:pre-wrap;font-size:11px;">
batch_no	sample_name	sample_amount	sample_time	sample_method	keeper	storage_location	temp_value	temp_unit	recorded_at	recorder	equipment	is_normal	has_anomaly	anomaly_type	anomaly_desc	disposal_method</code>
            <div style="margin-top:8px;color:var(--text-secondary);">
              必填: batch_no, sample_name; 重复批次号会被拒绝; is_normal/has_anomaly 为 0 或 1
            </div>
          </div>
        </div>

        ${this.showHistory ? html`
          <div class="card">
            <h4 style="margin-bottom:12px;">导入历史</h4>
            ${this.history.length === 0 ? html`<div class="empty">暂无导入记录</div>` : html`
              <table>
                <thead><tr><th>批次号</th><th>来源</th><th>总数</th><th>成功</th><th>失败</th><th>导入时间</th><th>操作</th></tr></thead>
                <tbody>
                  ${this.history.map(h => html`
                    <tr>
                      <td>${h.batchNo}</td>
                      <td>${h.source}</td>
                      <td>${h.totalCount}</td>
                      <td style="color:var(--success);">${h.successCount}</td>
                      <td style="color:${h.failCount > 0 ? 'var(--error)' : 'inherit'};">${h.failCount}</td>
                      <td style="font-size:12px;">${h.importedAt?.slice(0, 16)}</td>
                      <td><button class="btn btn-sm" @click=${() => this.viewBatchDetail(h.id)}>详情</button></td>
                    </tr>
                  `)}
                </tbody>
              </table>
            `}
          </div>
        ` : ''}
      </div>
    `
  }

  private async viewBatchDetail(batchId: string) {
    try {
      const detail = await api.batch.detail(batchId)
      this.dispatchEvent(new CustomEvent('import-done', { detail, bubbles: true, composed: true }))
    } catch (err: any) {
      this.error = err.message
    }
  }
}
