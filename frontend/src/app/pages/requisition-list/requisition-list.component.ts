import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { RequisitionService } from '../../services/requisition.service';
import { AuthService } from '../../services/auth.service';
import { StatusTagComponent } from '../../components/status-tag/status-tag.component';
import { WarningBadgeComponent } from '../../components/warning-badge/warning-badge.component';
import { PaginationComponent } from '../../components/pagination/pagination.component';
import { ModalComponent } from '../../components/modal/modal.component';
import {
  Requisition,
  RequisitionStatus,
  FilterStatus,
  WarningLevel,
  Statistics,
  statusLabels,
  filterStatusLabels,
  getStatusLabel,
  warningLevelLabels,
  BatchOperationResult
} from '../../models/requisition.model';
import { UserRole } from '../../models/user.model';

@Component({
  selector: 'app-requisition-list',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    StatusTagComponent,
    WarningBadgeComponent,
    PaginationComponent,
    ModalComponent
  ],
  template: `
    <div class="requisition-list">
      <div class="stat-cards">
        <div class="stat-card pending">
          <div class="stat-icon">⏳</div>
          <div class="stat-info">
            <span class="stat-value">{{ statistics.pendingVerify }}</span>
            <span class="stat-label">待核验</span>
          </div>
        </div>
        <div class="stat-card archive">
          <div class="stat-icon">📦</div>
          <div class="stat-info">
            <span class="stat-value">{{ statistics.pendingArchive }}</span>
            <span class="stat-label">待归档</span>
          </div>
        </div>
        <div class="stat-card failed">
          <div class="stat-icon">❌</div>
          <div class="stat-info">
            <span class="stat-value">{{ statistics.verifyFailed }}</span>
            <span class="stat-label">核验失败</span>
          </div>
        </div>
        <div class="stat-card completed">
          <div class="stat-icon">✅</div>
          <div class="stat-info">
            <span class="stat-value">{{ statistics.verifyCompleted }}</span>
            <span class="stat-label">核验完成</span>
          </div>
        </div>
      </div>

      <div class="filter-section">
        <div class="filter-row">
          <div class="filter-item">
            <label class="filter-label">状态</label>
            <select class="filter-select" [(ngModel)]="filters.status" (change)="loadList()">
              <option *ngFor="let label of filterStatusLabelEntries" [value]="label[0]">
                {{ label[1] }}
              </option>
            </select>
          </div>
          <div class="filter-item">
            <label class="filter-label">预警等级</label>
            <select class="filter-select" [(ngModel)]="filters.warningLevel" (change)="loadList()">
              <option [value]="''">全部</option>
              <option *ngFor="let label of warningLevelEntries" [value]="label[0]">
                {{ label[1] }}
              </option>
            </select>
          </div>
          <div class="filter-item">
            <label class="filter-label">责任人</label>
            <select class="filter-select" [(ngModel)]="filters.responsiblePerson" (change)="loadList()">
              <option [value]="''">全部</option>
              <option *ngFor="let person of responsiblePersons" [value]="person">
                {{ person }}
              </option>
            </select>
          </div>
          <div class="filter-item search-item">
            <label class="filter-label">关键词</label>
            <div class="search-box">
              <input
                type="text"
                class="filter-input"
                [(ngModel)]="filters.keyword"
                placeholder="搜索领用单号/饲料类型/责任人"
                (keyup.enter)="loadList()"
              />
              <button class="search-btn" (click)="loadList()">🔍</button>
            </div>
          </div>
        </div>
        <div class="filter-actions">
          <button class="btn btn-default" (click)="resetFilters()">重置</button>
        </div>
      </div>

      <div class="table-section">
        <div class="table-header">
          <span class="table-title">领用单列表</span>
          <div class="batch-actions" *ngIf="selectedIds.length > 0">
            <span class="selected-count">已选择 {{ selectedIds.length }} 项</span>
            <button
              *ngIf="canBatchVerify"
              class="btn btn-primary"
              (click)="showBatchVerifyModal()"
            >
              批量核验
            </button>
            <button
              *ngIf="canBatchArchive"
              class="btn btn-primary"
              (click)="showBatchArchiveModal()"
            >
              批量归档
            </button>
            <button class="btn btn-default" (click)="clearSelection()">取消选择</button>
          </div>
        </div>

        <div class="table-container">
          <table class="data-table">
            <thead>
              <tr>
                <th class="col-checkbox">
                  <input
                    type="checkbox"
                    [checked]="isAllSelected"
                    [indeterminate]="isIndeterminate"
                    (change)="toggleSelectAll()"
                  />
                </th>
                <th>领用单号</th>
                <th>饲料类型</th>
                <th>数量(kg)</th>
                <th>责任人</th>
                <th>截止时间</th>
                <th>预警等级</th>
                <th>状态</th>
                <th class="col-actions">操作</th>
              </tr>
            </thead>
            <tbody>
              <tr *ngFor="let item of list" [class.selected]="selectedIds.includes(item.id)">
                <td class="col-checkbox">
                  <input
                    type="checkbox"
                    [checked]="selectedIds.includes(item.id)"
                    (change)="toggleSelect(item.id)"
                  />
                </td>
                <td class="col-no">{{ item.requisitionNo }}</td>
                <td>{{ item.feedType }}</td>
                <td>{{ item.quantity }}</td>
                <td>{{ item.responsiblePerson }}</td>
                <td>{{ item.deadline }}</td>
                <td><app-warning-badge [level]="item.warningLevel"></app-warning-badge></td>
                <td><app-status-tag [status]="item.status" [vetVerified]="item.vetVerified"></app-status-tag></td>
                <td class="col-actions">
                  <button class="btn-link" (click)="viewDetail(item.id)">查看详情</button>
                </td>
              </tr>
              <tr *ngIf="loading" class="loading-row">
                <td colspan="9">
                  <div class="loading">加载中...</div>
                </td>
              </tr>
              <tr *ngIf="!loading && list.length === 0" class="empty-row">
                <td colspan="9">
                  <div class="empty">
                    <span class="empty-icon">📋</span>
                    <span class="empty-text">暂无数据</span>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <app-pagination
          [currentPage]="page"
          [pageSize]="pageSize"
          [total]="total"
          (pageChange)="onPageChange($event)"
          (pageSizeChange)="onPageSizeChange($event)"
        ></app-pagination>
      </div>

      <app-modal
        [visible]="showBatchVerify"
        title="批量核验确认"
        (close)="showBatchVerify = false"
        (cancel)="showBatchVerify = false"
        (confirm)="onBatchVerify()"
        [confirmDisabled]="batchLoading"
      >
        <div class="batch-confirm">
          <p>确定要对选中的 <strong>{{ selectedIds.length }}</strong> 条领用单进行核验吗？</p>
          <p class="tip">系统将自动核验证据完整性，只选择未核验（vetVerified=false）的单据，不满足条件的单据将被跳过。</p>
        </div>
      </app-modal>

      <app-modal
        [visible]="showBatchArchive"
        title="批量归档确认"
        (close)="showBatchArchive = false"
        (cancel)="showBatchArchive = false"
        (confirm)="onBatchArchive()"
        [confirmDisabled]="batchLoading"
      >
        <div class="batch-confirm">
          <p>确定要对选中的 <strong>{{ selectedIds.length }}</strong> 条领用单进行归档吗？</p>
          <p class="tip">只有已完成核验（待归档状态）的单据才能归档。</p>
        </div>
      </app-modal>

      <app-modal
        [visible]="showBatchResult"
        title="批量操作结果"
        size="large"
        [cancelText]="'关闭'"
        [confirmText]="'确定'"
        (close)="showBatchResult = false"
        (cancel)="showBatchResult = false"
        (confirm)="showBatchResult = false"
      >
        <div class="batch-result">
          <div class="result-summary">
            <div class="result-item success">
              <span class="result-icon">✅</span>
              <span class="result-count">{{ batchResult?.successCount || 0 }}</span>
              <span class="result-label">成功</span>
            </div>
            <div class="result-item failed">
              <span class="result-icon">❌</span>
              <span class="result-count">{{ batchResult?.failCount || 0 }}</span>
              <span class="result-label">失败</span>
            </div>
            <div class="result-item total">
              <span class="result-icon">📊</span>
              <span class="result-count">{{ (batchResult?.successCount || 0) + (batchResult?.failCount || 0) }}</span>
              <span class="result-label">总计</span>
            </div>
          </div>
          <div class="failures-list" *ngIf="batchResult && batchResult.errors && batchResult.errors.length > 0">
            <h4>失败详情</h4>
            <table class="failures-table">
              <thead>
                <tr>
                  <th>领用单号</th>
                  <th>失败原因</th>
                </tr>
              </thead>
              <tbody>
                <tr *ngFor="let failure of batchResult.errors">
                  <td class="fail-no">{{ failure.requisitionNo }}</td>
                  <td class="fail-reason">{{ failure.message }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </app-modal>
    </div>
  `,
  styles: [`
    .requisition-list {
      display: flex;
      flex-direction: column;
      gap: 16px;
    }
    .stat-cards {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 16px;
    }
    .stat-card {
      background: #fff;
      border-radius: 8px;
      padding: 20px;
      display: flex;
      align-items: center;
      gap: 16px;
      box-shadow: 0 1px 2px rgba(0, 0, 0, 0.03);
    }
    .stat-icon {
      font-size: 36px;
      width: 64px;
      height: 64px;
      border-radius: 12px;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .stat-card.pending .stat-icon {
      background: #e6f7ff;
    }
    .stat-card.archive .stat-icon {
      background: #fff7e6;
    }
    .stat-card.failed .stat-icon {
      background: #fff1f0;
    }
    .stat-card.completed .stat-icon {
      background: #f6ffed;
    }
    .stat-info {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .stat-value {
      font-size: 28px;
      font-weight: 600;
      color: #262626;
    }
    .stat-label {
      font-size: 14px;
      color: #8c8c8c;
    }
    .filter-section {
      background: #fff;
      border-radius: 8px;
      padding: 20px;
    }
    .filter-row {
      display: flex;
      flex-wrap: wrap;
      gap: 16px;
      margin-bottom: 16px;
    }
    .filter-item {
      display: flex;
      flex-direction: column;
      gap: 6px;
      min-width: 160px;
    }
    .filter-item.search-item {
      flex: 1;
      min-width: 280px;
    }
    .filter-label {
      font-size: 13px;
      color: #595959;
    }
    .filter-select,
    .filter-input {
      padding: 8px 12px;
      border: 1px solid #d9d9d9;
      border-radius: 6px;
      font-size: 14px;
      transition: all 0.3s;
    }
    .filter-select:focus,
    .filter-input:focus {
      outline: none;
      border-color: #1890ff;
      box-shadow: 0 0 0 2px rgba(24, 144, 255, 0.2);
    }
    .search-box {
      display: flex;
      gap: 0;
    }
    .search-box .filter-input {
      flex: 1;
      border-right: none;
      border-radius: 6px 0 0 6px;
    }
    .search-btn {
      padding: 8px 16px;
      background: #1890ff;
      border: 1px solid #1890ff;
      border-radius: 0 6px 6px 0;
      color: #fff;
      cursor: pointer;
      font-size: 14px;
    }
    .search-btn:hover {
      background: #40a9ff;
      border-color: #40a9ff;
    }
    .filter-actions {
      display: flex;
      justify-content: flex-end;
    }
    .btn {
      padding: 8px 16px;
      border-radius: 6px;
      font-size: 14px;
      cursor: pointer;
      border: 1px solid transparent;
      transition: all 0.3s;
    }
    .btn-default {
      background: #fff;
      border-color: #d9d9d9;
      color: #262626;
    }
    .btn-default:hover {
      border-color: #1890ff;
      color: #1890ff;
    }
    .btn-primary {
      background: #1890ff;
      border-color: #1890ff;
      color: #fff;
    }
    .btn-primary:hover:not([disabled]) {
      background: #40a9ff;
      border-color: #40a9ff;
    }
    .btn-primary[disabled] {
      background: #d9d9d9;
      border-color: #d9d9d9;
      cursor: not-allowed;
    }
    .table-section {
      background: #fff;
      border-radius: 8px;
      overflow: hidden;
    }
    .table-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 16px 20px;
      border-bottom: 1px solid #f0f0f0;
    }
    .table-title {
      font-size: 16px;
      font-weight: 600;
      color: #262626;
    }
    .batch-actions {
      display: flex;
      align-items: center;
      gap: 12px;
    }
    .selected-count {
      font-size: 13px;
      color: #595959;
    }
    .table-container {
      overflow-x: auto;
    }
    .data-table {
      width: 100%;
      border-collapse: collapse;
    }
    .data-table th,
    .data-table td {
      padding: 12px 16px;
      text-align: left;
      border-bottom: 1px solid #f0f0f0;
    }
    .data-table th {
      background: #fafafa;
      font-weight: 600;
      font-size: 13px;
      color: #595959;
    }
    .data-table tbody tr:hover {
      background: #fafafa;
    }
    .data-table tbody tr.selected {
      background: #e6f7ff;
    }
    .col-checkbox {
      width: 48px;
      text-align: center !important;
    }
    .col-no {
      color: #1890ff;
      font-weight: 500;
    }
    .col-actions {
      width: 100px;
    }
    .btn-link {
      background: none;
      border: none;
      color: #1890ff;
      font-size: 13px;
      cursor: pointer;
      padding: 4px 8px;
      border-radius: 4px;
    }
    .btn-link:hover {
      background: #e6f7ff;
    }
    .loading-row td,
    .empty-row td {
      text-align: center;
      padding: 48px 16px;
    }
    .loading {
      color: #8c8c8c;
      font-size: 14px;
    }
    .empty {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 8px;
    }
    .empty-icon {
      font-size: 40px;
      opacity: 0.3;
    }
    .empty-text {
      color: #bfbfbf;
      font-size: 14px;
    }
    .batch-confirm p {
      margin: 0 0 12px 0;
      font-size: 14px;
      color: #262626;
    }
    .batch-confirm .tip {
      color: #8c8c8c;
      font-size: 13px;
      background: #fafafa;
      padding: 10px 12px;
      border-radius: 4px;
      margin: 0;
    }
    .batch-result {
      padding: 8px 0;
    }
    .result-summary {
      display: flex;
      gap: 24px;
      margin-bottom: 24px;
      padding-bottom: 20px;
      border-bottom: 1px solid #f0f0f0;
    }
    .result-item {
      flex: 1;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 8px;
      padding: 16px;
      border-radius: 8px;
      background: #fafafa;
    }
    .result-icon {
      font-size: 24px;
    }
    .result-count {
      font-size: 24px;
      font-weight: 600;
    }
    .result-item.success .result-count {
      color: #52c41a;
    }
    .result-item.failed .result-count {
      color: #ff4d4f;
    }
    .result-item.total .result-count {
      color: #1890ff;
    }
    .result-label {
      font-size: 13px;
      color: #8c8c8c;
    }
    .failures-list h4 {
      margin: 0 0 12px 0;
      font-size: 14px;
      font-weight: 600;
      color: #262626;
    }
    .failures-table {
      width: 100%;
      border-collapse: collapse;
    }
    .failures-table th,
    .failures-table td {
      padding: 10px 12px;
      text-align: left;
      border-bottom: 1px solid #f0f0f0;
      font-size: 13px;
    }
    .failures-table th {
      background: #fafafa;
      font-weight: 500;
      color: #595959;
    }
    .fail-no {
      color: #1890ff;
      font-family: monospace;
    }
    .fail-reason {
      color: #ff4d4f;
    }
    @media (max-width: 1024px) {
      .stat-cards {
        grid-template-columns: 1fr;
      }
    }
  `]
})
export class RequisitionListComponent implements OnInit {
  list: Requisition[] = [];
  statistics: Statistics = { pendingVerify: 0, pendingArchive: 0, verifyFailed: 0, verifyCompleted: 0 };
  loading = false;
  page = 1;
  pageSize = 10;
  total = 0;

  filters = {
    status: 'ALL' as FilterStatus,
    warningLevel: '' as WarningLevel | '',
    responsiblePerson: '',
    keyword: ''
  };

  selectedIds: number[] = [];
  responsiblePersons: string[] = [];

  showBatchVerify = false;
  showBatchArchive = false;
  showBatchResult = false;
  batchLoading = false;
  batchResult: BatchOperationResult | null = null;

  filterStatusLabelEntries = Object.entries(filterStatusLabels);
  warningLevelEntries = Object.entries(warningLevelLabels);

  constructor(
    private requisitionService: RequisitionService,
    private authService: AuthService,
    private router: Router
  ) {}

  get canBatchVerify(): boolean {
    return this.authService.hasRole('VET_MANAGER');
  }

  get canBatchArchive(): boolean {
    return this.authService.hasRole('FARM_MANAGER');
  }

  get isAllSelected(): boolean {
    return this.list.length > 0 && this.list.every(item => this.selectedIds.includes(item.id));
  }

  get isIndeterminate(): boolean {
    return this.selectedIds.length > 0 && !this.isAllSelected;
  }

  ngOnInit(): void {
    this.loadStatistics();
    this.loadList();
    this.loadResponsiblePersons();
  }

  loadStatistics(): void {
    this.requisitionService.getStatistics().subscribe(stats => {
      this.statistics = stats;
    });
  }

  loadResponsiblePersons(): void {
    this.requisitionService.getAllResponsiblePersons().subscribe(persons => {
      this.responsiblePersons = persons;
    });
  }

  loadList(): void {
    this.loading = true;
    const query: any = {
      page: this.page,
      pageSize: this.pageSize
    };
    if (this.filters.status === 'PENDING_ARCHIVE') {
      query.pendingArchive = true;
    } else if (this.filters.status && this.filters.status !== 'ALL') {
      query.status = this.filters.status;
    }
    if (this.filters.warningLevel) query.warningLevel = this.filters.warningLevel;
    if (this.filters.responsiblePerson) query.responsiblePerson = this.filters.responsiblePerson;
    if (this.filters.keyword) query.keyword = this.filters.keyword;

    this.requisitionService.getList(query).subscribe(response => {
      this.list = response.list;
      this.total = response.total;
      this.loading = false;
    });
  }

  resetFilters(): void {
    this.filters = {
      status: 'ALL',
      warningLevel: '',
      responsiblePerson: '',
      keyword: ''
    };
    this.page = 1;
    this.loadList();
  }

  onPageChange(page: number): void {
    this.page = page;
    this.loadList();
  }

  onPageSizeChange(size: number): void {
    this.pageSize = size;
    this.page = 1;
    this.loadList();
  }

  toggleSelect(id: number): void {
    const index = this.selectedIds.indexOf(id);
    if (index > -1) {
      this.selectedIds.splice(index, 1);
    } else {
      this.selectedIds.push(id);
    }
  }

  toggleSelectAll(): void {
    if (this.isAllSelected) {
      this.selectedIds = [];
    } else {
      this.selectedIds = this.list.map(item => item.id);
    }
  }

  clearSelection(): void {
    this.selectedIds = [];
  }

  viewDetail(id: number): void {
    this.router.navigate(['/requisitions', id]);
  }

  showBatchVerifyModal(): void {
    this.showBatchVerify = true;
  }

  showBatchArchiveModal(): void {
    this.showBatchArchive = true;
  }

  onBatchVerify(): void {
    this.batchLoading = true;
    this.requisitionService.batchVerify(this.selectedIds).subscribe(result => {
      this.batchResult = result;
      this.batchLoading = false;
      this.showBatchVerify = false;
      this.showBatchResult = true;
      this.selectedIds = [];
      this.loadList();
      this.loadStatistics();
    });
  }

  onBatchArchive(): void {
    this.batchLoading = true;
    this.requisitionService.batchArchive(this.selectedIds).subscribe(result => {
      this.batchResult = result;
      this.batchLoading = false;
      this.showBatchArchive = false;
      this.showBatchResult = true;
      this.selectedIds = [];
      this.loadList();
      this.loadStatistics();
    });
  }
}
