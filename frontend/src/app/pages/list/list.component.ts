import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { CheckinService } from '../../services/checkin.service';
import type { CheckinRecord } from '../../models/checkin.model';
import { getStatusLabel, getRoleLabel, STATUS_OPTIONS } from '../../models/checkin.model';

@Component({
  selector: 'app-list',
  standalone: true,
  imports: [CommonModule, FormsModule],
  providers: [CheckinService],
  template: `
    <div class="page-container">
      <div class="page-header">
        <h2>值机记录列表</h2>
        <div class="header-actions">
          <input 
            type="text" 
            class="search-input" 
            placeholder="搜索旅客姓名/记录编号/航班号..." 
            [(ngModel)]="keyword"
            (keyup.enter)="loadRecords()"
          >
          <button class="btn btn-primary" (click)="loadRecords()">搜索</button>
        </div>
      </div>

      <div class="stats-grid">
        <div 
          class="stat-card" 
          *ngFor="let stat of statList"
          [class.active]="activeStatus === stat.value"
          (click)="filterByStatus(stat.value)"
          [style.border-left-color]="stat.color"
        >
          <div class="stat-count">{{ stats[stat.value] || 0 }}</div>
          <div class="stat-label" [style.color]="stat.color">{{ stat.label }}</div>
        </div>
      </div>

      <div class="tabs">
        <button 
          class="tab-btn" 
          [class.active]="activeTab === 'all'"
          (click)="switchTab('all')"
        >
          全部队列
        </button>
        <button 
          class="tab-btn" 
          [class.active]="activeTab === 'checkin_staff'"
          (click)="switchTab('checkin_staff')"
        >
          值机员队列
        </button>
        <button 
          class="tab-btn" 
          [class.active]="activeTab === 'baggage_supervisor'"
          (click)="switchTab('baggage_supervisor')"
        >
          行李主管队列
        </button>
        <button 
          class="tab-btn" 
          [class.active]="activeTab === 'station_manager'"
          (click)="switchTab('station_manager')"
        >
          站点经理队列
        </button>
      </div>

      <div class="table-card">
        <table class="data-table">
          <thead>
            <tr>
              <th>记录编号</th>
              <th>旅客姓名</th>
              <th>航班号</th>
              <th>航线</th>
              <th>日期</th>
              <th>值机状态</th>
              <th>行李状态</th>
              <th>当前状态</th>
              <th>当前处理角色</th>
              <th>最后处理人</th>
              <th>更新时间</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            <tr *ngFor="let record of records">
              <td class="mono">{{ record.recordNo }}</td>
              <td>{{ record.passengerName }}</td>
              <td>{{ record.flightNo }}</td>
              <td>{{ record.departure }} → {{ record.destination }}</td>
              <td>{{ record.departureDate }}</td>
              <td>
                <span class="status-badge small" [class.success]="record.checkinStatus === 'completed'"
                  [class.warning]="record.checkinStatus === 'missing'"
                  [class.muted]="record.checkinStatus === 'pending'">
                  {{ getCheckinStatusLabel(record.checkinStatus) }}
                </span>
              </td>
              <td>
                <span class="status-badge small" [class.success]="record.baggageStatus === 'verified'"
                  [class.warning]="record.baggageStatus === 'missing'"
                  [class.muted]="record.baggageStatus === 'pending'">
                  {{ getBaggageStatusLabel(record.baggageStatus) }}
                </span>
              </td>
              <td>
                <span class="status-badge" [style.background-color]="getStColor(record.overallStatus) + '15'" 
                  [style.color]="getStColor(record.overallStatus)"
                  [style.border-color]="getStColor(record.overallStatus)">
                  {{ getStLabel(record.overallStatus) }}
                </span>
              </td>
              <td>{{ getRoleLabel(record.currentHandlerRole) }}</td>
              <td>{{ record.lastHandler || '-' }}</td>
              <td class="muted small">{{ record.updatedAt }}</td>
              <td>
                <button class="link-btn" (click)="goDetail(record.id)">查看详情</button>
              </td>
            </tr>
            <tr *ngIf="records.length === 0">
              <td colspan="12" class="empty-cell">暂无数据</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  `,
  styles: [`
    .page-container {
      display: flex;
      flex-direction: column;
      gap: 20px;
    }
    .page-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    .page-header h2 {
      margin: 0;
      font-size: 20px;
      color: #1e293b;
    }
    .header-actions {
      display: flex;
      gap: 8px;
    }
    .search-input {
      padding: 8px 12px;
      border: 1px solid #cbd5e1;
      border-radius: 6px;
      font-size: 14px;
      width: 280px;
    }
    .search-input:focus {
      outline: none;
      border-color: #3b82f6;
      box-shadow: 0 0 0 3px rgba(59,130,246,0.1);
    }
    .btn {
      padding: 8px 16px;
      border-radius: 6px;
      font-size: 14px;
      cursor: pointer;
      border: 1px solid transparent;
    }
    .btn-primary {
      background: #3b82f6;
      color: white;
      border-color: #3b82f6;
    }
    .stats-grid {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 16px;
    }
    .stat-card {
      background: white;
      border-radius: 10px;
      padding: 20px;
      box-shadow: 0 1px 3px rgba(0,0,0,0.08);
      cursor: pointer;
      border-left: 4px solid #e2e8f0;
      transition: all 0.2s;
    }
    .stat-card:hover {
      box-shadow: 0 4px 12px rgba(0,0,0,0.12);
      transform: translateY(-1px);
    }
    .stat-card.active {
      background: #f0f9ff;
      border-left-color: #3b82f6 !important;
    }
    .stat-count {
      font-size: 28px;
      font-weight: 600;
      color: #1e293b;
      margin-bottom: 4px;
    }
    .stat-label {
      font-size: 14px;
      font-weight: 500;
    }
    .tabs {
      display: flex;
      gap: 4px;
      background: white;
      border-radius: 10px;
      padding: 6px;
      box-shadow: 0 1px 3px rgba(0,0,0,0.08);
      width: fit-content;
    }
    .tab-btn {
      padding: 8px 16px;
      border: none;
      background: transparent;
      border-radius: 6px;
      font-size: 14px;
      cursor: pointer;
      color: #64748b;
      transition: all 0.2s;
    }
    .tab-btn:hover {
      background: #f1f5f9;
    }
    .tab-btn.active {
      background: #3b82f6;
      color: white;
    }
    .table-card {
      background: white;
      border-radius: 10px;
      box-shadow: 0 1px 3px rgba(0,0,0,0.08);
      overflow: hidden;
    }
    .data-table {
      width: 100%;
      border-collapse: collapse;
    }
    .data-table th {
      background: #f8fafc;
      padding: 12px 16px;
      text-align: left;
      font-size: 13px;
      font-weight: 600;
      color: #475569;
      border-bottom: 1px solid #e2e8f0;
    }
    .data-table td {
      padding: 12px 16px;
      font-size: 14px;
      color: #334155;
      border-bottom: 1px solid #f1f5f9;
    }
    .data-table tr:hover td {
      background: #f8fafc;
    }
    .mono {
      font-family: 'SF Mono', Monaco, monospace;
      font-size: 13px;
      color: #64748b;
    }
    .muted { color: #94a3b8; }
    .small { font-size: 12px; }
    .status-badge {
      display: inline-block;
      padding: 4px 10px;
      border-radius: 20px;
      font-size: 12px;
      font-weight: 500;
      border: 1px solid;
    }
    .status-badge.small {
      padding: 2px 8px;
      font-size: 11px;
    }
    .status-badge.success {
      background: #dcfce7;
      color: #166534;
      border-color: #bbf7d0;
    }
    .status-badge.warning {
      background: #fef3c7;
      color: #92400e;
      border-color: #fde68a;
    }
    .status-badge.muted {
      background: #f1f5f9;
      color: #64748b;
      border-color: #e2e8f0;
    }
    .link-btn {
      background: none;
      border: none;
      color: #3b82f6;
      cursor: pointer;
      font-size: 14px;
      padding: 0;
    }
    .link-btn:hover {
      text-decoration: underline;
    }
    .empty-cell {
      text-align: center;
      color: #94a3b8;
      padding: 40px !important;
    }
  `]
})
export class ListComponent implements OnInit {
  records: CheckinRecord[] = [];
  stats: Record<string, number> = {};
  statList = STATUS_OPTIONS.filter(s => 
    ['pending_correction', 'pending_baggage_verify', 'pending_review', 'completed'].includes(s.value)
  );
  activeTab: string = 'all';
  activeStatus: string = '';
  keyword: string = '';

  constructor(
    private service: CheckinService,
    private router: Router,
  ) {}

  ngOnInit() {
    this.loadRecords();
    this.loadStats();
  }

  loadRecords() {
    const params: any = {};
    if (this.activeTab !== 'all') {
      params.role = this.activeTab;
    }
    if (this.activeStatus) {
      params.status = this.activeStatus;
    }
    if (this.keyword.trim()) {
      params.keyword = this.keyword.trim();
    }
    this.service.getRecords(params).subscribe(data => {
      this.records = data;
    });
  }

  loadStats() {
    const role = this.activeTab !== 'all' ? this.activeTab : undefined;
    this.service.getStats(role).subscribe(data => {
      this.stats = data;
    });
  }

  switchTab(tab: string) {
    this.activeTab = tab;
    this.activeStatus = '';
    this.loadRecords();
    this.loadStats();
  }

  getTabLabel(tab: string): string {
    const map: Record<string, string> = {
      all: '全部队列',
      checkin_staff: '值机员队列',
      baggage_supervisor: '行李主管队列',
      station_manager: '站点经理队列',
    };
    return map[tab] || tab;
  }

  filterByStatus(status: string) {
    this.activeStatus = this.activeStatus === status ? '' : status;
    this.loadRecords();
  }

  goDetail(id: number) {
    this.router.navigate(['/detail', id]);
  }

  getStLabel(status: string) {
    return getStatusLabel(status).label;
  }

  getStColor(status: string) {
    return getStatusLabel(status).color;
  }

  getRoleLabel(role: string) {
    return getRoleLabel(role);
  }

  getCheckinStatusLabel(status: string) {
    const map: Record<string, string> = {
      pending: '待办理',
      completed: '已完成',
      missing: '缺项',
    };
    return map[status] || status;
  }

  getBaggageStatusLabel(status: string) {
    const map: Record<string, string> = {
      pending: '待核对',
      verified: '已核对',
      missing: '缺项',
      excess: '超重',
    };
    return map[status] || status;
  }
}
