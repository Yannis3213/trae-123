import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink, ActivatedRoute, Router } from '@angular/router';
import { ApiService } from '../../services/api.service';
import { AuthState } from '../../services/auth.state';
import { SupplyRequest, BatchResult } from '../../types';

@Component({
  selector: 'app-warning',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  template: `
    <div class="page-head">
      <h2>⏰ 到期预警中心（节点超时落到责任人）</h2>
      <div class="actions">
        <button class="btn btn-default" (click)="load()">🔄 刷新</button>
        <button *ngIf="auth.isRole(['行政经理','后勤主管'])" class="btn btn-danger btn-sm" (click)="batchOverdueAdvance()">
          🚀 批量推进逾期单（逐条拦截验证）
        </button>
      </div>
    </div>

    <div style="display:grid; grid-template-columns: repeat(3, 1fr); gap: 14px; margin-bottom: 18px;">
      <div class="stat-card success" (click)="currentGroup='正常'">
        <div class="label">✅ 正常</div>
        <div class="value">{{ byGroup['正常']?.length || 0 }}</div>
        <div class="sub">3 天以上到期，按计划推进</div>
      </div>
      <div class="stat-card warn" (click)="currentGroup='临期'">
        <div class="label">⚡ 临期</div>
        <div class="value">{{ byGroup['临期']?.length || 0 }}</div>
        <div class="sub">3 天内到期，需加快处理</div>
      </div>
      <div class="stat-card danger" (click)="currentGroup='逾期'">
        <div class="label">🚨 逾期</div>
        <div class="value">{{ byGroup['逾期']?.length || 0 }}</div>
        <div class="sub">节点超时，责任人需立即处理</div>
      </div>
    </div>

    <div class="tabs">
      <div class="tab" [class.active]="currentGroup==='all'" (click)="currentGroup='all'">全部（未完成）</div>
      <div class="tab" [class.active]="currentGroup==='正常'" (click)="currentGroup='正常'">正常（{{ byGroup['正常']?.length || 0 }}）</div>
      <div class="tab" [class.active]="currentGroup==='临期'" (click)="currentGroup='临期'">临期（{{ byGroup['临期']?.length || 0 }}）</div>
      <div class="tab" [class.active]="currentGroup==='逾期'" (click)="currentGroup='逾期'">逾期（{{ byGroup['逾期']?.length || 0 }}）</div>
    </div>

    <div *ngIf="batchResult" class="card" style="margin-bottom:16px;">
      <h3 style="margin-bottom:10px;">📊 批量推进逾期 - 执行结果</h3>
      <div class="alert" [class.alert-success]="batchResult.success===batchResult.total" [class.alert-warning]="batchResult.failed>0">
        共 {{ batchResult.total }} 条，成功 {{ batchResult.success }}，失败 {{ batchResult.failed }}
      </div>
      <table class="mini-table" style="width:100%;">
        <thead><tr><th>单号</th><th>成功</th><th>结果 / 失败原因</th><th>操作</th></tr></thead>
        <tbody>
          <tr *ngFor="let d of batchResult.details">
            <td style="font-family:monospace;">
              <a [routerLink]="['/requests', d.request_id]">{{ d.request_no }}</a>
            </td>
            <td>
              <span class="tag" [class.tag-synced]="d.success" [class.tag-exception]="!d.success">
                {{ d.success ? '✅ 成功' : '❌ 拦截' }}
              </span>
            </td>
            <td>
              {{ d.message }}
              <span *ngIf="d.exception" class="tag tag-exception" style="margin-left:6px;">{{ d.exception.type }}</span>
            </td>
            <td>
              <button *ngIf="!d.success" class="btn btn-sm btn-warning" [routerLink]="['/requests', d.request_id]">去详情补正</button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <ng-container *ngFor="let groupName of groupNames">
      <ng-container *ngIf="currentGroup==='all' || currentGroup===groupName">
    <div class="card">
      <h2 style="display:flex; align-items:center; gap:10px;">
        <span class="badge-dot" [class.green]="groupName==='正常'" [class.orange]="groupName==='临期'" [class.red]="groupName==='逾期'"></span>
        {{ groupName }}列表
        <span class="tag" [class.tag-synced]="groupName==='正常'" [class.tag-near]="groupName==='临期'" [class.tag-overdue]="groupName==='逾期'">
          {{ (byGroup[groupName] || []).length }} 条
        </span>
      </h2>
      <table>
        <thead>
          <tr><th>单号</th><th>标题</th><th>状态</th><th>责任人</th><th>截止日</th><th>逾期天数</th><th>异常/备注</th><th>操作</th></tr>
        </thead>
        <tbody>
          <tr *ngFor="let r of byGroup[groupName] || []">
            <td style="font-family:monospace;">
              <a [routerLink]="['/requests', r.id]">{{ r.request_no }}</a>
              <div *ngIf="r.urgent" style="margin-top:2px;"><span class="tag tag-urgent">紧急</span></div>
            </td>
            <td>
              <div style="display:flex; gap:6px; align-items:center;">
                <span *ngIf="r.has_exception" class="tag tag-exception">⚠️ 异常</span>
                {{ r.title }}
              </div>
            </td>
            <td><span [class]="'tag tag-'+(r.status==='待审核'?'pending':'approved')">{{ r.status }}</span></td>
            <td>
              <b>{{ r.current_handler_role || '—' }}</b>
              <div style="font-size:12px; color:#8c8c8c;">
                {{ r.current_handler ? (r.current_handler===auth.get()?.id?'（即我）':r.approver_name||r.stock_operator_name||'已指派' ) : '未指派' }}
              </div>
            </td>
            <td>{{ r.deadline }}</td>
            <td>
              <span *ngIf="groupName==='逾期'" style="color:#ff4d4f; font-weight:600;">
                已超 {{ overdueDays(r.deadline) }} 天
              </span>
              <span *ngIf="groupName==='临期'" style="color:#faad14;">
                {{ daysLeft(r.deadline) }} 天后到期
              </span>
              <span *ngIf="groupName==='正常'" style="color:#52c41a;">
                {{ daysLeft(r.deadline) }} 天
              </span>
            </td>
            <td style="font-size:12px; color:#8c8c8c; max-width:260px;">
              <div *ngIf="r.exception_reason" style="color:#ff4d4f;">{{ r.exception_reason }}</div>
              <div *ngIf="r.approver_name">审批：{{ r.approver_name }} · {{ r.approve_time }}</div>
              <div *ngIf="r.stock_operator_name">出库：{{ r.stock_operator_name }} · {{ r.stock_sync_time }}</div>
              <div *ngIf="!r.approver_name && !r.stock_operator_name">{{ r.purpose || '' }}</div>
            </td>
            <td>
              <button class="btn btn-primary btn-sm" [routerLink]="['/requests', r.id]">处理</button>
              <button *ngIf="groupName==='逾期'" class="btn btn-warning btn-sm"
                style="margin-left:4px;" [routerLink]="['/requests', r.id]">补正</button>
            </td>
          </tr>
          <tr *ngIf="!(byGroup[groupName] || []).length"><td colspan="8" style="padding:24px; text-align:center; color:#8c8c8c;">暂无此分组的单据 🎉</td></tr>
        </tbody>
      </table>
    </div>
      </ng-container>
    </ng-container>
  `
})
export class WarningComponent implements OnInit {
  groupNames = ['正常', '临期', '逾期'];
  list: SupplyRequest[] = [];
  currentGroup: 'all' | '正常' | '临期' | '逾期' = 'all';
  batchResult: BatchResult | null = null;
  byGroup: Record<string, SupplyRequest[]> = { '正常': [], '临期': [], '逾期': [] };

  constructor(
    private api: ApiService, public auth: AuthState,
    private route: ActivatedRoute, private router: Router
  ) {}

  ngOnInit() {
    this.route.queryParams.subscribe(p => {
      if (p['group']) this.currentGroup = p['group'] as any;
    });
    this.load();
  }

  load() {
    this.api.listRequests({}).subscribe((res: any) => {
      if (res.success) {
        this.list = res.data.filter((r: SupplyRequest) => r.status !== '已同步');
        this.byGroup = {
          '正常': this.list.filter(r => r.deadline_group === '正常').sort((a, b) => a.deadline.localeCompare(b.deadline)),
          '临期': this.list.filter(r => r.deadline_group === '临期').sort((a, b) => a.deadline.localeCompare(b.deadline)),
          '逾期': this.list.filter(r => r.deadline_group === '逾期').sort((a, b) => a.deadline.localeCompare(b.deadline))
        };
      }
    });
  }

  overdueDays(deadline: string) {
    return Math.ceil((Date.now() - new Date(deadline).getTime()) / 86400000);
  }
  daysLeft(deadline: string) {
    return Math.ceil((new Date(deadline).getTime() - Date.now()) / 86400000);
  }

  batchOverdueAdvance() {
    const overdue = this.byGroup['逾期'] || [];
    if (!overdue.length) { alert('没有逾期单据'); return; }
    if (!confirm(`将对 ${overdue.length} 条逾期单据批量推进（会按当前角色/状态/版本/证据逐条拦截，失败的可在详情补正），继续？`)) return;
    const role = this.auth.get()?.role;
    let action = '';
    let evidence = '';
    if (role === '行政经理') { action = 'approve'; }
    else if (role === '后勤主管') {
      action = 'deduct-stock';
      evidence = prompt('请输入通用出库单前缀（每条扣减都需要独立核验，此处为示例前缀）：') || '';
    } else {
      alert('当前角色无批量推进权限，请切换至行政经理或后勤主管'); return;
    }
    this.api.batchProcess({
      action,
      ids: overdue.map(r => r.id),
      remark: '批量推进逾期申领单',
      evidence
    }).subscribe((res: any) => {
      if (res.success) {
        this.batchResult = res.data;
        this.load();
      } else {
        alert(res.message);
      }
    });
  }
}
