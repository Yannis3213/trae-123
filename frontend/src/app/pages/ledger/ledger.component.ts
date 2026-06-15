import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { VisitService } from '../../services/visit.service';
import {
  VisitRecord,
  VisitStatusDisplay,
  VisitStatusColor,
  RiskLevelDisplay,
  RiskLevelColor,
  VerificationStatusDisplay,
  VisitRecordQuery,
  PaginatedResponse,
  StatisticsResponse,
} from '../../models/types';

@Component({
  selector: 'app-ledger',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  template: `
    <div class="ledger-container">
      <div class="page-header">
        <div>
          <h2 class="page-title">走访记录台账</h2>
          <p class="page-desc">沉淀所有处理结果，支持按线索筛选，追踪风险标记、复查归档状态</p>
        </div>
      </div>

      <div class="stats-grid" *ngIf="stats">
        <div class="stat-card">
          <div class="stat-label">走访记录总数</div>
          <div class="stat-value">{{ stats.total_records }}</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">待派发</div>
          <div class="stat-value" style="color:#f59e0b">{{ stats.pending_dispatch }}</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">处理中</div>
          <div class="stat-value" style="color:#3b82f6">{{ stats.processing }}</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">已归档</div>
          <div class="stat-value" style="color:#10b981">{{ stats.closed }}</div>
        </div>
        <div class="stat-card warn">
          <div class="stat-label">超时逾期</div>
          <div class="stat-value">{{ stats.overdue_count }}</div>
        </div>
        <div class="stat-card warn">
          <div class="stat-label">缺材料</div>
          <div class="stat-value">{{ stats.missing_materials }}</div>
        </div>
        <div class="stat-card danger">
          <div class="stat-label">高风险</div>
          <div class="stat-value">{{ stats.risk_high }}</div>
        </div>
        <div class="stat-card danger">
          <div class="stat-label">紧急风险</div>
          <div class="stat-value">{{ stats.risk_critical }}</div>
        </div>
      </div>

      <div class="ledger-card">
        <div class="filter-bar">
          <div class="filter-item">
            <label>走访线索关键词</label>
            <input type="text" [(ngModel)]="filterKeyword" (keyup.enter)="loadData()" placeholder="走访人/被走访人/身份证/地址/事由" />
          </div>
          <div class="filter-item">
            <label>风险等级</label>
            <select [(ngModel)]="filterRisk" (change)="loadData()">
              <option [ngValue]="undefined">全部</option>
              <option value="none">无风险</option>
              <option value="low">低风险</option>
              <option value="medium">中风险</option>
              <option value="high">高风险</option>
              <option value="critical">紧急风险</option>
            </select>
          </div>
          <div class="filter-item">
            <label>核验状态</label>
            <select [(ngModel)]="filterVerification" (change)="loadData()">
              <option [ngValue]="undefined">全部</option>
              <option value="pending">待核验</option>
              <option value="verified">已核验</option>
              <option value="rejected">已驳回</option>
              <option value="needs_recheck">需复查</option>
            </select>
          </div>
          <div class="filter-item">
            <label>批次号</label>
            <input type="text" [(ngModel)]="filterBatch" (keyup.enter)="loadData()" />
          </div>
          <div class="filter-item">
            <label>来源</label>
            <input type="text" [(ngModel)]="filterSource" (keyup.enter)="loadData()" />
          </div>
          <div class="filter-item checkbox-filter">
            <label>
              <input type="checkbox" [(ngModel)]="filterOverdue" (change)="loadData()" />
              仅看超时逾期
            </label>
          </div>
          <div class="filter-item checkbox-filter">
            <label>
              <input type="checkbox" [(ngModel)]="filterMissing" (change)="loadData()" />
              仅看缺材料
            </label>
          </div>
        </div>

        <div class="table-wrapper" *ngIf="records">
          <table class="ledger-table">
            <thead>
              <tr>
                <th>走访日期</th>
                <th>走访人</th>
                <th>被走访人</th>
                <th>走访事由</th>
                <th>状态</th>
                <th>风险</th>
                <th>核验</th>
                <th>处理人</th>
                <th>批次/来源</th>
                <th>标记</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              <tr *ngFor="let r of records.items" [class.row-warn]="r.is_overdue || r.has_missing_materials">
                <td>{{ r.visit_date | slice:0:10 }}</td>
                <td>
                  <div>{{ r.visitor_name }}</div>
                  <div class="sub">{{ r.visitor_id_card | slice:0:8 }}...</div>
                </td>
                <td>
                  <div>{{ r.visited_person }}</div>
                  <div class="sub">{{ r.visited_address }}</div>
                </td>
                <td class="purpose">{{ r.visit_purpose }}</td>
                <td>
                  <span class="sb" [style.background]="VisitStatusColor[r.status]">
                    {{ VisitStatusDisplay[r.status] }}
                  </span>
                </td>
                <td>
                  <span class="rt"
                    [style.color]="RiskLevelColor[r.risk_level]"
                    [style.border-color]="RiskLevelColor[r.risk_level]">
                    {{ RiskLevelDisplay[r.risk_level] }}
                  </span>
                </td>
                <td>{{ VerificationStatusDisplay[r.verification_status] }}</td>
                <td>
                  <div>{{ r.current_handler_name || '—' }}</div>
                </td>
                <td>
                  <div *ngIf="r.batch_id" class="bt">#{{ r.batch_id }}</div>
                  <div class="sub">{{ r.source }}</div>
                </td>
                <td>
                  <span *ngIf="r.is_overdue" class="wt ov">超时</span>
                  <span *ngIf="r.has_missing_materials" class="wt ms">缺材料</span>
                </td>
                <td>
                  <a class="action-link" [routerLink]="['/detail', r.id]">详情</a>
                </td>
              </tr>
              <tr *ngIf="records.items.length === 0">
                <td colspan="11" class="empty">暂无符合条件的记录</td>
              </tr>
            </tbody>
          </table>
        </div>

        <div class="pagination" *ngIf="records">
          <span>共 {{ records.total }} 条，第 {{ records.page }} / {{ records.total_pages }} 页</span>
          <div class="page-btns">
            <button (click)="changePage(records.page - 1)" [disabled]="records.page <= 1">上一页</button>
            <button (click)="changePage(records.page + 1)" [disabled]="records.page >= records.total_pages">下一页</button>
          </div>
        </div>
      </div>
    </div>
  `,
  styles: [`
    .ledger-container { max-width: 1400px; margin: 0 auto; }
    .page-header { margin-bottom: 20px; }
    .page-title { margin: 0 0 4px; font-size: 20px; color: #111827; }
    .page-desc { margin: 0; font-size: 13px; color: #6b7280; }
    .stats-grid {
      display: grid; grid-template-columns: repeat(4, 1fr); gap: 14px; margin-bottom: 20px;
    }
    .stat-card {
      background: #fff; padding: 16px 20px; border-radius: 8px;
      box-shadow: 0 1px 3px rgba(0,0,0,0.08);
    }
    .stat-card.warn { border-left: 4px solid #f59e0b; }
    .stat-card.danger { border-left: 4px solid #dc2626; }
    .stat-label { font-size: 12px; color: #6b7280; margin-bottom: 6px; }
    .stat-value { font-size: 26px; font-weight: 700; color: #111827; }
    .ledger-card {
      background: #fff; border-radius: 8px; padding: 20px;
      box-shadow: 0 1px 3px rgba(0,0,0,0.08);
    }
    .filter-bar {
      display: flex; flex-wrap: wrap; gap: 14px; margin-bottom: 16px;
      padding: 14px; background: #f9fafb; border-radius: 6px;
    }
    .filter-item { display: flex; flex-direction: column; gap: 4px; min-width: 160px; }
    .filter-item label { font-size: 12px; color: #6b7280; }
    .filter-item.checkbox-filter { flex-direction: row; align-items: center; gap: 6px; padding-top: 18px; min-width: auto; }
    .filter-item input, .filter-item select {
      padding: 7px 10px; border: 1px solid #d1d5db; border-radius: 5px; font-size: 13px;
    }
    .table-wrapper { overflow-x: auto; }
    .ledger-table { width: 100%; border-collapse: collapse; font-size: 13px; }
    .ledger-table th {
      text-align: left; padding: 10px 12px; background: #f9fafb;
      font-weight: 600; color: #374151; border-bottom: 2px solid #e5e7eb; white-space: nowrap;
    }
    .ledger-table td {
      padding: 11px 12px; border-bottom: 1px solid #f3f4f6; vertical-align: top;
    }
    .row-warn { background: #fef2f2; }
    .sub { font-size: 11px; color: #9ca3af; margin-top: 2px; }
    .purpose { max-width: 160px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .sb { padding: 3px 10px; border-radius: 10px; color: #fff; font-size: 12px; font-weight: 500; display: inline-block; }
    .rt { padding: 2px 8px; border: 1px solid; border-radius: 4px; font-size: 12px; font-weight: 500; display: inline-block; }
    .bt { padding: 2px 8px; background: #f3f4f6; color: #374151; border-radius: 4px; font-size: 12px; font-family: monospace; }
    .wt { padding: 1px 6px; border-radius: 3px; font-size: 11px; margin-right: 4px; }
    .wt.ov { background: #fee2e2; color: #dc2626; }
    .wt.ms { background: #fef3c7; color: #d97706; }
    .action-link { color: #1e40af; text-decoration: none; font-size: 13px; }
    .action-link:hover { text-decoration: underline; }
    .empty { text-align: center; padding: 40px; color: #9ca3af; }
    .pagination {
      display: flex; justify-content: space-between; align-items: center;
      padding: 14px 0 2px; font-size: 13px; color: #6b7280;
    }
    .page-btns { display: flex; gap: 8px; }
    .page-btns button {
      padding: 6px 14px; border: 1px solid #d1d5db; background: #fff; border-radius: 4px; cursor: pointer;
    }
    .page-btns button:disabled { opacity: 0.5; cursor: not-allowed; }
  `],
})
export class LedgerComponent implements OnInit {
  readonly VisitStatusDisplay = VisitStatusDisplay;
  readonly VisitStatusColor = VisitStatusColor;
  readonly RiskLevelDisplay = RiskLevelDisplay;
  readonly RiskLevelColor = RiskLevelColor;
  readonly VerificationStatusDisplay = VerificationStatusDisplay;

  records: PaginatedResponse<VisitRecord> | null = null;
  stats: StatisticsResponse | null = null;

  filterKeyword = '';
  filterRisk: string | undefined;
  filterVerification: string | undefined;
  filterBatch = '';
  filterSource = '';
  filterOverdue = false;
  filterMissing = false;
  page = 1;
  pageSize = 25;

  constructor(private visitService: VisitService) {}

  ngOnInit() {
    this.loadStats();
    this.loadData();
  }

  loadStats() {
    this.visitService.statistics().subscribe({
      next: (s) => (this.stats = s),
      error: (e) => console.error(e),
    });
  }

  loadData() {
    const query: VisitRecordQuery = {
      keyword: this.filterKeyword || undefined,
      risk_level: this.filterRisk as any,
      verification_status: this.filterVerification as any,
      batch_id: this.filterBatch || undefined,
      source: this.filterSource || undefined,
      is_overdue: this.filterOverdue ? true : undefined,
      has_missing_materials: this.filterMissing ? true : undefined,
      page: this.page,
      page_size: this.pageSize,
    };
    this.visitService.list(query).subscribe({
      next: (d) => (this.records = d),
      error: (e) => console.error(e),
    });
  }

  changePage(p: number) {
    this.page = p;
    this.loadData();
  }
}
