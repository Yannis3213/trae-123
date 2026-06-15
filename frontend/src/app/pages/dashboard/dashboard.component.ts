import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../services/api.service';
import { AuthState } from '../../services/auth.state';
import { DashboardStats, OfficeSupply, SupplyRequest } from '../../types';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [CommonModule, RouterLink],
  template: `
    <div class="page-head">
      <h2>🎯 处理工作台 · {{ auth.get()?.display_name }}（{{ auth.get()?.role }}）</h2>
      <div class="actions">
        <button class="btn btn-default" (click)="refresh()">🔄 刷新</button>
        <button *ngIf="canCreate" class="btn btn-primary" [routerLink]="['/requests']">📝 新建申领单</button>
      </div>
    </div>

    <div class="stat-grid">
      <div class="stat-card info">
        <div class="label">待我处理</div>
        <div class="value">{{ stats?.my_pending || 0 }}</div>
        <div class="sub">分配至当前登录用户</div>
      </div>
      <div class="stat-card warn">
        <div class="label">临期申领单</div>
        <div class="value">{{ stats?.deadline.near_deadline || 0 }}</div>
        <div class="sub">3 天内到期</div>
      </div>
      <div class="stat-card danger">
        <div class="label">逾期申领单</div>
        <div class="value">{{ stats?.deadline.overdue || 0 }}</div>
        <div class="sub">节点超时请立即处理</div>
      </div>
      <div class="stat-card danger">
        <div class="label">异常阻塞</div>
        <div class="value">{{ stats?.status.exceptions || 0 }}</div>
        <div class="sub">缺材料/证据/冲突等</div>
      </div>
      <div class="stat-card info">
        <div class="label">待审核</div>
        <div class="value">{{ stats?.status.pending || 0 }}</div>
        <div class="sub">行政经理待处理</div>
      </div>
      <div class="stat-card warn">
        <div class="label">审核通过待扣减</div>
        <div class="value">{{ stats?.status.approved || 0 }}</div>
        <div class="sub">后勤主管处理中</div>
      </div>
      <div class="stat-card success">
        <div class="label">已同步</div>
        <div class="value">{{ stats?.status.synced || 0 }}</div>
        <div class="sub">库存已扣减并完成</div>
      </div>
      <div class="stat-card warn">
        <div class="label">紧急申领</div>
        <div class="value">{{ stats?.status.urgent || 0 }}</div>
        <div class="sub">优先处理</div>
      </div>
    </div>

    <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(420px, 1fr)); gap: 16px; margin-top: 18px;">
      <!-- 业务模块 1: 办公用品 -->
      <div class="card">
        <h2>🪑 办公用品模块 <span style="font-size:12px; color:#8c8c8c; font-weight:normal;">（库存线索 / 低库存预警）</span></h2>
        <table class="mini-table">
          <thead>
            <tr><th>用品名</th><th>分类</th><th>库存</th><th>状态</th></tr>
          </thead>
          <tbody>
            <tr *ngFor="let s of supplies | slice:0:6">
              <td>{{ s.name }}</td>
              <td><span style="font-size:12px; color:#8c8c8c;">{{ s.category }}</span></td>
              <td>
                <div style="display:flex; align-items:center; gap:8px;">
                  <span>{{ s.stock }} {{ s.unit }}</span>
                  <div class="progress-bar" style="width:50px;">
                    <div class="fill" [class.warn]="s.stock <= s.min_stock*2" [class.danger]="s.stock <= s.min_stock"
                      [style.width]="(s.stock/Math.max(s.min_stock*3, s.stock)*100)+'%'"></div>
                  </div>
                </div>
              </td>
              <td>
                <span *ngIf="s.stock <= s.min_stock" class="tag tag-exception">⚠️ 低库存</span>
                <span *ngIf="s.stock > s.min_stock && s.stock <= s.min_stock*2" class="tag tag-near">库存偏低</span>
                <span *ngIf="s.stock > s.min_stock*2" class="tag tag-synced">正常</span>
              </td>
            </tr>
          </tbody>
        </table>
        <div style="margin-top:10px; text-align:right;">
          <a class="btn btn-link" [routerLink]="['/supplies']">查看全部办公用品 →</a>
        </div>
      </div>

      <!-- 业务模块 2: 申领审批 -->
      <div class="card">
        <h2>✅ 申领审批模块 <span style="font-size:12px; color:#8c8c8c; font-weight:normal;">（行政经理 · 待审核队列）</span></h2>
        <table class="mini-table">
          <thead><tr><th>编号</th><th>标题</th><th>状态</th><th>截止</th><th>操作</th></tr></thead>
          <tbody>
            <tr *ngFor="let r of pendingList | slice:0:5">
              <td style="font-family: monospace; font-size: 12px;">{{ r.request_no }}</td>
              <td style="max-width:200px;">
                <div style="white-space: nowrap; overflow:hidden; text-overflow:ellipsis;">
                  <span *ngIf="r.urgent" class="tag tag-urgent" style="margin-right:5px;">急</span>
                  {{ r.title }}
                </div>
              </td>
              <td>
                <span *ngIf="r.has_exception" class="tag tag-exception" style="margin-right:4px;">异常</span>
                <span class="tag tag-pending">待审核</span>
              </td>
              <td>
                <span [class]="'tag tag-'+r.deadline_group">{{ r.deadline_group }}</span>
                <div style="font-size:11px; color:#8c8c8c;">{{ r.deadline }}</div>
              </td>
              <td><button class="btn btn-primary btn-sm" [routerLink]="['/requests', r.id]">办理</button></td>
            </tr>
            <tr *ngIf="!pendingList.length"><td colspan="5" style="text-align:center; color:#8c8c8c;">暂无待审核单据</td></tr>
          </tbody>
        </table>
        <div style="margin-top:10px; text-align:right;">
          <a class="btn btn-link" [routerLink]="['/requests']" [queryParams]="{status:'待审核'}">进入待审核队列 →</a>
        </div>
      </div>

      <!-- 业务模块 3: 库存扣减 -->
      <div class="card">
        <h2>📦 库存扣减模块 <span style="font-size:12px; color:#8c8c8c; font-weight:normal;">（后勤主管 · 审核通过队列）</span></h2>
        <table class="mini-table">
          <thead><tr><th>编号</th><th>标题</th><th>申请人</th><th>截止</th><th>操作</th></tr></thead>
          <tbody>
            <tr *ngFor="let r of approvedList | slice:0:5">
              <td style="font-family: monospace; font-size: 12px;">{{ r.request_no }}</td>
              <td>
                <div style="white-space: nowrap; overflow:hidden; text-overflow:ellipsis; max-width: 160px;">
                  <span *ngIf="r.has_exception" class="tag tag-exception" style="margin-right:4px;">异常</span>
                  {{ r.title }}
                </div>
              </td>
              <td>{{ r.applicant_name }}</td>
              <td>
                <span [class]="'tag tag-'+r.deadline_group">{{ r.deadline_group }}</span>
                <div style="font-size:11px; color:#8c8c8c;">{{ r.deadline }}</div>
              </td>
              <td><button class="btn btn-success btn-sm" [routerLink]="['/requests', r.id]">扣减</button></td>
            </tr>
            <tr *ngIf="!approvedList.length"><td colspan="5" style="text-align:center; color:#8c8c8c;">暂无待扣减单据</td></tr>
          </tbody>
        </table>
        <div style="margin-top:10px; text-align:right;">
          <a class="btn btn-link" [routerLink]="['/requests']" [queryParams]="{status:'审核通过'}">进入库存扣减队列 →</a>
        </div>
      </div>

      <!-- 到期预警 -->
      <div class="card">
        <h2>⏰ 到期预警模块 <span style="font-size:12px; color:#8c8c8c; font-weight:normal;">（正常 / 临期 / 逾期 分组）</span></h2>
        <div style="display:grid; grid-template-columns: repeat(3, 1fr); gap: 10px; margin-bottom: 12px;">
          <div class="mini-stat success" [routerLink]="['/warning']" [queryParams]="{group:'正常'}">
            <div class="n">{{ stats?.deadline.normal || 0 }}</div>
            <div class="l">正常 <span style="font-size:10px;">(3天以上)</span></div>
          </div>
          <div class="mini-stat warn" [routerLink]="['/warning']" [queryParams]="{group:'临期'}">
            <div class="n">{{ stats?.deadline.near_deadline || 0 }}</div>
            <div class="l">临期 <span style="font-size:10px;">(3天内)</span></div>
          </div>
          <div class="mini-stat danger" [routerLink]="['/warning']" [queryParams]="{group:'逾期'}">
            <div class="n">{{ stats?.deadline.overdue || 0 }}</div>
            <div class="l">逾期 <span style="font-size:10px;">(已超期)</span></div>
          </div>
        </div>
        <h4 style="margin: 6px 0 8px; font-size: 13px; color: #8c8c8c;">需关注单据（按优先级）</h4>
        <div class="attention-list">
          <div *ngFor="let r of attentionList" class="attention-item" [routerLink]="['/requests', r.id]">
            <span class="badge-dot" [class.red]="r.deadline_group==='逾期'"
              [class.orange]="r.deadline_group==='临期'" [class.blue]="r.deadline_group==='正常'"></span>
            <span style="font-family: monospace; font-size: 12px; color: #8c8c8c;">{{ r.request_no }}</span>
            <span style="flex:1; margin-left:6px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">{{ r.title }}</span>
            <span [class]="'tag tag-'+r.deadline_group">{{ r.deadline_group }}</span>
            <span class="tag tag-pending" style="margin-left:5px;">{{ r.status }}</span>
          </div>
          <div *ngIf="!attentionList.length" style="color:#8c8c8c; font-size:13px; text-align:center; padding: 14px;">暂无需要关注的单据 🎉</div>
        </div>
        <div style="margin-top:10px; text-align:right;">
          <a class="btn btn-link" [routerLink]="['/warning']">进入到期预警中心 →</a>
        </div>
      </div>
    </div>

    <div class="card" style="margin-top: 18px;">
      <h2>🧾 最新处理记录（操作审计）</h2>
      <table class="mini-table">
        <thead><tr><th>时间</th><th>单据</th><th>操作</th><th>处理人</th><th>状态变化</th><th>说明</th></tr></thead>
        <tbody>
          <tr *ngFor="let rec of recentRecords">
            <td style="font-size:12px; color:#8c8c8c;">{{ rec.created_at }}</td>
            <td style="font-family:monospace; font-size:12px;">
              <a [routerLink]="['/requests', rec.request_id]">{{ rec.request_no || rec.request_id }}</a>
            </td>
            <td><b>{{ rec.action }}</b></td>
            <td><span style="font-size:12px;">{{ rec.operator_name }}</span>
              <span class="tag tag-normal" style="margin-left:4px;">{{ rec.operator_role }}</span></td>
            <td>
              <span *ngIf="rec.from_status">{{ rec.from_status }} →</span>
              <b>{{ rec.to_status || '-' }}</b>
            </td>
            <td style="font-size:12px; color:#8c8c8c; max-width:240px;">
              {{ rec.remark || '' }}
              <span *ngIf="rec.exception_detected" style="color:#ff4d4f;"> · 异常: {{ rec.exception_detected }}</span>
            </td>
          </tr>
          <tr *ngIf="!recentRecords.length"><td colspan="6" style="text-align:center; color:#8c8c8c;">暂无记录</td></tr>
        </tbody>
      </table>
    </div>
  `,
  styles: [`
    .mini-table { width: 100%; border-collapse: collapse; font-size: 13px; }
    .mini-table th, .mini-table td { padding: 7px 8px; border-bottom: 1px solid #f0f0f0; text-align: left; }
    .mini-table th { background: #fafafa; color: #595959; font-weight: 500; font-size: 12px; }
    .mini-stat { padding: 14px; border-radius: 8px; text-align: center; cursor: pointer; transition: .15s; }
    .mini-stat:hover { transform: translateY(-1px); }
    .mini-stat .n { font-size: 24px; font-weight: 600; }
    .mini-stat .l { font-size: 13px; margin-top: 2px; }
    .mini-stat.success { background: #f6ffed; color: #237804; }
    .mini-stat.warn { background: #fffbe6; color: #874d00; }
    .mini-stat.danger { background: #fff1f0; color: #8c0014; }
    .attention-list { max-height: 210px; overflow-y: auto; }
    .attention-item { display: flex; align-items: center; gap: 6px; padding: 8px 10px; border-radius: 6px;
      cursor: pointer; font-size: 13px; }
    .attention-item:hover { background: #f0f7ff; }
  `]
})
export class DashboardComponent implements OnInit {
  Math = Math;
  stats: DashboardStats | null = null;
  supplies: OfficeSupply[] = [];
  pendingList: SupplyRequest[] = [];
  approvedList: SupplyRequest[] = [];
  attentionList: SupplyRequest[] = [];
  recentRecords: any[] = [];

  constructor(public auth: AuthState, private api: ApiService) {}

  get canCreate() {
    return this.auth.isRole(['行政专员', '后勤主管', '申请人']);
  }

  ngOnInit() {
    this.refresh();
  }

  refresh() {
    this.api.dashboardStats().subscribe((res: any) => { if (res.success) this.stats = res.data; });
    this.api.listSupplies({ lowStock: '1' }).subscribe((res: any) => {
      if (res.success) this.supplies = res.data;
      if (!this.supplies.length) this.api.listSupplies().subscribe((r: any) => { if (r.success) this.supplies = r.data; });
    });
    this.api.listRequests({ status: '待审核', handler_only: '1' }).subscribe((res: any) => {
      if (res.success) this.pendingList = res.data.slice(0, 5);
    });
    this.api.listRequests({ status: '审核通过', handler_only: '1' }).subscribe((res: any) => {
      if (res.success) this.approvedList = res.data.slice(0, 5);
    });
    this.api.listRequests({}).subscribe((res: any) => {
      if (res.success) {
        const all: SupplyRequest[] = res.data;
        this.attentionList = all
          .filter(r => r.status !== '已同步')
          .sort((a, b) => {
            const order: any = { '逾期': 0, '临期': 1, '正常': 2 };
            if (order[a.deadline_group] !== order[b.deadline_group]) return order[a.deadline_group] - order[b.deadline_group];
            if (b.urgent !== a.urgent) return b.urgent - a.urgent;
            return a.deadline.localeCompare(b.deadline);
          })
          .slice(0, 8);

        const map = new Map<string, string>();
        all.forEach(r => map.set(r.id, r.request_no));
        this.recentRecords = [];
        all.forEach(r => (r.records || []).forEach(rc => {
          (rc as any).request_no = map.get(r.id);
          (rc as any).request_id = r.id;
          this.recentRecords.push(rc as any);
        }));
        this.recentRecords.sort((a, b) => b.created_at.localeCompare(a.created_at));
        this.recentRecords = this.recentRecords.slice(0, 10);
      }
    });
  }
}
