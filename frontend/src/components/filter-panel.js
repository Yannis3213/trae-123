import { LitElement, html, css } from 'lit';
import { STATUS_MAP, TRANSFER_TYPES, PRIORITY_MAP } from '../api.js';

export class FilterPanel extends LitElement {
  static styles = css`
    :host { display: block; }
    .filter-panel {
      background: #fafafa;
      padding: 16px;
      border-radius: 8px;
      margin-bottom: 16px;
      border: 1px solid #f0f0f0;
    }
    .filter-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
      gap: 12px;
      align-items: end;
    }
    .filter-item {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .filter-item label {
      font-size: 12px;
      color: #595959;
    }
    .filter-item input,
    .filter-item select {
      padding: 8px 12px;
      border: 1px solid #d9d9d9;
      border-radius: 4px;
      font-size: 14px;
      background: #fff;
    }
    .filter-item input:focus,
    .filter-item select:focus {
      border-color: #1890ff;
      outline: none;
    }
    .filter-actions {
      display: flex;
      gap: 8px;
      margin-top: 12px;
      justify-content: flex-end;
    }
    .btn {
      padding: 8px 16px;
      border-radius: 4px;
      font-size: 13px;
      cursor: pointer;
      border: 1px solid transparent;
      transition: all 0.2s;
    }
    .btn-primary {
      background: #1890ff;
      color: #fff;
      border-color: #1890ff;
    }
    .btn-primary:hover {
      background: #40a9ff;
    }
    .btn-default {
      background: #fff;
      color: #595959;
      border-color: #d9d9d9;
    }
    .btn-default:hover {
      border-color: #1890ff;
      color: #1890ff;
    }
    .checkbox-group {
      display: flex;
      gap: 12px;
      padding: 8px 0;
      flex-wrap: wrap;
    }
    .checkbox-item {
      display: flex;
      align-items: center;
      gap: 4px;
      font-size: 13px;
      color: #595959;
      cursor: pointer;
    }
  `;

  static properties = {
    filters: { type: Object },
  };

  constructor() {
    super();
    this.filters = {
      status: '',
      priority: '',
      department: '',
      transferType: '',
      search: '',
      hasException: '',
      isOverdue: '',
      isMissing: '',
    };
  }

  handleInput(e) {
    const { name, value, type, checked } = e.target;
    this.filters = {
      ...this.filters,
      [name]: type === 'checkbox' ? (checked ? 'true' : '') : value,
    };
  }

  handleSearch() {
    this.dispatchEvent(new CustomEvent('filter-change', {
      detail: { ...this.filters },
    }));
  }

  handleReset() {
    this.filters = {
      status: '',
      priority: '',
      department: '',
      transferType: '',
      search: '',
      hasException: '',
      isOverdue: '',
      isMissing: '',
    };
    this.dispatchEvent(new CustomEvent('filter-change', {
      detail: { ...this.filters },
    }));
  }

  render() {
    const departments = ['研发部', '产品部', '市场部', '销售部', '人力资源部', '财务部', '运营部', '行政部'];

    return html`
      <div class="filter-panel">
        <div class="filter-grid">
          <div class="filter-item">
            <label>搜索</label>
            <input
              type="text"
              name="search"
              .value=${this.filters.search}
              @input=${this.handleInput}
              placeholder="员工姓名/ID/申请号"
            />
          </div>
          <div class="filter-item">
            <label>状态</label>
            <select name="status" .value=${this.filters.status} @change=${this.handleInput}>
              <option value="">全部状态</option>
              ${Object.values(STATUS_MAP).map(
                (s) => html`<option value=${s.key}>${s.name}</option>`
              )}
            </select>
          </div>
          <div class="filter-item">
            <label>优先级</label>
            <select name="priority" .value=${this.filters.priority} @change=${this.handleInput}>
              <option value="">全部优先级</option>
              ${Object.values(PRIORITY_MAP).map(
                (p) => html`<option value=${p.key}>${p.name}</option>`
              )}
            </select>
          </div>
          <div class="filter-item">
            <label>部门</label>
            <select name="department" .value=${this.filters.department} @change=${this.handleInput}>
              <option value="">全部部门</option>
              ${departments.map((d) => html`<option value=${d}>${d}</option>`)}
            </select>
          </div>
          <div class="filter-item">
            <label>异动类型</label>
            <select name="transferType" .value=${this.filters.transferType} @change=${this.handleInput}>
              <option value="">全部类型</option>
              ${Object.entries(TRANSFER_TYPES).map(
                ([key, value]) => html`<option value=${key}>${value}</option>`
              )}
            </select>
          </div>
        </div>
        <div class="checkbox-group">
          <label class="checkbox-item">
            <input
              type="checkbox"
              name="hasException"
              ?checked=${this.filters.hasException === 'true'}
              @change=${this.handleInput}
            />
            有异常
          </label>
          <label class="checkbox-item">
            <input
              type="checkbox"
              name="isOverdue"
              ?checked=${this.filters.isOverdue === 'true'}
              @change=${this.handleInput}
            />
            已逾期
          </label>
          <label class="checkbox-item">
            <input
              type="checkbox"
              name="isMissing"
              ?checked=${this.filters.isMissing === 'true'}
              @change=${this.handleInput}
            />
            缺材料
          </label>
        </div>
        <div class="filter-actions">
          <button class="btn btn-default" @click=${this.handleReset}>重置</button>
          <button class="btn btn-primary" @click=${this.handleSearch}>查询</button>
        </div>
      </div>
    `;
  }
}

customElements.define('filter-panel', FilterPanel);
