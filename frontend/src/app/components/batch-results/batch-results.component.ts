import { Component, OnInit } from '@angular/core';
import { OrderService } from '../../services/order.service';
import { BatchResult, BatchDetailResponse } from '../../models';

@Component({
  selector: 'app-batch-results',
  template: `
    <div class="page" style="min-width:1000px;">
      <div class="card">
        <div class="card-header">
          <h2 class="card-title">📦 运输订单批量操作结果</h2>
          <div class="actions">
            <button class="btn btn-default btn-sm" (click)="loadList()">🔄 刷新</button>
            <button class="btn btn-default btn-sm" routerLink="/orders">← 返回订单列表</button>
          </div>
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>批次号</th>
                <th>操作类型</th>
                <th>操作人</th>
                <th>总数</th>
                <th>成功</th>
                <th>失败</th>
                <th>操作时间</th>
                <th style="width:120px;">操作</th>
              </tr>
            </thead>
            <tbody>
              <tr *ngFor="let b of list">
                <td><a (click)="loadDetail(b.id)" style="font-weight:600;">{{ b.batchNo }}</a></td>
                <td>{{ formatAction(b.actionType) }}</td>
                <td>{{ b.operatorName }}</td>
                <td class="num">{{ b.totalCount }}</td>
                <td class="num" style="color:#059669; font-weight:600;">{{ b.successCount }}</td>
                <td class="num" style="color:#dc2626; font-weight:600;">{{ b.failCount }}</td>
                <td>{{ formatTime(b.createdAt) }}</td>
                <td>
                  <button class="btn btn-default btn-sm" (click)="loadDetail(b.id)">查看明细</button>
                </td>
              </tr>
              <tr *ngIf="!list.length">
                <td colspan="8" class="center" style="padding:40px; color:#9ca3af;">暂无批量操作记录</td>
              </tr>
            </tbody>
          </table>
        </div>
        <div class="pagination">
          <span class="page-info">共 {{ total }} 条</span>
          <button (click)="page = Math.max(1, page - 1); loadList()" [disabled]="page === 1">上一页</button>
          <span style="padding:0 10px;">第 {{ page }} 页</span>
          <button (click)="page = page + 1; loadList()" [disabled]="list.length < pageSize">下一页</button>
        </div>
      </div>

      <div *ngIf="detail" class="card" style="margin-top:16px;">
        <div class="card-header">
          <h2 class="card-title">📋 批量明细 - {{ detail.batch.batchNo }}</h2>
          <button class="btn btn-default btn-sm" (click)="detail = null;">关闭</button>
        </div>
        <div class="card-body" style="padding-bottom:0;">
          <div class="stat-grid" style="grid-template-columns: repeat(4, 1fr); margin-bottom:18px;">
            <div class="stat-card">
              <div class="label">操作类型</div>
              <div class="value" style="font-size:18px;">{{ formatAction(detail.batch.actionType) }}</div>
            </div>
            <div class="stat-card">
              <div class="label">总数</div>
              <div class="value">{{ detail.batch.totalCount }}</div>
            </div>
            <div class="stat-card archived">
              <div class="label">成功</div>
              <div class="value">{{ detail.batch.successCount }}</div>
            </div>
            <div class="stat-card draft">
              <div class="label">失败</div>
              <div class="value">{{ detail.batch.failCount }}</div>
            </div>
          </div>
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th style="width:60px;">序号</th>
                <th>运输订单号</th>
                <th>结果</th>
                <th>失败原因</th>
                <th>处理时间</th>
              </tr>
            </thead>
            <tbody>
              <tr *ngFor="let d of detail.details; let i = index">
                <td class="center">{{ i + 1 }}</td>
                <td><a routerLink="/orders/{{ d.orderId }}">{{ d.orderNo }}</a></td>
                <td>
                  <span class="tag" [ngClass]="d.success ? 'tag-archived' : 'tag-draft'">
                    {{ d.success ? '✅ 成功' : '❌ 失败' }}
                  </span>
                </td>
                <td style="color:#dc2626;">{{ d.failureReason || '—' }}</td>
                <td>{{ formatTime(d.createdAt) }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `,
})
export class BatchResultsComponent implements OnInit {
  list: BatchResult[] = [];
  total = 0;
  page = 1;
  pageSize = 20;
  detail: BatchDetailResponse | null = null;

  constructor(private orderSvc: OrderService) {}

  ngOnInit() { this.loadList(); }

  loadList() {
    this.orderSvc.getBatchResults(this.page, this.pageSize).subscribe(r => {
      this.list = r.list;
      this.total = r.total;
    });
  }
  loadDetail(id: number) {
    this.orderSvc.getBatchDetail(id).subscribe(r => {
      this.detail = r;
      window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' });
    });
  }

  formatAction(a: string) {
    const map: any = {
      batch_submit_review: '批量提交复核',
      batch_confirm_archive: '批量确认归档',
    };
    return map[a] || a;
  }
  formatTime(s: string) {
    if (!s) return '—';
    return s.replace('T', ' ').slice(0, 16);
  }
}
