import { Component, OnInit, inject, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink, ActivatedRoute, NavigationExtras } from '@angular/router';
import { OrderService } from '../../services/order.service';
import { AuthService } from '../../services/auth.service';
import { ToastService } from '../../services/toast.service';
import {
  InspectionOrder, STATUS_TAG_CLASS, ROLE_LABEL, BatchResult
} from '../../models';

@Component({
  selector: 'app-batch',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  template: `
    <div style="display:">
      <div class="mb-12" style="display:flex;gap:12px;align-items:center;">
        <a (click)="backToList()" class="text-blue" style="cursor:pointer;">← 返回列表</a>
        <h2 style="font-size:18px;">📦 月底集中处理来料检验单</h2>
        <span class="tag tag-blue">角色：{{ ROLE_LABEL[auth.role()] }}</span>
      </div>

      <div class="card mb-16">
        <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:12px;">
          <div class="stat-card">
            <div class="stat-label">可处理 (待审核)</div>
            <div class="stat-num" style="color:#e6a23c;">{{ processable().length }}</div>
            <div class="text-sm text-muted">逾期 {{ overdueInProcessable() }} 张</div>
          </div>
          <div class="stat-card">
            <div class="stat-label">可复核 (审核通过)</div>
            <div class="stat-num" style="color:#409eff;">{{ reviewable().length }}</div>
            <div class="text-sm text-muted">逾期 {{ overdueInReviewable() }} 张</div>
          </div>
          <div class="stat-card">
            <div class="stat-label">已选中</div>
            <div class="stat-num" style="color:#67c23a;">{{ selected.size }}</div>
            <div class="text-sm text-muted">其中逾期 {{ selectedOverdueCount() }} 张</div>
          </div>
          <div class="stat-card">
            <div class="stat-label">风险提示</div>
            <div class="stat-num" [ngClass]="riskLevel() === 'high' ? 'text-red' : 'text-orange'">
              {{ riskLevel() === 'high' ? '高' : (riskLevel() === 'medium' ? '中' : '低') }}
            </div>
            <div class="text-sm text-muted">
              {{ riskTip() }}
            </div>
          </div>
        </div>

        <div class="tabs" style="margin-top:20px;">
          <div class="tab-item"
               [class.active]="tab === 'process'"
               (click)="tab = 'process';selected.clear()">
            🔧 待处理（车间主任处理）
            <span class="badge tag-orange">{{ processable().length }}</span>
          </div>
          <div class="tab-item"
               [class.active]="tab === 'review'"
               (click)="tab = 'review';selected.clear()">
            ✅ 待复核（厂务经理复核同步）
            <span class="badge tag-blue">{{ reviewable().length }}</span>
          </div>
        </div>

        <div style="padding:12px 16px;background:#fff7e6;border:1px solid #ffe58f;border-radius:4px;margin-bottom:12px;">
          <div style="color:#ad6800;font-size:13px;">
            ⚠️ <strong>月底处理规则：</strong>
            若所选单据全部为逾期状态，则<strong>不能整批放行</strong>，需单独处理；部分逾期可批量通过（逾期会单独列表展示原因）。
            补正动作和异常原因均已在处理轨迹中留痕。
          </div>
        </div>

        <div class="flex-between mb-12">
          <div class="flex gap-8">
            <select [(ngModel)]="filter.overdue" style="width:140px;">
              <option value="all">全部（含逾期）</option>
              <option value="overdue">仅看逾期</option>
              <option value="normal">仅看非逾期</option>
            </select>
            <select [(ngModel)]="filter.lack" style="width:160px;">
              <option value="all">全部（含缺材料）</option>
              <option value="lack">仅看缺材料</option>
              <option value="normal">仅看材料齐全</option>
            </select>
            <select [(ngModel)]="filter.business" style="width:180px;">
              <option value="all">全部业务线</option>
              <option value="inspection">来料检验</option>
              <option value="defect">不良判定</option>
              <option value="registration">来料检验单登记</option>
            </select>
            <button class="btn-default btn-sm" (click)="applyFilter()">应用筛选</button>
          </div>
          <div class="flex gap-8">
            <button class="btn-default btn-sm" (click)="selectAll()">全选当前筛选</button>
            <button class="btn-default btn-sm" (click)="selected.clear()">清空选中</button>
          </div>
        </div>

        <table>
          <thead>
            <tr>
              <th style="width:36px;">
                <input type="checkbox" [checked]="allSelected()" (change)="toggleAll()" />
              </th>
              <th>单号 / 业务线</th>
              <th>物料</th>
              <th>数量 / 供应商</th>
              <th>截止日期</th>
              <th>检验 / 判定</th>
              <th>标签</th>
              <th>当前处理人</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            <tr *ngFor="let o of filteredList()">
              <td>
                <input type="checkbox" [checked]="selected.has(o.id)" (change)="toggle(o.id)" />
              </td>
              <td>
                <div><a [routerLink]="['/orders', o.id]" class="text-blue">{{ o.order_no }}</a></div>
                <div class="text-sm text-muted">{{ o.business_line_name }}</div>
              </td>
              <td>
                <div>{{ o.material_name }}</div>
                <div class="text-sm text-muted">{{ o.material_code }}</div>
              </td>
              <td>
                <div>{{ o.quantity }} {{ o.unit }}</div>
                <div class="text-sm text-muted">{{ o.supplier }}</div>
              </td>
              <td>
                <div [ngClass]="{'text-red':o.is_overdue}">{{ o.deadline }}</div>
                <div class="text-sm" *ngIf="o.is_overdue" style="color:#f56c6c;">⚠️ 已逾期</div>
              </td>
              <td>
                <div>{{ o.inspection_result_name || '—' }}</div>
                <div class="text-sm text-muted">{{ o.defect_judgment_name || '—' }}</div>
              </td>
              <td style="line-height:1.8;">
                <span *ngIf="o.is_overdue" class="tag tag-red">逾期</span>
                <span *ngIf="o.lack_material" class="tag tag-orange">缺材料</span>
                <span *ngIf="o.is_concurrent_conflict" class="tag tag-purple">并发冲突</span>
                <span *ngIf="o.abnormal_reason" class="tag tag-orange" [title]="o.abnormal_reason">有异常</span>
                <span *ngIf="!o.is_overdue && !o.lack_material && !o.is_concurrent_conflict && !o.abnormal_reason"
                      class="tag tag-green">正常</span>
              </td>
              <td>
                <div>{{ o.current_handler_name }}</div>
                <div class="text-sm text-muted">{{ o.current_handler_role }}</div>
              </td>
              <td>
                <a [routerLink]="['/orders', o.id]" class="text-blue">查看</a>
              </td>
            </tr>
            <tr *ngIf="filteredList().length === 0">
              <td colspan="9" style="padding:40px;text-align:center;color:#909399;">暂无数据</td>
            </tr>
          </tbody>
        </table>

        <div class="flex-between mt-16"
             style="padding:16px;background:#f5f7fa;border-radius:4px;">
          <div>
            <div class="text-sm">
              共 {{ filteredList().length }} 条 · 已选
              <strong style="color:#409eff;">{{ selected.size }}</strong> 条
              <span *ngIf="selectedOverdueCount() > 0" class="text-red">
                 · 其中逾期 {{ selectedOverdueCount() }} 条
              </span>
            </div>
            <div *ngIf="selected.size > 0" class="text-sm text-muted mt-8">
              单号：{{ selectedOrderNos() }}
            </div>
          </div>
          <div class="flex gap-8">
            <textarea placeholder="批量处理备注（会写入审计轨迹）"
                      [(ngModel)]="batchComment"
                      style="width:300px;"></textarea>
            <button [ngClass]="batchBtnClass()"
                    [disabled]="selected.size === 0 || submitting()"
                    (click)="submitBatch()">
              {{ submitting() ? '处理中...' : batchBtnText() }}
            </button>
          </div>
        </div>

        <div *ngIf="selectedOverdueCount() > 0 && selectedOverdueCount() === selected.size && selected.size > 1"
             style="margin-top:12px;padding:12px 14px;background:#fef0f0;border:1px solid #fbc4c4;border-radius:4px;color:#f56c6c;font-size:13px;">
          ❌ <strong>不满足月底批量放行条件：</strong>所选 {{ selected.size }} 张单据全部为逾期，不能整批放行。
          请：① 单独处理这些单据；或 ② 选择部分非逾期单据批量处理。
        </div>
        <div *ngIf="selectedOverdueCount() > 0 && selectedOverdueCount() < selected.size"
             style="margin-top:12px;padding:12px 14px;background:#fff7e6;border:1px solid #ffe58f;border-radius:4px;color:#ad6800;font-size:13px;">
          ⚠️ <strong>部分逾期提醒：</strong>所选单据中逾期 {{ selectedOverdueCount() }} 张、正常 {{ selected.size - selectedOverdueCount() }} 张。
          点击执行后，逾期单据会单独失败并显示原因（非逾期可正常通过）。
        </div>
      </div>

      <div *ngIf="lastResult()" class="card mb-16">
        <h3 style="font-size:15px;margin-bottom:12px;">
          📊 上一次批量处理结果
          <span class="tag tag-blue" style="margin-left:8px;">{{ lastResult()!.batch_no }}</span>
        </h3>
        <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin-bottom:12px;">
          <div class="stat-card"><div class="stat-label">总数</div><div class="stat-num" style="color:#409eff;">{{ lastResult()!.success.length + lastResult()!.failed.length }}</div></div>
          <div class="stat-card"><div class="stat-label">成功</div><div class="stat-num text-green">{{ lastResult()!.success.length }}</div></div>
          <div class="stat-card"><div class="stat-label">失败</div><div class="stat-num text-red">{{ lastResult()!.failed.length }}</div></div>
        </div>
        <table *ngIf="lastResult()!.success.length > 0" style="margin-bottom:16px;">
          <thead>
            <tr>
              <th style="width:36px;"></th>
              <th>单号</th>
              <th>状态</th>
              <th>处理</th>
            </tr>
          </thead>
          <tbody>
            <tr *ngFor="let s of lastResult()!.success">
              <td><span class="text-green">✅</span></td>
              <td>
                <a [routerLink]="['/orders', s.id]" [queryParams]="getDetailQuery(s.id)" class="text-blue">
                  {{ s.order_no }}
                </a>
              </td>
              <td><span class="tag tag-green">处理成功</span></td>
              <td>
                <a [routerLink]="['/orders', s.id]" [queryParams]="getDetailQuery(s.id)"
                   class="btn-default btn-sm">查看详情</a>
              </td>
            </tr>
          </tbody>
        </table>
        <table *ngIf="lastResult()!.failed.length > 0">
          <thead>
            <tr>
              <th style="width:36px;"></th>
              <th>单号</th>
              <th>失败原因</th>
              <th>处理</th>
            </tr>
          </thead>
          <tbody>
            <tr *ngFor="let f of lastResult()!.failed">
              <td><span class="text-red">❌</span></td>
              <td>
                <a [routerLink]="['/orders', f.id]" [queryParams]="getDetailQuery(f.id)" class="text-blue">
                  {{ f.order_no }}
                </a>
              </td>
              <td class="text-red">{{ f.reason }}</td>
              <td>
                <a [routerLink]="['/orders', f.id]" [queryParams]="getDetailQuery(f.id)"
                   class="btn-default btn-sm">单独处理</a>
              </td>
            </tr>
          </tbody>
        </table>
        <div style="margin-top:16px;text-align:right;">
          <button class="btn-primary" (click)="backToList()">
            🔄 返回列表查看最新状态（将自动刷新）
          </button>
        </div>
      </div>
    </div>
  `
})
export class BatchComponent implements OnInit {
  private orderSvc = inject(OrderService);
  private toast = inject(ToastService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  auth = inject(AuthService);

  ROLE_LABEL = ROLE_LABEL;
  STATUS_TAG_CLASS = STATUS_TAG_CLASS;

  loading = signal(false);
  submitting = signal(false);
  orders = signal<InspectionOrder[]>([]);
  ordersMap: Record<number, InspectionOrder> = {};
  selected = new Set<number>();
  tab: 'process' | 'review' = 'process';
  filter: any = { overdue: 'all', lack: 'all', business: 'all' };
  _filtered: InspectionOrder[] = [];
  batchComment = '';
  _lastResult: BatchResult | null = null;
  _pendingIds: number[] = [];

  ngOnInit() {
    if (this.auth.hasRole('manager')) {
      this.tab = 'review';
    } else if (!this.auth.hasRole('director')) {
      this.toast.warning('只有车间主任和厂务经理可使用批量处理');
    }
    const idsParam = this.route.snapshot.queryParamMap.get('ids');
    if (idsParam) {
      this._pendingIds = idsParam.split(',').map(s => Number(s.trim())).filter(n => !isNaN(n));
    }
    this.fetchAll();
  }

  backToList() {
    const extras: NavigationExtras = { queryParams: {} };
    if (this._lastResult) extras.queryParams!['refresh'] = Date.now();
    this.router.navigate(['/orders'], extras);
  }

  getDetailQuery(orderId: number): any {
    const q: any = { refresh: Date.now() };
    if (this._lastResult?.batch_no) {
      q.batch_no = this._lastResult.batch_no;
    }
    return q;
  }

  fetchAll() {
    this.loading.set(true);
    this.orderSvc.list({ page: 1, page_size: 999 }).subscribe({
      next: res => {
        this.loading.set(false);
        if (res.code === 0) {
          this.orders.set(res.data);
          this.ordersMap = {};
          res.data.forEach(o => { this.ordersMap[o.id] = o; });
          this.applyFilter();
          if (this._pendingIds.length > 0) {
            this._pendingIds.forEach(id => {
              if (this.ordersMap[id]) this.selected.add(id);
            });
            if (this.selected.size > 0) {
              this.toast.info(`已从列表带入 ${this.selected.size} 张勾选单据`);
            }
            this._pendingIds = [];
          }
        }
      },
      error: () => this.loading.set(false)
    });
  }

  processable() {
    return this.orders().filter(o => o.status === 'pending');
  }
  reviewable() {
    return this.orders().filter(o => o.status === 'approved');
  }
  overdueInProcessable() {
    return this.processable().filter(o => o.is_overdue).length;
  }
  overdueInReviewable() {
    return this.reviewable().filter(o => o.is_overdue).length;
  }
  filteredList() {
    return this._filtered;
  }
  selectedOverdueCount() {
    let c = 0;
    this.selected.forEach(id => {
      if (this.ordersMap[id]?.is_overdue) c++;
    });
    return c;
  }

  applyFilter() {
    let base: InspectionOrder[] =
      this.tab === 'process' ? this.processable() : this.reviewable();
    if (this.filter.overdue === 'overdue') {
      base = base.filter(o => o.is_overdue);
    } else if (this.filter.overdue === 'normal') {
      base = base.filter(o => !o.is_overdue);
    }
    if (this.filter.lack === 'lack') {
      base = base.filter(o => o.lack_material);
    } else if (this.filter.lack === 'normal') {
      base = base.filter(o => !o.lack_material);
    }
    if (this.filter.business !== 'all') {
      base = base.filter(o => o.business_line === this.filter.business);
    }
    this._filtered = base;
  }

  toggle(id: number) {
    this.selected.has(id) ? this.selected.delete(id) : this.selected.add(id);
  }
  allSelected() {
    return this._filtered.length > 0 && this._filtered.every(o => this.selected.has(o.id));
  }
  toggleAll() {
    if (this.allSelected()) {
      this._filtered.forEach(o => this.selected.delete(o.id));
    } else {
      this._filtered.forEach(o => this.selected.add(o.id));
    }
  }
  selectAll() {
    this._filtered.forEach(o => this.selected.add(o.id));
  }

  lastResult() { return this._lastResult; }

  selectedOrderNos() {
    const arr: string[] = [];
    this.selected.forEach(id => {
      const o = this.ordersMap[id];
      if (o) arr.push(o.order_no);
    });
    return arr.join(', ');
  }

  riskLevel() {
    const c = this.selectedOverdueCount();
    const t = this.selected.size;
    if (t === 0) return 'low';
    if (c === t && t > 1) return 'high';
    if (c > 0) return 'medium';
    return 'low';
  }
  riskTip() {
    const t = this.selected.size;
    if (t === 0) return '请选择要批量处理的单据';
    const c = this.selectedOverdueCount();
    if (c === t && t > 1) return '全部逾期，禁止整批放行';
    if (c > 0) return '部分逾期，逾期将单独失败';
    return '无逾期风险';
  }

  batchBtnClass() {
    return this.tab === 'process' ? 'btn-primary' : 'btn-success';
  }
  batchBtnText() {
    const n = this.selected.size;
    if (n === 0) return '请选择单据';
    const label = this.tab === 'process' ? '提交处理 (审核通过)' : '复核通过并同步';
    return `${label} · ${n} 张`;
  }

  submitBatch() {
    if (this.selected.size === 0) {
      this.toast.warning('请选择至少一张单据');
      return;
    }
    const target_status = this.tab === 'process' ? 'approved' : 'synced';
    const role = this.auth.role();
    if (target_status === 'approved' && role !== 'director') {
      this.toast.error('只有车间主任可执行批量处理');
      return;
    }
    if (target_status === 'synced' && role !== 'manager') {
      this.toast.error('只有厂务经理可执行批量复核同步');
      return;
    }
    this.submitting.set(true);
    this.orderSvc.batchProcess({
      ids: Array.from(this.selected),
      target_status,
      comment: this.batchComment
    }).subscribe({
      next: res => {
        this.submitting.set(false);
        if (res.code === 0 || res.code === 400) {
          this._lastResult = res.data;
          if (res.code === 0) {
            this.toast.success(res.message || `批量处理完成：成功 ${res.data.success.length}，失败 ${res.data.failed.length}`);
          } else {
            this.toast.error(res.message || '批量处理失败');
          }
          this.selected.clear();
          this.fetchAll();
        }
      },
      error: () => this.submitting.set(false)
    });
  }
}
