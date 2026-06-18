import { Component, OnInit, inject, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink, ActivatedRoute } from '@angular/router';
import { OrderService } from '../../services/order.service';
import { AuthService } from '../../services/auth.service';
import { ToastService } from '../../services/toast.service';
import {
  InspectionOrder, BusinessLine, OrderStatus,
  BUSINESS_LABEL, STATUS_LABEL, STATUS_TAG_CLASS, ROLE_LABEL
} from '../../models';

@Component({
  selector: 'app-list',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  template: `
    <div class="mb-16">
      <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin-bottom:16px;">
        <div class="stat-card">
          <div class="stat-label">单据总数</div>
          <div class="stat-num" style="color:#409eff;">{{ stats()?.total ?? 0 }}</div>
          <div class="text-sm text-muted">
            检验 {{ stats()?.inspection_count ?? 0 }} ·
            判定 {{ stats()?.defect_count ?? 0 }} ·
            登记 {{ stats()?.registration_count ?? 0 }}
          </div>
        </div>
        <div class="stat-card">
          <div class="stat-label">待审核 (车间主任)</div>
          <div class="stat-num" style="color:#e6a23c;">{{ stats()?.pending ?? 0 }}</div>
          <div class="text-sm text-muted">
            逾期 <span class="text-red">{{ stats()?.overdue ?? 0 }}</span> 张需优先处理
          </div>
        </div>
        <div class="stat-card">
          <div class="stat-label">审核通过 (厂务复核)</div>
          <div class="stat-num" style="color:#409eff;">{{ stats()?.approved ?? 0 }}</div>
          <div class="text-sm text-muted">
            退回 <span class="text-red">{{ stats()?.returned ?? 0 }}</span> 张
          </div>
        </div>
        <div class="stat-card">
          <div class="stat-label">异常预警</div>
          <div class="stat-num" style="color:#f56c6c;">
            {{ (stats()?.lack_material ?? 0) + (stats()?.overdue ?? 0) + (stats()?.conflict ?? 0) }}
          </div>
          <div class="text-sm text-muted">
            缺料 {{ stats()?.lack_material ?? 0 }} · 逾期 {{ stats()?.overdue ?? 0 }} · 冲突 {{ stats()?.conflict ?? 0 }}
          </div>
        </div>
      </div>

      <div class="card">
        <div class="flex-between mb-16">
          <h3 style="font-size:16px;">📋 来料检验单管理</h3>
          <div class="flex gap-8">
            <button *ngIf="auth.hasRole('planner')" class="btn-primary" (click)="showCreate = true">
              + 新建单据
            </button>
            <button *ngIf="auth.hasRole('director','manager')"
                    class="btn-success"
                    [disabled]="selectedIds().length === 0"
                    (click)="goToBatch()">
              📦 月底批量处理 ({{ selectedIds().length }} 选中)
            </button>
          </div>
        </div>

        <div class="tabs">
          <div class="tab-item"
               [class.active]="activeTab === 'all'"
               (click)="switchTab('all')">
            全部业务
            <span class="badge tag-gray">{{ stats()?.total ?? 0 }}</span>
          </div>
          <div class="tab-item"
               *ngFor="let b of businessLines"
               [class.active]="activeTab === b.key"
               (click)="switchTab(b.key)">
            {{ b.label }}
            <span class="badge tag-gray">{{ b.count }}</span>
          </div>
        </div>

        <div class="flex-between mb-12" style="gap:12px;flex-wrap:wrap;">
          <div class="flex gap-8" style="flex-wrap:wrap;">
            <select [(ngModel)]="query.status" (change)="fetch()">
              <option value="all">全部状态</option>
              <option *ngFor="let s of statuses" [value]="s.key">{{ s.label }}</option>
            </select>
            <select [(ngModel)]="query.is_overdue" (change)="fetch()">
              <option [value]="'all'">是否逾期</option>
              <option [value]="1">仅逾期</option>
              <option [value]="0">不逾期</option>
            </select>
            <select [(ngModel)]="query.lack_material" (change)="fetch()">
              <option [value]="'all'">是否缺材料</option>
              <option [value]="1">仅缺材料</option>
              <option [value]="0">材料齐全</option>
            </select>
          </div>
          <div class="flex gap-8">
            <input [(ngModel)]="query.keyword" (keyup.enter)="fetch()"
                   placeholder="单号/物料/供应商关键词" style="width:240px;" />
            <button class="btn-default" (click)="fetch()">🔍 查询</button>
            <button class="btn-default" (click)="resetQuery()">重置</button>
          </div>
        </div>

        <div *ngIf="orders().length === 0 && !loading()"
             style="padding:60px;text-align:center;color:#909399;">
          暂无单据数据
        </div>

        <table *ngIf="orders().length > 0">
          <thead>
            <tr>
              <th style="width:36px;">
                <input type="checkbox" [checked]="allSelected()" (change)="toggleAll()" />
              </th>
              <th>单号 / 业务线</th>
              <th>物料信息</th>
              <th>数量 / 供应商</th>
              <th>计划 / 截止</th>
              <th>状态</th>
              <th>当前处理人</th>
              <th>异常标签</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            <tr *ngFor="let o of orders()">
              <td>
                <input type="checkbox" [checked]="isSelected(o.id)" (change)="toggleId(o.id)" />
              </td>
              <td>
                <div style="font-weight:500;">
                  <a [routerLink]="['/orders', o.id]">{{ o.order_no }}</a>
                </div>
                <div class="text-sm text-muted mt-8">{{ o.business_line_name }}</div>
              </td>
              <td>
                <div>{{ o.material_name }}</div>
                <div class="text-sm text-muted">{{ o.material_code || '-' }}</div>
              </td>
              <td>
                <div>{{ o.quantity }} {{ o.unit }}</div>
                <div class="text-sm text-muted">{{ o.supplier || '-' }}</div>
              </td>
              <td>
                <div>{{ o.plan_date || '-' }}</div>
                <div class="text-sm" [ngClass]="o.is_overdue ? 'text-red' : 'text-muted'">
                  {{ o.deadline || '-' }}
                </div>
              </td>
              <td>
                <span class="tag" [ngClass]="STATUS_TAG_CLASS[o.status]">{{ o.status_name }}</span>
                <div class="text-sm text-muted mt-8">
                  <span *ngIf="o.inspection_result_name">检:{{ o.inspection_result_name }}</span>
                  <span *ngIf="o.defect_judgment_name" style="margin-left:6px;">判:{{ o.defect_judgment_name }}</span>
                </div>
              </td>
              <td>
                <div>{{ o.current_handler_name || '-' }}</div>
                <div class="text-sm text-muted">{{ o.current_handler_role || '-' }}</div>
              </td>
              <td style="line-height:1.8;">
                <span *ngIf="o.lack_material" class="tag tag-red">缺材料</span>
                <span *ngIf="o.is_overdue" class="tag tag-red">逾期</span>
                <span *ngIf="o.status === 'returned'" class="tag tag-orange">已退回</span>
                <span *ngIf="o.is_concurrent_conflict" class="tag tag-purple">并发冲突</span>
                <span *ngIf="!o.lack_material && !o.is_overdue && o.status !== 'returned' && !o.is_concurrent_conflict"
                      class="text-muted">-</span>
              </td>
              <td>
                <a [routerLink]="['/orders', o.id]" class="text-blue">查看详情</a>
                <span style="margin:0 4px;color:#ddd;">|</span>
                <button *ngIf="o.can_correct !== false && auth.hasRole('planner') && (o.status === 'pending' || o.status === 'returned')"
                        class="btn-sm" style="background:transparent;color:#e6a23c;padding:0;"
                        [routerLink]="['/orders', o.id]">补正</button>
                <ng-container *ngIf="o.can_process !== false && auth.hasRole('director') && o.status === 'pending'">
                  <span style="margin:0 4px;color:#ddd;">|</span>
                  <button class="btn-sm" style="background:transparent;color:#409eff;padding:0;"
                          [routerLink]="['/orders', o.id]">处理</button>
                </ng-container>
                <ng-container *ngIf="o.can_review !== false && auth.hasRole('manager') && o.status === 'approved'">
                  <span style="margin:0 4px;color:#ddd;">|</span>
                  <button class="btn-sm" style="background:transparent;color:#67c23a;padding:0;"
                          [routerLink]="['/orders', o.id]">复核</button>
                </ng-container>
              </td>
            </tr>
          </tbody>
        </table>

        <div class="pagination" *ngIf="pagination()">
          <button class="page-btn" [disabled]="pagination()!.page <= 1" (click)="goPage(1)">首页</button>
          <button class="page-btn" [disabled]="pagination()!.page <= 1" (click)="goPage(pagination()!.page - 1)">上一页</button>
          <button class="page-btn active">{{ pagination()!.page }} / {{ pagination()!.total_pages }}</button>
          <button class="page-btn" [disabled]="pagination()!.page >= pagination()!.total_pages"
                  (click)="goPage(pagination()!.page + 1)">下一页</button>
          <button class="page-btn" [disabled]="pagination()!.page >= pagination()!.total_pages"
                  (click)="goPage(pagination()!.total_pages)">尾页</button>
          <span class="text-muted text-sm" style="margin-left:8px;">共 {{ pagination()!.total }} 条</span>
        </div>
      </div>
    </div>

    <div *ngIf="showCreate" class="modal-mask" (click.self)="showCreate = false">
      <div class="modal">
        <div class="modal-header">
          <span>+ 新建来料检验单</span>
          <span style="cursor:pointer;color:#909399;" (click)="showCreate = false">✕</span>
        </div>
        <div class="modal-body">
          <div class="form-row">
            <label class="required">业务线</label>
            <select [(ngModel)]="createForm.business_line">
              <option *ngFor="let b of businessLines" [value]="b.key">{{ b.label }}</option>
            </select>
          </div>
          <div class="form-row">
            <label class="required">物料名称</label>
            <input [(ngModel)]="createForm.material_name" placeholder="如：电机轴承" />
          </div>
          <div class="form-row">
            <label>物料编码</label>
            <input [(ngModel)]="createForm.material_code" placeholder="如：BM-001" />
          </div>
          <div class="form-row">
            <label>供应商</label>
            <input [(ngModel)]="createForm.supplier" />
          </div>
          <div class="form-row">
            <label class="required">数量</label>
            <input type="number" [(ngModel)]="createForm.quantity" min="1" />
          </div>
          <div class="form-row">
            <label>单位</label>
            <input [(ngModel)]="createForm.unit" placeholder="件 / 套 / 米 / 台..." />
          </div>
          <div class="form-row">
            <label class="required">计划日期</label>
            <input type="date" [(ngModel)]="createForm.plan_date" />
          </div>
          <div class="form-row">
            <label class="required">截止日期</label>
            <input type="date" [(ngModel)]="createForm.deadline" />
          </div>
          <div class="form-row">
            <label>是否缺材料</label>
            <select [(ngModel)]="createForm.lack_material">
              <option [ngValue]="0">否</option>
              <option [ngValue]="1">是</option>
            </select>
          </div>
          <div class="form-row">
            <label>异常原因</label>
            <textarea [(ngModel)]="createForm.abnormal_reason"
                      placeholder="如有异常请描述，如缺少材料、规格不符等"></textarea>
          </div>
          <div class="form-row">
            <label>证据说明</label>
            <textarea [(ngModel)]="createForm.evidence"
                      placeholder="检测报告、照片、视频等留存说明"></textarea>
          </div>
          <div class="form-row">
            <label>备注</label>
            <textarea [(ngModel)]="createForm.remark"></textarea>
          </div>
        </div>
        <div class="modal-footer">
          <button class="btn-default" (click)="showCreate = false">取消</button>
          <button class="btn-primary" [disabled]="creating()" (click)="submitCreate()">
            {{ creating() ? '提交中...' : '创建并提交' }}
          </button>
        </div>
      </div>
    </div>
  `
})
export class ListComponent implements OnInit {
  private orderSvc = inject(OrderService);
  private toast = inject(ToastService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  auth = inject(AuthService);

  ROLE_LABEL = ROLE_LABEL;
  STATUS_TAG_CLASS = STATUS_TAG_CLASS;

  loading = signal(false);
  creating = signal(false);
  orders = signal<InspectionOrder[]>([]);
  pagination = signal<{ page: number; page_size: number; total: number; total_pages: number } | null>(null);
  stats = signal<any>(null);
  selectedIds = signal<Set<number>>(new Set());

  activeTab: string = 'all';
  query: any = { status: 'all', is_overdue: 'all', lack_material: 'all', keyword: '' };

  showCreate = false;
  createForm: any = {
    business_line: 'inspection',
    material_name: '',
    material_code: '',
    supplier: '',
    quantity: 100,
    unit: '件',
    plan_date: new Date().toISOString().slice(0, 10),
    deadline: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10),
    lack_material: 0,
    abnormal_reason: '',
    evidence: '',
    remark: ''
  };

  businessLines: { key: BusinessLine; label: string; count: number }[] = [
    { key: 'inspection', label: '来料检验', count: 0 },
    { key: 'defect', label: '不良判定', count: 0 },
    { key: 'registration', label: '来料检验单登记', count: 0 }
  ];

  statuses = Object.entries(STATUS_LABEL).map(([key, label]) => ({ key, label }));

  ngOnInit() {
    this.fetch();
    this.fetchStats();
    this.route.queryParams.subscribe(p => {
      if (p['refresh']) {
        setTimeout(() => this.fetch(), 100);
        setTimeout(() => this.fetchStats(), 150);
      }
    });
  }

  goToBatch() {
    const ids = Array.from(this.selectedIds());
    if (ids.length === 0) {
      this.toast.warning('请先勾选需要批量处理的单据');
      return;
    }
    this.router.navigate(['/batch'], {
      queryParams: { ids: ids.join(','), source: 'list' }
    });
  }

  fetchStats() {
    this.orderSvc.statsOverview().subscribe(res => {
      if (res.code === 0) {
        this.stats.set(res.data);
        this.businessLines[0].count = res.data.inspection_count ?? 0;
        this.businessLines[1].count = res.data.defect_count ?? 0;
        this.businessLines[2].count = res.data.registration_count ?? 0;
      }
    });
  }

  switchTab(tab: string) {
    this.activeTab = tab;
    this.fetch();
  }

  goPage(p: number) {
    if (!this.pagination()) return;
    this.fetch(p, this.pagination()!.page_size);
  }

  resetQuery() {
    this.query = { status: 'all', is_overdue: 'all', lack_material: 'all', keyword: '' };
    this.fetch();
  }

  fetch(page = 1, page_size = 10) {
    this.loading.set(true);
    const params: any = { page, page_size, keyword: this.query.keyword };
    if (this.activeTab !== 'all') params.business_line = this.activeTab;
    if (this.query.status !== 'all') params.status = this.query.status;
    if (this.query.is_overdue !== 'all') params.is_overdue = Number(this.query.is_overdue);
    if (this.query.lack_material !== 'all') params.lack_material = Number(this.query.lack_material);
    this.orderSvc.list(params).subscribe({
      next: res => {
        this.loading.set(false);
        if (res.code === 0) {
          this.orders.set(res.data);
          this.pagination.set(res.pagination || null);
        }
      },
      error: () => this.loading.set(false)
    });
  }

  isSelected(id: number) { return this.selectedIds().has(id); }
  toggleId(id: number) {
    const s = new Set(this.selectedIds());
    s.has(id) ? s.delete(id) : s.add(id);
    this.selectedIds.set(s);
  }
  allSelected() {
    return this.orders().length > 0 && this.orders().every(o => this.selectedIds().has(o.id));
  }
  toggleAll() {
    const s = new Set<number>();
    if (!this.allSelected()) this.orders().forEach(o => s.add(o.id));
    this.selectedIds.set(s);
  }

  submitCreate() {
    if (!this.createForm.material_name || !this.createForm.quantity ||
        !this.createForm.plan_date || !this.createForm.deadline) {
      this.toast.warning('请填写必填字段（* 标记）');
      return;
    }
    this.creating.set(true);
    this.orderSvc.create(this.createForm).subscribe({
      next: res => {
        this.creating.set(false);
        if (res.code === 0) {
          this.toast.success(`创建成功：${res.data.order_no}`);
          this.showCreate = false;
          this.fetch();
          this.fetchStats();
        }
      },
      error: () => this.creating.set(false)
    });
  }
}
