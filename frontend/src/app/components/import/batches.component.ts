import { Component, OnInit } from '@angular/core';
import { OrderService } from '../../services/order.service';

@Component({
  selector: 'app-import-batches',
  template: `
    <div class="page-container">
      <div class="page-header">
        <h2>导入批次列表</h2>
      </div>

      <div class="filter-card">
        <div class="filter-row">
          <div class="filter-item">
            <label>批次号</label>
            <input type="text" [(ngModel)]="keyword" placeholder="输入批次号" (keyup.enter)="loadBatches()">
          </div>
          <div class="filter-item">
            <label>数据来源</label>
            <select [(ngModel)]="source" (change)="loadBatches()">
              <option value="">全部</option>
              <option value="offline_ledger">离线台账</option>
              <option value="offline_import">离线导入</option>
              <option value="batch_import">批量导入</option>
            </select>
          </div>
          <div class="filter-item">
            <button class="btn btn-search" (click)="loadBatches()">查询</button>
            <button class="btn btn-reset" (click)="resetFilters()">重置</button>
          </div>
        </div>
      </div>

      <div class="table-card">
        <table class="data-table">
          <thead>
            <tr>
              <th>批次号</th>
              <th>数据来源</th>
              <th>类型</th>
              <th>总数</th>
              <th>成功</th>
              <th>失败</th>
              <th>导入人</th>
              <th>导入时间</th>
              <th>备注</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            <tr *ngFor="let batch of batches">
              <td class="batch-no">{{ batch.batch_no }}</td>
              <td>{{ getSourceName(batch.source) }}</td>
              <td>{{ batch.import_type }}</td>
              <td>{{ batch.total_count }}</td>
              <td class="success">{{ batch.success_count }}</td>
              <td class="fail">{{ batch.fail_count }}</td>
              <td>{{ batch.import_user }}</td>
              <td>{{ batch.import_time | slice:0:16 }}</td>
              <td>{{ batch.remark || '-' }}</td>
              <td>
                <button class="link-btn" (click)="viewDetail(batch.batch_no)">查看详情</button>
              </td>
            </tr>
            <tr *ngIf="batches.length === 0">
              <td colspan="10" class="empty-cell">暂无数据</td>
            </tr>
          </tbody>
        </table>

        <div class="pagination">
          <span class="total-text">共 {{ total }} 条记录</span>
          <div class="page-buttons">
            <button class="page-btn" [disabled]="page === 1" (click)="changePage(page - 1)">上一页</button>
            <span class="page-info">第 {{ page }} / {{ totalPages }} 页</span>
            <button class="page-btn" [disabled]="page >= totalPages" (click)="changePage(page + 1)">下一页</button>
          </div>
        </div>
      </div>

      <div class="modal-overlay" *ngIf="showDetail" (click)="showDetail = false">
        <div class="modal modal-large" (click)="$event.stopPropagation()">
          <div class="modal-header">
            <h3>批次详情 - {{ selectedBatch?.batch_no }}</h3>
            <button class="close-btn" (click)="showDetail = false">×</button>
          </div>
          <div class="modal-body">
            <div class="batch-summary">
              <div class="summary-item">
                <span class="label">数据来源</span>
                <span class="value">{{ getSourceName(selectedBatch?.source) }}</span>
              </div>
              <div class="summary-item">
                <span class="label">导入人</span>
                <span class="value">{{ selectedBatch?.import_user }}</span>
              </div>
              <div class="summary-item">
                <span class="label">导入时间</span>
                <span class="value">{{ selectedBatch?.import_time | slice:0:16 }}</span>
              </div>
              <div class="summary-item success">
                <span class="label">成功</span>
                <span class="value">{{ selectedBatch?.success_count }}</span>
              </div>
              <div class="summary-item fail">
                <span class="label">失败</span>
                <span class="value">{{ selectedBatch?.fail_count }}</span>
              </div>
            </div>
            
            <h4 class="section-title">导入的单据</h4>
            <div class="order-list">
              <div *ngFor="let order of batchOrders" class="order-item">
                <span class="order-no">{{ order.order_no }}</span>
                <span class="order-title">{{ order.title }}</span>
                <span class="status-badge" [ngClass]="'status-' + order.status">
                  {{ order.statusName }}
                </span>
                <button class="link-btn" (click)="goToOrder(order.id)">查看</button>
              </div>
              <div *ngIf="batchOrders.length === 0" class="empty-text">暂无单据</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  `,
  styles: [`
    .page-container {
      display: flex;
      flex-direction: column;
      gap: 16px;
    }
    .page-header h2 {
      margin: 0;
      font-size: 18px;
    }
    .filter-card, .table-card {
      background: #fff;
      border-radius: 8px;
      padding: 16px;
      box-shadow: 0 1px 2px rgba(0,0,0,0.06);
    }
    .filter-row {
      display: flex;
      gap: 16px;
      align-items: flex-end;
    }
    .filter-item {
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    .filter-item label {
      font-size: 12px;
      color: #666;
    }
    .filter-item input, .filter-item select {
      padding: 8px 12px;
      border: 1px solid #d9d9d9;
      border-radius: 4px;
      font-size: 13px;
      min-width: 180px;
    }
    .btn {
      padding: 8px 16px;
      border-radius: 4px;
      cursor: pointer;
      font-size: 13px;
      border: none;
    }
    .btn-search {
      background: #1890ff;
      color: #fff;
    }
    .btn-reset {
      background: #f0f0f0;
      color: #666;
    }
    .data-table {
      width: 100%;
      border-collapse: collapse;
    }
    .data-table th {
      background: #fafafa;
      padding: 12px;
      text-align: left;
      font-size: 13px;
      color: #666;
      border-bottom: 1px solid #f0f0f0;
    }
    .data-table td {
      padding: 12px;
      border-bottom: 1px solid #f0f0f0;
      font-size: 13px;
    }
    .batch-no {
      font-family: monospace;
      color: #1890ff;
    }
    .success { color: #52c41a; font-weight: 500; }
    .fail { color: #ff4d4f; font-weight: 500; }
    .link-btn {
      background: none;
      border: none;
      color: #1890ff;
      cursor: pointer;
      padding: 4px 8px;
      font-size: 13px;
    }
    .empty-cell {
      text-align: center;
      color: #999;
      padding: 40px !important;
    }
    .pagination {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding-top: 16px;
      border-top: 1px solid #f0f0f0;
      margin-top: 16px;
    }
    .total-text { font-size: 13px; color: #666; }
    .page-buttons { display: flex; align-items: center; gap: 12px; }
    .page-btn {
      padding: 6px 12px;
      border: 1px solid #d9d9d9;
      background: #fff;
      border-radius: 4px;
      cursor: pointer;
      font-size: 12px;
    }
    .page-btn:disabled { opacity: 0.5; cursor: not-allowed; }
    .page-info { font-size: 13px; color: #666; }
    .modal-overlay {
      position: fixed;
      top: 0; left: 0; right: 0; bottom: 0;
      background: rgba(0,0,0,0.5);
      display: flex;
      align-items: center;
      justify-content: center;
      z-index: 1000;
    }
    .modal {
      background: #fff;
      border-radius: 8px;
      width: 700px;
      max-width: 90vw;
      max-height: 80vh;
      display: flex;
      flex-direction: column;
    }
    .modal-large { width: 720px; }
    .modal-header {
      padding: 16px 20px;
      border-bottom: 1px solid #f0f0f0;
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    .modal-header h3 { margin: 0; font-size: 16px; }
    .close-btn {
      background: none;
      border: none;
      font-size: 24px;
      cursor: pointer;
      color: #999;
    }
    .modal-body {
      padding: 20px;
      overflow-y: auto;
      flex: 1;
    }
    .batch-summary {
      display: flex;
      gap: 16px;
      margin-bottom: 20px;
      padding: 16px;
      background: #fafafa;
      border-radius: 6px;
    }
    .summary-item {
      flex: 1;
      text-align: center;
    }
    .summary-item .label {
      display: block;
      font-size: 12px;
      color: #999;
      margin-bottom: 6px;
    }
    .summary-item .value {
      font-size: 15px;
      color: #333;
      font-weight: 500;
    }
    .summary-item.success .value { color: #52c41a; }
    .summary-item.fail .value { color: #ff4d4f; }
    .section-title {
      margin: 0 0 12px 0;
      font-size: 14px;
      color: #333;
    }
    .order-list {
      max-height: 300px;
      overflow-y: auto;
    }
    .order-item {
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 10px 12px;
      border-bottom: 1px solid #f0f0f0;
    }
    .order-no {
      font-family: monospace;
      color: #1890ff;
      min-width: 140px;
    }
    .order-title {
      flex: 1;
      font-size: 13px;
    }
    .status-badge {
      padding: 2px 8px;
      border-radius: 10px;
      font-size: 11px;
    }
    .status-draft { background: #f5f5f5; color: #999; }
    .status-pending_dispatch { background: #fff7e6; color: #fa8c16; }
    .status-processing { background: #e6f7ff; color: #1890ff; }
    .status-pending_review { background: #f9f0ff; color: #722ed1; }
    .status-completed { background: #f6ffed; color: #52c41a; }
    .empty-text {
      text-align: center;
      color: #999;
      padding: 20px;
      font-size: 13px;
    }
  `]
})
export class ImportBatchesComponent implements OnInit {
  batches: any[] = [];
  total = 0;
  page = 1;
  pageSize = 10;
  keyword = '';
  source = '';
  showDetail = false;
  selectedBatch: any = null;
  batchOrders: any[] = [];

  constructor(
    private orderService: OrderService
  ) {}

  get totalPages(): number {
    return Math.ceil(this.total / this.pageSize) || 1;
  }

  ngOnInit() {
    this.loadBatches();
  }

  loadBatches() {
    const params: any = {
      page: this.page,
      pageSize: this.pageSize
    };
    if (this.keyword) params.keyword = this.keyword;
    if (this.source) params.source = this.source;

    this.orderService.getImportBatches(params).subscribe(res => {
      if (res.code === 200) {
        this.batches = res.data.list;
        this.total = res.data.total;
      }
    });
  }

  resetFilters() {
    this.keyword = '';
    this.source = '';
    this.page = 1;
    this.loadBatches();
  }

  changePage(page: number) {
    if (page < 1 || page > this.totalPages) return;
    this.page = page;
    this.loadBatches();
  }

  viewDetail(batchNo: string) {
    this.orderService.getBatchOrders(batchNo).subscribe(res => {
      if (res.code === 200) {
        this.selectedBatch = res.data.batch;
        this.batchOrders = res.data.orders;
        this.showDetail = true;
      }
    });
  }

  goToOrder(id: number) {
    window.open(`#/orders/${id}`, '_blank');
  }

  getSourceName(source: string): string {
    const map: Record<string, string> = {
      manual_create: '手工创建',
      offline_ledger: '离线台账',
      offline_import: '离线导入',
      batch_import: '批量导入'
    };
    return map[source] || source || '-';
  }
}
