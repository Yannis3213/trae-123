import { LitElement, html } from 'lit'
import { customElement, property, state } from 'lit/decorators.js'
import { theme } from '../styles/theme.js'
import { api } from '../api-client.js'
import type { Role, RecordStatus, RecordStep, RecordDetail, FoodSampleData, TemperatureData, AnomalyData } from '../types.js'

@customElement('ck-record-detail')
export class CkRecordDetail extends LitElement {
  static styles = [theme]

  @property({ type: String }) recordId = ''
  @property({ type: String }) role: Role | null = null
  @property({ type: String }) userId = ''

  @state() private record: RecordDetail | null = null
  @state() private loading = false
  @state() private activeTab: 'food' | 'temp' | 'anomaly' | 'log' = 'food'
  @state() private error = ''
  @state() private successMsg = ''
  @state() private noteText = ''
  @state() private submitRemark = ''

  private foodForm: Partial<FoodSampleData> = {}
  private tempForm: Partial<TemperatureData> = {}
  private anomalyForm: Partial<AnomalyData> = {}

  connectedCallback() {
    super.connectedCallback()
    this.loadRecord()
  }

  private async loadRecord() {
    this.loading = true
    this.error = ''
    try {
      this.record = await api.records.get(this.recordId)
      if (this.record.foodSample) {
        this.foodForm = { ...this.record.foodSample }
      }
      if (this.record.temperature) {
        this.tempForm = { ...this.record.temperature }
      }
      if (this.record.anomaly) {
        this.anomalyForm = { ...this.record.anomaly }
      }
      this.autoTab()
    } catch (err: any) {
      this.error = err.message
    } finally {
      this.loading = false
    }
  }

  private autoTab() {
    if (!this.record) return
    if (this.record.currentStep === 'food_sample') this.activeTab = 'food'
    else if (this.record.currentStep === 'temperature') this.activeTab = 'temp'
    else if (this.record.currentStep === 'anomaly') this.activeTab = 'anomaly'
  }

  private canEdit(): boolean {
    if (!this.record || !this.role) return false
    return this.record.status === 'draft' && this.record.assignedTo === this.userId
  }

  private canSubmit(): boolean {
    if (!this.record || !this.role) return false
    if (this.record.status === 'draft' && this.role === 'production_clerk' && this.record.assignedTo === this.userId) return true
    if (this.record.status === 'pending_review' && this.role === 'production_manager') return true
    return false
  }

  private canReturn(): boolean {
    if (!this.record || !this.role) return false
    return this.record.status === 'pending_review' && (this.role === 'qc_supervisor' || this.role === 'production_manager')
  }

  private async saveFoodSample() {
    if (!this.record) return
    this.error = ''
    this.successMsg = ''
    try {
      await api.records.updateFoodSample(this.record.id, {
        version: this.record.version,
        sampleName: this.foodForm.sampleName || '',
        sampleAmount: this.foodForm.sampleAmount || '',
        sampleTime: this.foodForm.sampleTime || '',
        sampleMethod: this.foodForm.sampleMethod || '',
        keeper: this.foodForm.keeper || '',
        storageLocation: this.foodForm.storageLocation || '',
      })
      this.successMsg = '食品留样已保存'
      this.loadRecord()
    } catch (err: any) {
      this.error = err.message
    }
  }

  private async saveTemperature() {
    if (!this.record) return
    this.error = ''
    this.successMsg = ''
    try {
      await api.records.updateTemperature(this.record.id, {
        version: this.record.version,
        tempValue: this.tempForm.tempValue || 0,
        unit: this.tempForm.unit || '°C',
        recordedAt: this.tempForm.recordedAt || '',
        recorder: this.tempForm.recorder || '',
        equipment: this.tempForm.equipment || '',
        isNormal: this.tempForm.isNormal !== false,
      })
      this.successMsg = '温度记录已保存'
      this.loadRecord()
    } catch (err: any) {
      this.error = err.message
    }
  }

  private async saveAnomaly() {
    if (!this.record) return
    this.error = ''
    this.successMsg = ''
    try {
      await api.records.updateAnomaly(this.record.id, {
        version: this.record.version,
        hasAnomaly: this.anomalyForm.hasAnomaly || false,
        anomalyType: this.anomalyForm.anomalyType || '',
        anomalyDesc: this.anomalyForm.anomalyDesc || '',
        disposalMethod: this.anomalyForm.disposalMethod || '',
        disposalResult: this.anomalyForm.disposalResult || '',
        handler: this.anomalyForm.handler || '',
        handledAt: this.anomalyForm.handledAt || '',
      })
      this.successMsg = '异常处置已保存'
      this.loadRecord()
    } catch (err: any) {
      this.error = err.message
    }
  }

  private async handleSubmit() {
    if (!this.record) return
    this.error = ''
    this.successMsg = ''
    try {
      await api.records.submit(this.record.id, {
        version: this.record.version,
        remark: this.submitRemark || undefined,
      })
      this.successMsg = '提交成功'
      this.submitRemark = ''
      this.loadRecord()
      this.dispatchEvent(new CustomEvent('refresh-list', { bubbles: true, composed: true }))
    } catch (err: any) {
      this.error = err.message
    }
  }

  private async handleReturn() {
    if (!this.record) return
    this.error = ''
    this.successMsg = ''
    try {
      await api.records.return_(this.record.id, {
        version: this.record.version,
        remark: this.submitRemark || undefined,
      })
      this.successMsg = '已退回'
      this.submitRemark = ''
      this.loadRecord()
      this.dispatchEvent(new CustomEvent('refresh-list', { bubbles: true, composed: true }))
    } catch (err: any) {
      this.error = err.message
    }
  }

  private async addNote() {
    if (!this.record || !this.noteText) return
    try {
      await api.audit.addNote(this.record.id, this.noteText)
      this.noteText = ''
      this.loadRecord()
    } catch (err: any) {
      this.error = err.message
    }
  }

  private statusLabel(s: RecordStatus) {
    const map: Record<string, string> = { draft: '草稿', pending_review: '待复核', archived: '已归档' }
    return map[s] || s
  }

  private stepLabel(s: RecordStep) {
    const map: Record<string, string> = { food_sample: '食品留样', temperature: '温度记录', anomaly: '异常处置' }
    return map[s] || s
  }

  private roleLabel(r: string) {
    const map: Record<string, string> = { production_clerk: '排产文员', qc_supervisor: '品控主管', production_manager: '生产经理' }
    return map[r] || r
  }

  private actionLabel(a: string) {
    const map: Record<string, string> = { create: '创建', submit: '提交', return: '退回', archive: '归档', import_create: '导入创建', import_retry: '导入重试' }
    return map[a] || a
  }

  render() {
    if (this.loading && !this.record) {
      return html`<div class="card"><div class="loading">加载中...</div></div>`
    }
    if (!this.record) {
      return html`<div class="card"><div class="empty">记录不存在</div></div>`
    }

    const r = this.record
    const edit = this.canEdit()

    return html`
      <div style="display:flex;flex-direction:column;gap:16px;">
        <div class="card">
          <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:16px;">
            <div style="display:flex;align-items:center;gap:12px;">
              <button class="btn btn-sm" @click=${() => this.dispatchEvent(new CustomEvent('go-back', { bubbles: true, composed: true }))}>&larr; 返回列表</button>
              <h3 style="margin:0;">${r.batchNo}</h3>
              <span class="tag tag-${r.status}">${this.statusLabel(r.status)}</span>
              <span style="font-size:12px;color:var(--text-secondary);">v${r.version}</span>
              <span style="font-size:12px;color:var(--text-secondary);">当前步骤: ${this.stepLabel(r.currentStep)}</span>
            </div>
            <div style="display:flex;gap:8px;">
              ${this.canSubmit() ? html`
                <button class="btn btn-primary btn-sm" @click=${this.handleSubmit}>
                  ${r.status === 'draft' ? '提交复核' : '归档'}
                </button>
              ` : ''}
              ${this.canReturn() ? html`
                <button class="btn btn-danger btn-sm" @click=${this.handleReturn}>退回补正</button>
              ` : ''}
            </div>
          </div>

          ${this.error ? html`<div class="alert alert-error" style="margin-bottom:12px;">${this.error}</div>` : ''}
          ${this.successMsg ? html`<div class="alert alert-success" style="margin-bottom:12px;">${this.successMsg}</div>` : ''}

          ${(this.canSubmit() || this.canReturn()) ? html`
            <div class="form-group" style="margin-bottom:12px;">
              <label>处理备注</label>
              <div style="display:flex;gap:8px;">
                <input type="text" .value=${this.submitRemark} @input=${(e: any) => this.submitRemark = e.target.value}
                  placeholder="输入备注(可选)" style="flex:1;padding:6px 12px;border:1px solid var(--border);border-radius:var(--radius);" />
              </div>
            </div>
          ` : ''}

          <div style="display:flex;gap:4px;border-bottom:1px solid var(--border-light);margin-bottom:16px;">
            <button class="btn btn-sm" style="border:none;border-bottom:2px solid ${this.activeTab === 'food' ? 'var(--primary)' : 'transparent'};border-radius:0;color:${this.activeTab === 'food' ? 'var(--primary)' : 'var(--text-secondary)'};"
              @click=${() => this.activeTab = 'food'}>
              1. 食品留样 ${r.foodSample?.sampleName ? '✓' : ''}
            </button>
            <button class="btn btn-sm" style="border:none;border-bottom:2px solid ${this.activeTab === 'temp' ? 'var(--primary)' : 'transparent'};border-radius:0;color:${this.activeTab === 'temp' ? 'var(--primary)' : 'var(--text-secondary)'};"
              @click=${() => this.activeTab = 'temp'}>
              2. 温度记录 ${r.temperature ? '✓' : ''}
            </button>
            <button class="btn btn-sm" style="border:none;border-bottom:2px solid ${this.activeTab === 'anomaly' ? 'var(--primary)' : 'transparent'};border-radius:0;color:${this.activeTab === 'anomaly' ? 'var(--primary)' : 'var(--text-secondary)'};"
              @click=${() => this.activeTab = 'anomaly'}>
              3. 异常处置
            </button>
            <button class="btn btn-sm" style="border:none;border-bottom:2px solid ${this.activeTab === 'log' ? 'var(--primary)' : 'transparent'};border-radius:0;color:${this.activeTab === 'log' ? 'var(--primary)' : 'var(--text-secondary)'};"
              @click=${() => this.activeTab = 'log'}>
              操作记录
            </button>
          </div>

          ${this.activeTab === 'food' ? this.renderFoodSample(edit) : ''}
          ${this.activeTab === 'temp' ? this.renderTemperature(edit) : ''}
          ${this.activeTab === 'anomaly' ? this.renderAnomaly(edit) : ''}
          ${this.activeTab === 'log' ? this.renderLog() : ''}
        </div>
      </div>
    `
  }

  private renderFoodSample(edit: boolean) {
    return html`
      <div style="max-width:800px;">
        <div class="form-row">
          <div class="form-group">
            <label>品名 <span class="required">*</span></label>
            <input type="text" .value=${this.foodForm.sampleName || ''} ?disabled=${!edit}
              @input=${(e: any) => { this.foodForm = { ...this.foodForm, sampleName: e.target.value } }} placeholder="留样食品名称" />
          </div>
          <div class="form-group">
            <label>留样量 <span class="required">*</span></label>
            <input type="text" .value=${this.foodForm.sampleAmount || ''} ?disabled=${!edit}
              @input=${(e: any) => { this.foodForm = { ...this.foodForm, sampleAmount: e.target.value } }} placeholder="如: 200g" />
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>留样时间 <span class="required">*</span></label>
            <input type="datetime-local" .value=${(this.foodForm.sampleTime || '').replace(' ', 'T').slice(0, 16)} ?disabled=${!edit}
              @input=${(e: any) => { this.foodForm = { ...this.foodForm, sampleTime: e.target.value.replace('T', ' ') } }} />
          </div>
          <div class="form-group">
            <label>留样人 <span class="required">*</span></label>
            <input type="text" .value=${this.foodForm.keeper || ''} ?disabled=${!edit}
              @input=${(e: any) => { this.foodForm = { ...this.foodForm, keeper: e.target.value } }} placeholder="留样人姓名" />
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>留样方式</label>
            <input type="text" .value=${this.foodForm.sampleMethod || ''} ?disabled=${!edit}
              @input=${(e: any) => { this.foodForm = { ...this.foodForm, sampleMethod: e.target.value } }} placeholder="如: 密封留样" />
          </div>
          <div class="form-group">
            <label>存放位置</label>
            <input type="text" .value=${this.foodForm.storageLocation || ''} ?disabled=${!edit}
              @input=${(e: any) => { this.foodForm = { ...this.foodForm, storageLocation: e.target.value } }} placeholder="如: A区冷藏柜" />
          </div>
        </div>
        ${edit ? html`
          <div style="display:flex;gap:8px;margin-top:8px;">
            <button class="btn btn-primary" @click=${this.saveFoodSample}>保存食品留样</button>
            <button class="btn" @click=${() => this.activeTab = 'temp'}>下一步: 温度记录 &rarr;</button>
          </div>
        ` : ''}
      </div>
    `
  }

  private renderTemperature(edit: boolean) {
    return html`
      <div style="max-width:800px;">
        <div class="form-row">
          <div class="form-group">
            <label>温度值 <span class="required">*</span></label>
            <input type="number" step="0.1" .value=${this.tempForm.tempValue ?? ''} ?disabled=${!edit}
              @input=${(e: any) => { this.tempForm = { ...this.tempForm, tempValue: parseFloat(e.target.value) || 0 } }} placeholder="0.0" />
          </div>
          <div class="form-group">
            <label>单位</label>
            <select .value=${this.tempForm.unit || '°C'} ?disabled=${!edit}
              @change=${(e: any) => { this.tempForm = { ...this.tempForm, unit: e.target.value } }}>
              <option value="°C">°C</option>
              <option value="°F">°F</option>
            </select>
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>记录时间 <span class="required">*</span></label>
            <input type="datetime-local" .value=${(this.tempForm.recordedAt || '').replace(' ', 'T').slice(0, 16)} ?disabled=${!edit}
              @input=${(e: any) => { this.tempForm = { ...this.tempForm, recordedAt: e.target.value.replace('T', ' ') } }} />
          </div>
          <div class="form-group">
            <label>记录人 <span class="required">*</span></label>
            <input type="text" .value=${this.tempForm.recorder || ''} ?disabled=${!edit}
              @input=${(e: any) => { this.tempForm = { ...this.tempForm, recorder: e.target.value } }} placeholder="记录人姓名" />
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>测温设备</label>
            <input type="text" .value=${this.tempForm.equipment || ''} ?disabled=${!edit}
              @input=${(e: any) => { this.tempForm = { ...this.tempForm, equipment: e.target.value } }} placeholder="如: 温度计-A01" />
          </div>
          <div class="form-group">
            <label>温度是否正常</label>
            <select .value=${this.tempForm.isNormal !== false ? '1' : '0'} ?disabled=${!edit}
              @change=${(e: any) => { this.tempForm = { ...this.tempForm, isNormal: e.target.value === '1' } }}>
              <option value="1">正常</option>
              <option value="0">异常</option>
            </select>
          </div>
        </div>
        ${this.tempForm.isNormal === false ? html`
          <div class="alert alert-warning" style="margin-top:8px;">温度异常，将自动进入异常处置流程</div>
        ` : ''}
        ${edit ? html`
          <div style="display:flex;gap:8px;margin-top:8px;">
            <button class="btn" @click=${() => this.activeTab = 'food'}>&larr; 上一步: 食品留样</button>
            <button class="btn btn-primary" @click=${this.saveTemperature}>保存温度记录</button>
            <button class="btn" @click=${() => this.activeTab = 'anomaly'}>下一步: 异常处置 &rarr;</button>
          </div>
        ` : ''}
      </div>
    `
  }

  private renderAnomaly(edit: boolean) {
    return html`
      <div style="max-width:800px;">
        <div class="form-group">
          <label>是否存在异常</label>
          <select .value=${this.anomalyForm.hasAnomaly ? '1' : '0'} ?disabled=${!edit}
            @change=${(e: any) => { this.anomalyForm = { ...this.anomalyForm, hasAnomaly: e.target.value === '1' } }}>
            <option value="0">无异常</option>
            <option value="1">有异常</option>
          </select>
        </div>

        ${this.anomalyForm.hasAnomaly ? html`
          <div class="form-row">
            <div class="form-group">
              <label>异常类型 <span class="required">*</span></label>
              <select .value=${this.anomalyForm.anomalyType || ''} ?disabled=${!edit}
                @change=${(e: any) => { this.anomalyForm = { ...this.anomalyForm, anomalyType: e.target.value } }}>
                <option value="">请选择</option>
                <option value="temp_abnormal">温度异常</option>
                <option value="sample_missing">留样缺失</option>
                <option value="contamination">污染风险</option>
                <option value="equipment_failure">设备故障</option>
                <option value="other">其他</option>
              </select>
            </div>
          </div>
          <div class="form-group">
            <label>异常描述 <span class="required">*</span></label>
            <textarea .value=${this.anomalyForm.anomalyDesc || ''} ?disabled=${!edit}
              @input=${(e: any) => { this.anomalyForm = { ...this.anomalyForm, anomalyDesc: e.target.value } }}
              placeholder="详细描述异常情况"></textarea>
          </div>
          <div class="form-group">
            <label>处置方式 <span class="required">*</span></label>
            <select .value=${this.anomalyForm.disposalMethod || ''} ?disabled=${!edit}
              @change=${(e: any) => { this.anomalyForm = { ...this.anomalyForm, disposalMethod: e.target.value } }}>
              <option value="">请选择</option>
              <option value="correct">补正</option>
              <option value="return">退回</option>
            </select>
          </div>
          <div class="alert alert-warning" style="margin-top:8px;">异常只允许补正或退回，不能悄悄推进状态</div>
          <div class="form-row">
            <div class="form-group">
              <label>处置结果</label>
              <input type="text" .value=${this.anomalyForm.disposalResult || ''} ?disabled=${!edit}
                @input=${(e: any) => { this.anomalyForm = { ...this.anomalyForm, disposalResult: e.target.value } }} placeholder="处置结果" />
            </div>
            <div class="form-group">
              <label>处置人</label>
              <input type="text" .value=${this.anomalyForm.handler || ''} ?disabled=${!edit}
                @input=${(e: any) => { this.anomalyForm = { ...this.anomalyForm, handler: e.target.value } }} placeholder="处置人姓名" />
            </div>
          </div>
          <div class="form-group">
            <label>处置时间</label>
            <input type="datetime-local" .value=${(this.anomalyForm.handledAt || '').replace(' ', 'T').slice(0, 16)} ?disabled=${!edit}
              @input=${(e: any) => { this.anomalyForm = { ...this.anomalyForm, handledAt: e.target.value.replace('T', ' ') } }} />
          </div>
        ` : html`
          <div class="alert alert-success" style="margin-top:8px;">无异常，可直接保存</div>
        `}

        ${edit ? html`
          <div style="display:flex;gap:8px;margin-top:8px;">
            <button class="btn" @click=${() => this.activeTab = 'temp'}>&larr; 上一步: 温度记录</button>
            <button class="btn btn-primary" @click=${this.saveAnomaly}>保存异常处置</button>
          </div>
        ` : ''}
      </div>
    `
  }

  private renderLog() {
    if (!this.record) return html``
    return html`
      <div>
        <h4 style="margin-bottom:12px;">操作记录</h4>
        ${this.record.processLogs.length === 0 ? html`<div class="empty">暂无记录</div>` : html`
          <table>
            <thead><tr><th>操作</th><th>状态变更</th><th>操作人</th><th>角色</th><th>备注</th><th>时间</th></tr></thead>
            <tbody>
              ${this.record.processLogs.map(l => html`
                <tr>
                  <td>${this.actionLabel(l.action)}</td>
                  <td>${l.fromStatus ? this.statusLabel(l.fromStatus) : '-'} → ${l.toStatus ? this.statusLabel(l.toStatus) : '-'}</td>
                  <td>${l.operatorName}</td>
                  <td>${this.roleLabel(l.operatorRole)}</td>
                  <td>${l.remark}</td>
                  <td style="font-size:12px;">${l.createdAt?.slice(0, 16)}</td>
                </tr>
              `)}
            </tbody>
          </table>
        `}

        <h4 style="margin:20px 0 12px;">审计备注</h4>
        <div style="margin-bottom:12px;display:flex;gap:8px;">
          <input type="text" .value=${this.noteText} @input=${(e: any) => this.noteText = e.target.value}
            placeholder="添加审计备注" style="flex:1;padding:6px 12px;border:1px solid var(--border);border-radius:var(--radius);" />
          <button class="btn btn-primary btn-sm" ?disabled=${!this.noteText} @click=${this.addNote}>添加</button>
        </div>
        ${this.record.auditNotes.length === 0 ? html`<div class="empty">暂无备注</div>` : html`
          <div style="display:flex;flex-direction:column;gap:8px;">
            ${this.record.auditNotes.map(n => html`
              <div style="padding:8px 12px;background:#fafafa;border-radius:var(--radius);border:1px solid var(--border-light);">
                <div style="display:flex;justify-content:space-between;margin-bottom:4px;">
                  <span style="font-weight:500;">${n.authorName} (${this.roleLabel(n.authorRole)})</span>
                  <span style="font-size:12px;color:var(--text-secondary);">${n.createdAt?.slice(0, 16)}</span>
                </div>
                <div style="font-size:13px;">${n.note}</div>
              </div>
            `)}
          </div>
        `}
      </div>
    `
  }
}
