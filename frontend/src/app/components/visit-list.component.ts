import { Component, Input, Output, EventEmitter, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import {
  VisitRecord,
  VisitStatus,
  VisitStatusDisplay,
  VisitStatusColor,
  RiskLevel,
  RiskLevelDisplay,
  RiskLevelColor,
  VerificationStatus,
  VerificationStatusDisplay,
  Role,
  RoleDisplay,
  PaginatedResponse,
  VisitRecordQuery,
} from '../models/types';

@Component({
  selector: 'visit-list',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  template: `
    <div class="list-container">
      <div class="list-toolbar">
        <div class="toolbar-left">
          <h2 class="page-title">{{ title }}</h2>
          <span class="page-desc">{{ description }}</span>
        </div>
        <div class="toolbar-actions">
          <ng-content select="[actions]"></ng-content>
        </div>
      </div>

      <div class="filter-bar">
        <div class="filter-item">
          <label>状态</label>
          <select [(ngModel)]="filterStatus" (change)="onFilterChange()">
            <option [ngValue]="null">全部</option>
            <option *ngFor="let s of statuses" [ngValue]="s">
              {{ VisitStatusDisplay[s] }}
            </option>
          </select>
        </div>
        <div class="filter-item">
          <label>风险等级</label>
          <select [(ngModel)]="filterRisk" (change)="onFilterChange()">
            <option [ngValue]="null">全部</option>
            <option *ngFor="let r of risks" [ngValue]="r">
              {{ RiskLevelDisplay[r] }}
            </option>
          </select>
        </div>
        <div class="filter-item" *ngIf="showBatchFilter">
          <label>批次号</label>
          <input type="text" [(ngModel)]="filterBatch" (keyup.enter)="onFilterChange()" placeholder="输入批次号回车搜索" />
        </div>
        <div class="filter-item">
          <label>关键词</label>
          <input type="text" [(ngModel)]="filterKeyword" (keyup.enter)="onFilterChange()" placeholder="走访人/被走访人/身份证号" />
        </div>
        <div class="filter-item checkbox-filter">
          <label>
            <input type="checkbox" [(ngModel)]="filterOverdue" (change)="onFilterChange()" />
            仅看超时逾期
          </label>
        </div>
        <div class="filter-item checkbox-filter">
          <label>
            <input type="checkbox" [(ngModel)]="filterMissing" (change)="onFilterChange()" />
            仅看缺材料
          </label>
        </div>
      </div>

      <div class="batch-toolbar" *ngIf="showBatchActions && selectedIds.length > 0">
        <span class="batch-info">已选择 {{ selectedIds.length }} 条记录</span>
        <ng-content select="[batch-actions]"></ng-content>
        <button class="btn btn-ghost" (click)="clearSelection()">取消选择</button>
      </div>

      <div class="table-wrapper" *ngIf="data">
        <table class="visit-table">
          <thead>
            <tr>
              <th class="col-check" *ngIf="showCheckbox">
                <input type="checkbox" [checked]="allSelected" (change)="toggleSelectAll()" />
              </th>
              <th>走访日期</th>
              <th>走访人</th>
              <th>被走访人</th>
              <th>走访事由</th>
              <th>状态</th>
              <th>风险等级</th>
              <th>核验状态</th>
              <th>当前处理人</th>
              <th>批次/来源</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            <tr *ngFor="let record of data.items" [class.has-warning]="record.is_overdue || record.has_missing_materials">
              <td class="col-check" *ngIf="showCheckbox">
                <input
                  type="checkbox"
                  [checked]="selectedIds.includes(record.id)"
                  (change)="toggleSelect(record.id)"
                  [disabled]="!canSelect(record)"
                />
              </td>
              <td>{{ record.visit_date | slice:0:10 }}</td>
              <td>
                <div>{{ record.visitor_name }}</div>
                <div class="sub-text">{{ record.visitor_id_card | slice:0:6 }}...</div>
              </td>
              <td>
                <div>{{ record.visited_person }}</div>
                <div class="sub-text">{{ record.visited_address }}</div>
              </td>
              <td class="purpose">{{ record.visit_purpose }}</td>
              <td>
                <span class="status-badge" [style.background]="VisitStatusColor[record.status]">
                  {{ VisitStatusDisplay[record.status] }}
                </span>
                <span *ngIf="record.is_overdue" class="warn-tag overdue">超时</span>
                <span *ngIf="record.has_missing_materials" class="warn-tag missing">缺材料</span>
              </td>
              <td>
                <span class="risk-tag" [style.color]="RiskLevelColor[record.risk_level]" [style.border-color]="RiskLevelColor[record.risk_level]">
                  {{ RiskLevelDisplay[record.risk_level] }}
                </span>
              </td>
              <td>{{ VerificationStatusDisplay[record.verification_status] }}</td>
              <td>{{ record.current_handler_name || '—' }}</td>
              <td>
                <div *ngIf="record.batch_id" class="batch-tag">#{{ record.batch_id }}</div>
                <div class="sub-text">{{ record.source }}</div>
              </td>
              <td>
                <a class="action-link" [routerLink]="['/detail', record.id]">查看详情</a>
                <ng-container *ngTemplateOutlet="rowActions; context: { $implicit: record }"></ng-container>
              </td>
            </tr>
            <tr *ngIf="data.items.length === 0">
              <td [attr.colspan]="showCheckbox ? 11 : 10" class="empty-row">暂无记录</td>
            </tr>
          </tbody>
        </table>
      </div>

      <div class="pagination" *ngIf="data">
        <span>共 {{ data.total }} 条，第 {{ data.page }} / {{ data.total_pages }} 页</span>
        <div class="page-buttons">
          <button (click)="changePage(data.page - 1)" [disabled]="data.page <= 1">上一页</button>
          <button (click)="changePage(data.page + 1)" [disabled]="data.page >= data.total_pages">下一页</button>
        </div>
      </div>

      <ng-template #rowActions></ng-template>
    </div>
  `,
  styles: [`
    .list-container { background: #fff; border-radius: 8px; padding: 20px; box-shadow: 0 1px 3px rgba(0,0,0,0.08); }
    .list-toolbar { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 20px; }
    .page-title { margin: 0 0 4px; font-size: 18px; color: #111827; }
    .page-desc { font-size: 13px; color: #6b7280; }
    .toolbar-actions { display: flex; gap: 10px; }
    .filter-bar {
      display: flex;
      flex-wrap: wrap;
      gap: 16px;
      padding: 16px;
      background: #f9fafb;
      border-radius: 6px;
      margin-bottom: 16px;
    }
    .filter-item { display: flex; flex-direction: column; gap: 4px; min-width: 140px; }
    .filter-item label { font-size: 12px; color: #6b7280; }
    .filter-item.checkbox-filter { flex-direction: row; align-items: center; gap: 6px; padding-top: 18px; min-width: auto; }
    .filter-item input, .filter-item select {
      padding: 8px 10px;
      border: 1px solid #d1d5db;
      border-radius: 6px;
      font-size: 13px;
      background: #fff;
    }
    .batch-toolbar {
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 12px 16px;
      background: #eff6ff;
      border: 1px solid #bfdbfe;
      border-radius: 6px;
      margin-bottom: 16px;
    }
    .batch-info { font-size: 14px; color: #1e40af; font-weight: 500; }
    .btn {
      padding: 8px 16px;
      border-radius: 6px;
      font-size: 13px;
      border: none;
      cursor: pointer;
    }
    .btn-primary { background: #1e40af; color: #fff; }
    .btn-primary:hover { background: #1e3a8a; }
    .btn-danger { background: #dc2626; color: #fff; }
    .btn-ghost { background: transparent; color: #6b7280; border: 1px solid #d1d5db; }
    .btn-success { background: #10b981; color: #fff; }
    .btn-warning { background: #f59e0b; color: #fff; }
    .table-wrapper { overflow-x: auto; }
    .visit-table { width: 100%; border-collapse: collapse; font-size: 13px; }
    .visit-table th {
      text-align: left;
      padding: 10px 12px;
      background: #f9fafb;
      font-weight: 600;
      color: #374151;
      border-bottom: 2px solid #e5e7eb;
      white-space: nowrap;
    }
    .visit-table td {
      padding: 12px;
      border-bottom: 1px solid #f3f4f6;
      vertical-align: top;
    }
    .visit-table tr.has-warning { background: #fef2f2; }
    .col-check { width: 40px; }
    .sub-text { font-size: 11px; color: #9ca3af; margin-top: 2px; }
    .purpose { max-width: 180px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .status-badge {
      display: inline-block;
      padding: 3px 10px;
      border-radius: 10px;
      color: #fff;
      font-size: 12px;
      font-weight: 500;
    }
    .warn-tag {
      display: inline-block;
      padding: 1px 6px;
      border-radius: 3px;
      font-size: 11px;
      margin-left: 4px;
    }
    .warn-tag.overdue { background: #fee2e2; color: #dc2626; }
    .warn-tag.missing { background: #fef3c7; color: #d97706; }
    .risk-tag {
      display: inline-block;
      padding: 2px 8px;
      border: 1px solid;
      border-radius: 4px;
      font-size: 12px;
      font-weight: 500;
    }
    .batch-tag {
      display: inline-block;
      padding: 2px 8px;
      background: #f3f4f6;
      color: #374151;
      border-radius: 4px;
      font-size: 12px;
      font-family: monospace;
    }
    .action-link { color: #1e40af; text-decoration: none; font-size: 13px; }
    .action-link:hover { text-decoration: underline; }
    .empty-row { text-align: center; padding: 40px; color: #9ca3af; }
    .pagination {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 16px 0 4px;
      font-size: 13px;
      color: #6b7280;
    }
    .page-buttons { display: flex; gap: 8px; }
    .page-buttons button {
      padding: 6px 14px;
      border: 1px solid #d1d5db;
      background: #fff;
      border-radius: 4px;
      cursor: pointer;
    }
    .page-buttons button:disabled { opacity: 0.5; cursor: not-allowed; }
  `],
})
export class VisitListComponent implements OnInit {
  @Input() title = '走访记录';
  @Input() description = '';
  @Input() statuses: VisitStatus[] = ['pending_dispatch', 'processing', 'closed'];
  @Input() risks: RiskLevel[] = ['none', 'low', 'medium', 'high', 'critical'];
  @Input() showBatchFilter = true;
  @Input() showCheckbox = false;
  @Input() showBatchActions = false;
  @Input() defaultStatus: VisitStatus | null = null;
  @Input() canSelect: (record: VisitRecord) => boolean = () => true;

  @Input() data: PaginatedResponse<VisitRecord> | null = null;
  @Output() dataChange = new EventEmitter<VisitRecordQuery>();
  @Output() selectionChange = new EventEmitter<string[]>();

  readonly VisitStatusDisplay = VisitStatusDisplay;
  readonly VisitStatusColor = VisitStatusColor;
  readonly RiskLevelDisplay = RiskLevelDisplay;
  readonly RiskLevelColor = RiskLevelColor;
  readonly VerificationStatusDisplay = VerificationStatusDisplay;
  readonly RoleDisplay = RoleDisplay;

  filterStatus: VisitStatus | null = null;
  filterRisk: RiskLevel | null = null;
  filterBatch = '';
  filterKeyword = '';
  filterOverdue = false;
  filterMissing = false;
  selectedIds: string[] = [];
  currentPage = 1;
  pageSize = 20;

  ngOnInit() {
    this.filterStatus = this.defaultStatus;
    this.loadData();
  }

  onFilterChange() {
    this.currentPage = 1;
    this.loadData();
  }

  changePage(page: number) {
    this.currentPage = page;
    this.loadData();
  }

  loadData() {
    const query: VisitRecordQuery = {
      status: this.filterStatus ?? undefined,
      risk_level: this.filterRisk ?? undefined,
      batch_id: this.filterBatch || undefined,
      keyword: this.filterKeyword || undefined,
      is_overdue: this.filterOverdue ? true : undefined,
      has_missing_materials: this.filterMissing ? true : undefined,
      page: this.currentPage,
      page_size: this.pageSize,
    };
    this.dataChange.emit(query);
  }

  get allSelected(): boolean {
    if (!this.data || this.data.items.length === 0) return false;
    const selectable = this.data.items.filter((r) => this.canSelect(r));
    return selectable.length > 0 && selectable.every((r) => this.selectedIds.includes(r.id));
  }

  toggleSelect(id: string) {
    const idx = this.selectedIds.indexOf(id);
    if (idx >= 0) {
      this.selectedIds.splice(idx, 1);
    } else {
      this.selectedIds.push(id);
    }
    this.selectionChange.emit([...this.selectedIds]);
  }

  toggleSelectAll() {
    if (!this.data) return;
    if (this.allSelected) {
      this.selectedIds = [];
    } else {
      this.selectedIds = this.data.items.filter((r) => this.canSelect(r)).map((r) => r.id);
    }
    this.selectionChange.emit([...this.selectedIds]);
  }

  clearSelection() {
    this.selectedIds = [];
    this.selectionChange.emit([]);
  }
}
