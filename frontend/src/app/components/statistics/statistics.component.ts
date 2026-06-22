import { Component, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { OrderService, OrderQuery } from '../../services/order.service';
import { Statistics, ShippingOrder } from '../../models';

@Component({
  selector: 'app-statistics',
  template: `
    <div class="page" style="min-width:1000px;">
      <div class="stat-grid">
        <div class="stat-card">
          <div class="label">📋 运输订单总数</div>
          <div class="value">{{ stats?.total || 0 }}</div>
        </div>
        <div class="stat-card draft">
          <div class="label">📝 草稿状态（客服处理中）</div>
          <div class="value">{{ stats?.draftCount || 0 }}</div>
        </div>
        <div class="stat-card pending">
          <div class="label">🔄 待复核（运营复核中）</div>
          <div class="value">{{ stats?.pendingCount || 0 }}</div>
        </div>
        <div class="stat-card archived">
          <div class="label">✅ 已归档（流程完成）</div>
          <div class="value">{{ stats?.archivedCount || 0 }}</div>
        </div>
        <div class="stat-card today">
          <div class="label">🆕 今日新建</div>
          <div class="value">{{ stats?.todayNew || 0 }}</div>
        </div>
      </div>

      <div style="display:grid; grid-template-columns: 1fr 1fr; gap:16px;">
        <div class="card">
          <div class="card-header">
            <h2 class="card-title">📊 状态分布</h2>
          </div>
          <div class="card-body">
            <div class="bar-item">
              <div class="bar-label">
                <span>草稿</span>
                <b>{{ stats?.draftCount || 0 }} 单</b>
              </div>
              <div class="bar-bg">
                <div class="bar-fill" [ngStyle]="{width: pct('draft') + '%', background: '#d97706'}"></div>
              </div>
            </div>
            <div class="bar-item">
              <div class="bar-label">
                <span>待复核</span>
                <b>{{ stats?.pendingCount || 0 }} 单</b>
              </div>
              <div class="bar-bg">
                <div class="bar-fill" [ngStyle]="{width: pct('pending') + '%', background: '#2563eb'}"></div>
              </div>
            </div>
            <div class="bar-item">
              <div class="bar-label">
                <span>已归档</span>
                <b>{{ stats?.archivedCount || 0 }} 单</b>
              </div>
              <div class="bar-bg">
                <div class="bar-fill" [ngStyle]="{width: pct('archived') + '%', background: '#059669'}"></div>
              </div>
            </div>
          </div>
        </div>

        <div class="card">
          <div class="card-header">
            <h2 class="card-title">👥 角色分工说明</h2>
          </div>
          <div class="card-body">
            <div class="role-item" style="background:#eff6ff; border-left:4px solid #2563eb;">
              <div class="role-name">客服专员 · Customer Service</div>
              <div class="role-desc">维护运输委托入口数据，录入客户、货物、地址等基础信息；发起补录；提交复核</div>
            </div>
            <div class="role-item" style="background:#fffbeb; border-left:4px solid #d97706;">
              <div class="role-name">调度主管 · Dispatcher</div>
              <div class="role-desc">核对车辆调度过程信息（车牌号、司机、发运）；录入签收回单；提交归档复核；驳回修改</div>
            </div>
            <div class="role-item" style="background:#ecfdf5; border-left:4px solid #059669;">
              <div class="role-name">运营经理 · Operations Manager</div>
              <div class="role-desc">确认最终结果，执行归档操作；重开已归档订单；查看审计轨迹；批量确认归档</div>
            </div>
          </div>
        </div>
      </div>

      <div class="card" style="margin-top:16px;">
        <div class="card-header">
          <h2 class="card-title">🕒 最近更新的运输订单</h2>
          <button class="btn btn-primary btn-sm" routerLink="/orders">查看全部 →</button>
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>运输订单号</th>
                <th>状态</th>
                <th>客户</th>
                <th>货物</th>
                <th>发运→收货</th>
                <th>当前处理人</th>
                <th>更新时间</th>
                <th style="width:80px;">操作</th>
              </tr>
            </thead>
            <tbody>
              <tr *ngFor="let o of recentOrders">
                <td><a routerLink="/orders/{{ o.id }}" style="font-weight:600;">{{ o.orderNo }}</a></td>
                <td><span class="tag" [ngClass]="tagClass(o.currentStatus)">{{ o.currentStatus }}</span></td>
                <td>{{ o.customerName }}</td>
                <td>{{ o.goodsName }}</td>
                <td style="font-size:12px;">
                  <div>📤 {{ short(o.shipFrom) }}</div>
                  <div>📥 {{ short(o.shipTo) }}</div>
                </td>
                <td>{{ o.currentHandler }}</td>
                <td>{{ fmt(o.updatedAt) }}</td>
                <td><button class="btn btn-default btn-sm" routerLink="/orders/{{ o.id }}">详情</button></td>
              </tr>
              <tr *ngIf="!recentOrders.length">
                <td colspan="8" class="center" style="padding:30px; color:#9ca3af;">暂无数据</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <div class="card" style="margin-top:16px;">
        <div class="card-header">
          <h2 class="card-title">🔄 运输订单标准状态流转</h2>
        </div>
        <div class="card-body">
          <div style="display:flex; align-items:center; justify-content:space-around; padding:20px 10px;">
            <div class="flow-node" style="background:#fef3c7; border-color:#d97706;">
              <div class="flow-name">草稿</div>
              <div class="flow-desc">客服专员录入</div>
            </div>
            <div class="flow-arrow">
              <div>→</div>
              <div style="font-size:11px; color:#6b7280;">提交复核</div>
            </div>
            <div class="flow-node" style="background:#dbeafe; border-color:#2563eb;">
              <div class="flow-name">待复核</div>
              <div class="flow-desc">调度核对 / 运营复核</div>
            </div>
            <div class="flow-arrow">
              <div>→</div>
              <div style="font-size:11px; color:#6b7280;">确认归档</div>
            </div>
            <div class="flow-node" style="background:#d1fae5; border-color:#059669;">
              <div class="flow-name">已归档</div>
              <div class="flow-desc">运营经理确认</div>
            </div>
          </div>
          <div style="margin-top:12px; font-size:12px; color:#6b7280; text-align:center;">
            驳回可从「待复核」退回「草稿」；运营经理可将「已归档」重开为「待复核」
          </div>
        </div>
      </div>
    </div>
  `,
  styles: [`
    .bar-item { margin-bottom: 16px; }
    .bar-item:last-child { margin-bottom: 0; }
    .bar-label {
      display: flex; justify-content: space-between;
      font-size: 13px; margin-bottom: 6px; color: #374151;
    }
    .bar-bg {
      background: #f3f4f6;
      height: 22px;
      border-radius: 11px;
      overflow: hidden;
    }
    .bar-fill {
      height: 100%;
      border-radius: 11px;
      transition: width 0.5s;
    }
    .role-item {
      padding: 12px 14px;
      border-radius: 6px;
      margin-bottom: 10px;
    }
    .role-item:last-child { margin-bottom: 0; }
    .role-name { font-weight: 600; font-size: 14px; margin-bottom: 4px; }
    .role-desc { font-size: 12px; color: #374151; line-height: 1.6; }
    .flow-node {
      padding: 16px 24px;
      border-radius: 10px;
      text-align: center;
      border: 2px solid;
      min-width: 120px;
    }
    .flow-name { font-size: 16px; font-weight: 700; margin-bottom: 4px; }
    .flow-desc { font-size: 12px; color: #374151; }
    .flow-arrow {
      text-align: center;
      font-size: 22px;
      color: #9ca3af;
    }
  `]
})
export class StatisticsComponent implements OnInit {
  stats: Statistics | null = null;
  recentOrders: ShippingOrder[] = [];

  constructor(private orderSvc: OrderService, private router: Router) {}

  ngOnInit() {
    this.orderSvc.getStatistics().subscribe(r => this.stats = r);
    const q: OrderQuery = { page: 1, pageSize: 5 };
    this.orderSvc.listOrders(q).subscribe(r => this.recentOrders = r.list);
  }

  pct(key: string) {
    if (!this.stats) return 0;
    const total = this.stats.total || 1;
    const v: any = this.stats as any;
    const map: any = { draft: 'draftCount', pending: 'pendingCount', archived: 'archivedCount' };
    return Math.round((v[map[key]] || 0) * 100 / total);
  }
  tagClass(s: string) {
    return s === '草稿' ? 'tag-draft' : s === '待复核' ? 'tag-pending' : 'tag-archived';
  }
  short(s: string) { return s && s.length > 14 ? s.slice(0, 14) + '…' : (s || '—'); }
  fmt(s: string) { return s ? s.replace('T', ' ').slice(0, 16) : '—'; }
}
