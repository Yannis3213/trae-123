import { LitElement, html, css } from 'lit';
import { customElement, state, property } from 'lit/decorators.js';
import { api } from '../api';
import type { UserInfo, CreateOrderRequest } from '../api';

@customElement('create-order-modal')
export class CreateOrderModal extends LitElement {
  @property({ type: Object }) user!: UserInfo;

  @state() loading = false;
  @state() error = '';
  @state() success = false;
  @state() formData = {
    title: '',
    description: '',
    equipment_code: '',
    equipment_name: '',
    priority: 'medium',
    deadline: '',
    responsible_person: '李四',
    work_type: 'inspection',
    abnormal_tags: [] as string[],
  };

  static styles = css`
    :host { display: block; }
  `;

  firstUpdated() {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 3);
    this.formData.deadline = tomorrow.toISOString().slice(0, 16);
  }

  handleInput(e: any) {
    const { name, value, type, checked } = e.target;
    if (type === 'checkbox') {
      const tags = [...this.formData.abnormal_tags];
      if (checked) {
        tags.push(value);
      } else {
        const idx = tags.indexOf(value);
        if (idx > -1) tags.splice(idx, 1);
      }
      this.formData = { ...this.formData, abnormal_tags: tags };
    } else {
      this.formData = { ...this.formData, [name]: value };
    }
  }

  async handleSubmit(e: Event) {
    e.preventDefault();
    
    const { title, equipment_code, equipment_name, deadline, work_type } = this.formData;
    if (!title || !equipment_code || !equipment_name || !deadline || !work_type) {
      this.error = '请填写所有必填项';
      return;
    }

    this.loading = true;
    this.error = '';

    try {
      const req: CreateOrderRequest = {
        ...this.formData,
        deadline: new Date(this.formData.deadline).toISOString(),
      };

      await api.createOrder(req);
      this.success = true;
      
      setTimeout(() => {
        this.dispatchEvent(new CustomEvent('success', {
          bubbles: true,
          composed: true,
        }));
      }, 1000);
    } catch (err: any) {
      this.error = err.message || '创建失败';
    } finally {
      this.loading = false;
    }
  }

  handleClose() {
    this.dispatchEvent(new CustomEvent('close', {
      bubbles: true,
      composed: true,
    }));
  }

  handleOverlayClick(e: MouseEvent) {
    if (e.target === e.currentTarget) {
      this.handleClose();
    }
  }

  render() {
    if (this.success) {
      return html`
        <div class="modal-overlay" @click=${this.handleOverlayClick}>
          <div class="modal-content">
            <div class="card-body" style="text-align: center; padding: 60px 40px;">
              <div style="font-size: 48px; margin-bottom: 16px;">✅</div>
              <h3 style="margin-bottom: 8px;">创建设备点检单成功</h3>
              <p class="text-secondary">正在返回列表...</p>
            </div>
          </div>
        </div>
      `;
    }

    return html`
      <div class="modal-overlay" @click=${this.handleOverlayClick}>
        <div class="modal-content">
          <div class="card-header flex justify-between items-center">
            <span>新建设备点检单</span>
            <button class="btn btn-sm btn-secondary" @click=${this.handleClose}>×</button>
          </div>
          <form @submit=${this.handleSubmit}>
            <div class="card-body" style="max-height: 70vh; overflow-y: auto;">
              ${this.error ? html`<div class="alert alert-error">${this.error}</div>` : ''}

              <div class="form-row">
                <div class="form-group">
                  <label class="form-label">
                    工作类型<span class="required">*</span>
                  </label>
                  <select
                    class="form-select"
                    name="work_type"
                    .value=${this.formData.work_type}
                    @change=${this.handleInput}
                  >
                    <option value="inspection">设备点检</option>
                    <option value="repair">故障报修</option>
                    <option value="acceptance">维修验收</option>
                  </select>
                </div>
                <div class="form-group">
                  <label class="form-label">
                    优先级<span class="required">*</span>
                  </label>
                  <select
                    class="form-select"
                    name="priority"
                    .value=${this.formData.priority}
                    @change=${this.handleInput}
                  >
                    <option value="high">高</option>
                    <option value="medium">中</option>
                    <option value="low">低</option>
                  </select>
                </div>
              </div>

              <div class="form-group">
                <label class="form-label">
                  标题<span class="required">*</span>
                </label>
                <input
                  type="text"
                  class="form-input"
                  name="title"
                  .value=${this.formData.title}
                  @input=${this.handleInput}
                  placeholder="请输入点检单标题"
                />
              </div>

              <div class="form-row">
                <div class="form-group">
                  <label class="form-label">
                    设备编号<span class="required">*</span>
                  </label>
                  <input
                    type="text"
                    class="form-input"
                    name="equipment_code"
                    .value=${this.formData.equipment_code}
                    @input=${this.handleInput}
                    placeholder="如：EQ-STAMP-001"
                  />
                </div>
                <div class="form-group">
                  <label class="form-label">
                    设备名称<span class="required">*</span>
                  </label>
                  <input
                    type="text"
                    class="form-input"
                    name="equipment_name"
                    .value=${this.formData.equipment_name}
                    @input=${this.handleInput}
                    placeholder="如：1号冲压机床"
                  />
                </div>
              </div>

              <div class="form-row">
                <div class="form-group">
                  <label class="form-label">
                    责任人<span class="required">*</span>
                  </label>
                  <input
                    type="text"
                    class="form-input"
                    name="responsible_person"
                    .value=${this.formData.responsible_person}
                    @input=${this.handleInput}
                    placeholder="责任人姓名"
                  />
                </div>
                <div class="form-group">
                  <label class="form-label">
                    截止时间<span class="required">*</span>
                  </label>
                  <input
                    type="datetime-local"
                    class="form-input"
                    name="deadline"
                    .value=${this.formData.deadline}
                    @input=${this.handleInput}
                  />
                </div>
              </div>

              <div class="form-group">
                <label class="form-label">描述</label>
                <textarea
                  class="form-textarea"
                  name="description"
                  .value=${this.formData.description}
                  @input=${this.handleInput}
                  placeholder="请输入点检内容和要求（可选）"
                ></textarea>
              </div>

              <div class="form-group">
                <label class="form-label">异常标签</label>
                <div style="display: flex; gap: 16px; flex-wrap: wrap;">
                  ${['紧急', '逾期', '缺材料', '主轴故障', '待验收', '异响', '漏油'].map(tag => html`
                    <label style="display: flex; align-items: center; gap: 6px; cursor: pointer;">
                      <input
                        type="checkbox"
                        name="abnormal_tags"
                        value=${tag}
                        ?checked=${this.formData.abnormal_tags.includes(tag)}
                        @change=${this.handleInput}
                      />
                      <span class="abnormal-tag">${tag}</span>
                    </label>
                  `)}
                </div>
              </div>
            </div>
            <div class="card-footer flex justify-end gap-2">
              <button
                type="button"
                class="btn btn-secondary"
                @click=${this.handleClose}
                ?disabled=${this.loading}
              >
                取消
              </button>
              <button
                type="submit"
                class="btn btn-primary"
                ?disabled=${this.loading}
              >
                ${this.loading ? '创建中...' : '创建'}
              </button>
            </div>
          </form>
        </div>
      </div>
    `;
  }
}
