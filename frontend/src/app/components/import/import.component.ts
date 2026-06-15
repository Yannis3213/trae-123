import { Component } from '@angular/core';
import { OrderService } from '../../services/order.service';

@Component({
  selector: 'app-import',
  template: `
    <div class="import-container">
      <div class="page-header">
        <h2>批量导入器材借用单</h2>
      </div>

      <div class="import-card">
        <div class="import-section">
          <h3>📥 导入方式</h3>
          <p class="import-desc">
            支持从离线台账批量导入器材借用单数据，系统会自动校验重复和冲突数据。
          </p>
          
          <div class="import-methods">
            <div class="import-method active">
              <div class="method-icon">📋</div>
              <div class="method-info">
                <h4>离线台账导入</h4>
                <p>导入线下登记的器材借用台账</p>
              </div>
            </div>
          </div>
        </div>

        <div class="import-section">
          <h3>📝 数据预览（演示数据）</h3>
          <p class="section-desc">以下为模拟导入的演示数据，点击「开始导入」可执行导入操作。</p>
          
          <div class="preview-table">
            <table>
              <thead>
                <tr>
                  <th>标题</th>
                  <th>申请人</th>
                  <th>场馆</th>
                  <th>借用日期</th>
                  <th>离线台账号</th>
                  <th>器材数</th>
                  <th>状态</th>
                </tr>
              </thead>
              <tbody>
                <tr *ngFor="let item of previewData; let i = index">
                  <td>{{ item.title }}</td>
                  <td>{{ item.applicant }}</td>
                  <td>{{ item.venue }}</td>
                  <td>{{ item.borrow_date }}</td>
                  <td class="ledger-no">{{ item.offline_ledger_no || '-' }}</td>
                  <td>{{ item.items?.length || 0 }}</td>
                  <td>
                    <span class="preview-tag" [ngClass]="item.importStatus">
                      {{ item.importStatus === 'will_success' ? '预计成功' : '预计冲突' }}
                    </span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <div class="import-section">
          <h3>⚙️ 导入设置</h3>
          <div class="settings-grid">
            <div class="setting-item">
              <label>数据来源</label>
              <select [(ngModel)]="importSource">
                <option value="offline_import">离线台账</option>
                <option value="batch_import">批量录入</option>
              </select>
            </div>
            <div class="setting-item full-width">
              <label>导入备注</label>
              <textarea [(ngModel)]="importRemark" rows="2" placeholder="请输入导入备注信息..."></textarea>
            </div>
          </div>
        </div>

        <div class="import-actions">
          <button class="btn btn-primary btn-large" (click)="doImport()" [disabled]="importing">
            {{ importing ? '导入中...' : '🚀 开始导入' }}
          </button>
          <button class="btn btn-large" (click)="addDemoData()">+ 添加更多演示数据</button>
        </div>
      </div>

      <div class="result-card" *ngIf="importResult">
        <h3>📊 导入结果</h3>
        <div class="result-summary">
          <div class="result-stat success">
            <span class="stat-number">{{ importResult.successCount }}</span>
            <span class="stat-label">成功</span>
          </div>
          <div class="result-stat fail">
            <span class="stat-number">{{ importResult.failCount }}</span>
            <span class="stat-label">失败</span>
          </div>
          <div class="result-stat total">
            <span class="stat-number">{{ importResult.total }}</span>
            <span class="stat-label">总计</span>
          </div>
        </div>
        
        <div class="batch-info">
          <span>批次号：</span>
          <span class="batch-no">{{ importResult.batchNo }}</span>
          <button 
            *ngIf="getFailedRows().length > 0"
            class="btn btn-small btn-warning"
            style="margin-left: auto;"
            (click)="retryFailed()"
          >
            重新导入失败项 ({{ getFailedRows().length }})
          </button>
        </div>

        <div class="result-filters">
          <button 
            class="filter-btn" 
            [class.active]="resultFilter === 'all'"
            (click)="resultFilter = 'all'"
          >全部</button>
          <button 
            class="filter-btn" 
            [class.active]="resultFilter === 'success'"
            (click)="resultFilter = 'success'"
          >成功</button>
          <button 
            class="filter-btn" 
            [class.active]="resultFilter === 'fail'"
            (click)="resultFilter = 'fail'"
          >失败</button>
        </div>

        <div class="result-detail">
          <h4>详细结果</h4>
          <div class="result-list">
            <div 
              *ngFor="let item of getFilteredResults()" 
              class="result-item"
              [ngClass]="item.success ? 'success' : 'fail'"
            >
              <span class="result-index">第 {{ item.rowNo || (item.index + 1) }} 条</span>
              <span class="result-status">{{ item.success ? '✓ 成功' : '✗ 失败' }}</span>
              <span class="result-order" *ngIf="item.orderNo">{{ item.orderNo }}</span>
              <span class="result-message">{{ item.message }}</span>
              <span *ngIf="item.errorCode" class="result-code">{{ item.errorCode }}</span>
              <span *ngIf="item.errorType" class="result-type">{{ getErrorTypeName(item.errorType) }}</span>
              <button 
                *ngIf="!item.success && item.index !== undefined"
                class="link-btn"
                (click)="removeRow(item.index)"
              >移除</button>
            </div>
          </div>
        </div>
      </div>
    </div>
  `,
  styles: [`
    .import-container {
      max-width: 900px;
      margin: 0 auto;
      display: flex;
      flex-direction: column;
      gap: 16px;
    }
    .page-header h2 {
      margin: 0;
      font-size: 18px;
    }
    .import-card, .result-card {
      background: #fff;
      border-radius: 8px;
      padding: 24px;
      box-shadow: 0 1px 2px rgba(0,0,0,0.06);
    }
    .import-section {
      margin-bottom: 24px;
      padding-bottom: 24px;
      border-bottom: 1px solid #f0f0f0;
    }
    .import-section:last-child {
      border-bottom: none;
      margin-bottom: 0;
      padding-bottom: 0;
    }
    .import-section h3 {
      margin: 0 0 12px 0;
      font-size: 15px;
    }
    .import-desc, .section-desc {
      font-size: 13px;
      color: #666;
      margin: 0 0 16px 0;
    }
    .import-methods {
      display: flex;
      gap: 16px;
    }
    .import-method {
      flex: 1;
      display: flex;
      gap: 12px;
      padding: 16px;
      border: 2px solid #f0f0f0;
      border-radius: 8px;
      cursor: pointer;
      transition: all 0.2s;
    }
    .import-method:hover {
      border-color: #1890ff;
    }
    .import-method.active {
      border-color: #1890ff;
      background: #e6f7ff;
    }
    .method-icon {
      font-size: 32px;
    }
    .method-info h4 {
      margin: 0 0 4px 0;
      font-size: 14px;
    }
    .method-info p {
      margin: 0;
      font-size: 12px;
      color: #999;
    }
    .preview-table {
      max-height: 300px;
      overflow-y: auto;
      border: 1px solid #f0f0f0;
      border-radius: 4px;
    }
    .preview-table table {
      width: 100%;
      border-collapse: collapse;
    }
    .preview-table th {
      background: #fafafa;
      padding: 10px;
      text-align: left;
      font-size: 12px;
      color: #666;
      border-bottom: 1px solid #f0f0f0;
      position: sticky;
      top: 0;
    }
    .preview-table td {
      padding: 10px;
      border-bottom: 1px solid #f0f0f0;
      font-size: 13px;
    }
    .ledger-no {
      font-family: monospace;
      color: #1890ff;
    }
    .preview-tag {
      display: inline-block;
      padding: 2px 8px;
      border-radius: 10px;
      font-size: 11px;
    }
    .will_success {
      background: #f6ffed;
      color: #52c41a;
    }
    .will_conflict {
      background: #fff1f0;
      color: #ff4d4f;
    }
    .settings-grid {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 16px;
    }
    .setting-item {
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    .setting-item.full-width {
      grid-column: span 2;
    }
    .setting-item label {
      font-size: 13px;
      color: #666;
    }
    .setting-item select,
    .setting-item textarea {
      padding: 8px 12px;
      border: 1px solid #d9d9d9;
      border-radius: 4px;
      font-size: 13px;
    }
    .import-actions {
      display: flex;
      gap: 12px;
      justify-content: center;
      padding-top: 24px;
      border-top: 1px solid #f0f0f0;
      margin-top: 24px;
    }
    .btn {
      padding: 8px 20px;
      border-radius: 4px;
      border: 1px solid #d9d9d9;
      cursor: pointer;
      font-size: 14px;
      background: #fff;
    }
    .btn:hover {
      border-color: #1890ff;
      color: #1890ff;
    }
    .btn-primary {
      background: #1890ff;
      border-color: #1890ff;
      color: #fff;
    }
    .btn-primary:hover {
      background: #40a9ff;
      border-color: #40a9ff;
      color: #fff;
    }
    .btn-large {
      padding: 12px 28px;
      font-size: 15px;
    }
    .btn:disabled {
      opacity: 0.6;
      cursor: not-allowed;
    }
    .result-card h3 {
      margin: 0 0 16px 0;
      font-size: 15px;
    }
    .result-summary {
      display: flex;
      gap: 24px;
      margin-bottom: 20px;
    }
    .result-stat {
      flex: 1;
      text-align: center;
      padding: 20px;
      border-radius: 8px;
    }
    .result-stat.success {
      background: #f6ffed;
      border: 1px solid #b7eb8f;
    }
    .result-stat.fail {
      background: #fff1f0;
      border: 1px solid #ffa39e;
    }
    .result-stat.total {
      background: #e6f7ff;
      border: 1px solid #91d5ff;
    }
    .stat-number {
      display: block;
      font-size: 32px;
      font-weight: 600;
    }
    .success .stat-number { color: #52c41a; }
    .fail .stat-number { color: #ff4d4f; }
    .total .stat-number { color: #1890ff; }
    .stat-label {
      font-size: 13px;
      color: #666;
    }
    .batch-info {
      padding: 12px 16px;
      background: #fafafa;
      border-radius: 6px;
      margin-bottom: 16px;
      font-size: 13px;
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .batch-no {
      font-family: monospace;
      color: #1890ff;
      font-weight: 500;
    }
    .result-filters {
      display: flex;
      gap: 8px;
      margin-bottom: 12px;
    }
    .filter-btn {
      padding: 4px 12px;
      border: 1px solid #d9d9d9;
      background: #fff;
      border-radius: 4px;
      cursor: pointer;
      font-size: 12px;
      transition: all 0.2s;
    }
    .filter-btn:hover {
      border-color: #1890ff;
      color: #1890ff;
    }
    .filter-btn.active {
      background: #1890ff;
      border-color: #1890ff;
      color: #fff;
    }
    .result-detail h4 {
      margin: 0 0 12px 0;
      font-size: 14px;
    }
    .result-list {
      max-height: 250px;
      overflow-y: auto;
    }
    .result-item {
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 10px 12px;
      border-radius: 4px;
      margin-bottom: 6px;
      font-size: 13px;
    }
    .result-item.success {
      background: #f6ffed;
      border: 1px solid #b7eb8f;
    }
    .result-item.fail {
      background: #fff1f0;
      border: 1px solid #ffa39e;
    }
    .result-index {
      min-width: 60px;
      color: #666;
    }
    .result-status {
      min-width: 60px;
      font-weight: 500;
    }
    .success .result-status { color: #52c41a; }
    .fail .result-status { color: #ff4d4f; }
    .result-order {
      min-width: 120px;
      font-family: monospace;
      color: #1890ff;
    }
    .result-message {
      flex: 1;
      color: #666;
      font-size: 12px;
    }
    .result-code {
      font-size: 11px;
      padding: 2px 6px;
      background: #f5f5f5;
      border-radius: 3px;
      color: #999;
      font-family: monospace;
    }
    .result-type {
      font-size: 11px;
      padding: 2px 8px;
      border-radius: 10px;
      background: #e6f7ff;
      color: #1890ff;
    }
    .link-btn {
      background: none;
      border: none;
      color: #ff4d4f;
      cursor: pointer;
      padding: 2px 6px;
      font-size: 12px;
    }
    .link-btn:hover {
      text-decoration: underline;
    }
    .btn-small {
      padding: 4px 12px;
      font-size: 12px;
    }
    .btn-warning {
      background: #faad14;
      border-color: #faad14;
      color: #fff;
    }
    .btn-warning:hover {
      background: #ffc53d;
      border-color: #ffc53d;
      color: #fff;
    }
  `]
})
export class ImportComponent {
  importSource = 'offline_import';
  importRemark = '';
  importing = false;
  importResult: any = null;
  resultFilter: 'all' | 'success' | 'fail' = 'all';
  failedIndices: number[] = [];

  previewData: any[] = [
    {
      title: '网球场会员活动器材借用',
      applicant: '钱会员',
      venue: '网球场',
      borrow_date: '2024-06-15',
      offline_ledger_no: 'OFFLINE-NEW-001',
      importStatus: 'will_success',
      items: [
        { equipment_name: '网球拍', quantity: 4, unit: '支', unit_price: 280 },
        { equipment_name: '网球', quantity: 2, unit: '筒', unit_price: 50 }
      ]
    },
    {
      title: '健身房团课器材借用',
      applicant: '韩教练',
      venue: '健身房',
      borrow_date: '2024-06-15',
      offline_ledger_no: 'OFFLINE-NEW-002',
      importStatus: 'will_success',
      items: [
        { equipment_name: '瑜伽垫', quantity: 10, unit: '张', unit_price: 80 },
        { equipment_name: '哑铃', quantity: 5, unit: '对', unit_price: 180 }
      ]
    },
    {
      title: '篮球馆比赛器材借用（重复）',
      applicant: '刘教练',
      venue: '篮球馆',
      borrow_date: '2024-06-01',
      offline_ledger_no: 'OFFLINE-001',
      importStatus: 'will_conflict',
      items: [
        { equipment_name: '篮球', quantity: 3, unit: '个', unit_price: 200 }
      ]
    }
  ];

  constructor(private orderService: OrderService) {}

  addDemoData() {
    const newItem = {
      title: `新增演示单据-${this.previewData.length + 1}`,
      applicant: '演示申请人',
      venue: '羽毛球馆',
      borrow_date: '2024-06-15',
      offline_ledger_no: `OFFLINE-DEMO-${Date.now()}`,
      importStatus: 'will_success',
      items: [
        { equipment_name: '羽毛球拍', quantity: 2, unit: '支', unit_price: 150 }
      ]
    };
    this.previewData.push(newItem);
  }

  doImport() {
    this.importing = true;
    this.importResult = null;

    const orders = this.previewData.map(item => ({
      title: item.title,
      applicant: item.applicant,
      venue: item.venue,
      borrow_date: item.borrow_date,
      offline_ledger_no: item.offline_ledger_no,
      priority: 'normal',
      items: item.items
    }));

    this.orderService.importOrders(orders, this.importSource, this.importRemark).subscribe({
      next: (res) => {
        this.importing = false;
        if (res.code === 200) {
          this.importResult = res.data;
          this.failedIndices = res.data.results
            .filter((r: any) => !r.success && r.index !== undefined)
            .map((r: any) => r.index);
        } else {
          alert(res.message || '导入失败');
        }
      },
      error: (err) => {
        this.importing = false;
        alert(err.error?.message || '导入失败');
      }
    });
  }

  getFilteredResults(): any[] {
    if (!this.importResult?.results) return [];
    if (this.resultFilter === 'all') return this.importResult.results;
    return this.importResult.results.filter((r: any) => 
      this.resultFilter === 'success' ? r.success : !r.success
    );
  }

  getFailedRows(): any[] {
    if (!this.importResult?.results) return [];
    return this.importResult.results.filter((r: any) => !r.success);
  }

  getErrorTypeName(type: string): string {
    const map: Record<string, string> = {
      duplicate_import: '重复导入',
      online_offline_conflict: '线上线下冲突',
      overwrite_blocked: '覆盖被阻止',
      validation_error: '数据校验错误',
      date_validation: '日期校验错误',
      item_validation: '明细校验错误',
      system_error: '系统错误'
    };
    return map[type] || type;
  }

  removeRow(index: number) {
    this.previewData.splice(index, 1);
    this.failedIndices = this.failedIndices.filter(i => i !== index)
      .map(i => i > index ? i - 1 : i);
  }

  retryFailed() {
    const failedData = this.failedIndices.map(i => this.previewData[i]).filter(Boolean);
    if (failedData.length === 0) {
      alert('没有可重试的失败项');
      return;
    }
    this.previewData = failedData;
    this.importResult = null;
    this.failedIndices = [];
    this.resultFilter = 'all';
  }
}
