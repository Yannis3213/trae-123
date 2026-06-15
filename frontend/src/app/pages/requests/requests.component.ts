import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink, ActivatedRoute, Router } from '@angular/router';
import { ApiService } from '../../services/api.service';
import { AuthState } from '../../services/auth.state';
import { SupplyRequest, BatchResult, OfficeSupply } from '../../types';

@Component({
  selector: 'app-requests',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  template: `
    <div class="page-head">
      <h2>📚 用品申领单台账</h2>
      <div class="actions">
        <button class="btn btn-default" (click)="resetFilter()">🔄 重置筛选</button>
        <button *ngIf="canCreate" class="btn btn-primary" (click)="openCreate()">+ 新建申领单</button>
      </div>
    </div>

    <!-- 筛选 -->
    <div class="card" style="margin-bottom: 16px; padding: 16px 20px;">
      <div class="form-row">
        <div class="form-group">
          <label>关键字</label>
          <input type="text" [(ngModel)]="filter.keyword" (ngModelChange)="load()" placeholder="单号/标题/申请人">
        </div>
        <div class="form-group">
          <label>状态</label>
          <select [(ngModel)]="filter.status" (ngModelChange)="load()">
            <option value="">全部</option>
            <option value="待审核">待审核</option>
            <option value="审核通过">审核通过</option>
            <option value="已同步">已同步</option>
          </select>
        </div>
        <div class="form-group">
          <label>部门</label>
          <select [(ngModel)]="filter.department" (ngModelChange)="load()">
            <option value="">全部</option>
            <option *ngFor="let d of departments">{{ d }}</option>
          </select>
        </div>
        <div class="form-group">
          <label>到期分组</label>
          <select [(ngModel)]="filter.deadline_group" (ngModelChange)="load()">
            <option value="">全部</option>
            <option value="正常">正常</option>
            <option value="临期">临期</option>
            <option value="逾期">逾期</option>
          </select>
        </div>
        <div class="form-group">
          <label>用品线索（筛选含此用品的单据）</label>
          <select [(ngModel)]="filter.supply_id" (ngModelChange)="load()">
            <option value="">全部用品</option>
            <optgroup *ngFor="let g of supplyGroups" [label]="g.category">
              <option *ngFor="let s of g.items" [value]="s.id">{{ s.name }} (库存:{{s.stock}}{{s.unit}})</option>
            </optgroup>
          </select>
        </div>
      </div>
      <div class="form-row" style="margin-bottom: 0;">
        <div class="form-group checkbox-wrap">
          <input type="checkbox" id="f_urgent" [(ngModel)]="filter.urgentFlag" (ngModelChange)="load()">
          <label for="f_urgent">仅看紧急</label>
        </div>
        <div class="form-group checkbox-wrap">
          <input type="checkbox" id="f_ex" [(ngModel)]="filter.has_exception" (ngModelChange)="load()">
          <label for="f_ex">仅看异常</label>
        </div>
        <div class="form-group checkbox-wrap">
          <input type="checkbox" id="f_my" [(ngModel)]="filter.handler_only" (ngModelChange)="load()">
          <label for="f_my">仅看分配给我</label>
        </div>
        <div class="form-group">
          <label>用品名关键字</label>
          <input type="text" [(ngModel)]="filter.supply_keyword" (ngModelChange)="load()" placeholder="搜索用品名/分类">
        </div>
      </div>
    </div>

    <!-- 批量操作 -->
    <div *ngIf="canBatch" class="card" style="margin-bottom:16px; padding: 14px 20px;">
      <div style="display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:10px;">
        <div>
          <b style="font-size:14px;">批量操作</b>
          <span style="color:#8c8c8c; margin-left:10px;">已选 {{ selectedIds.length }} 条</span>
        </div>
        <div class="btn-group">
          <button *ngIf="auth.isRole(['行政经理'])" class="btn btn-primary btn-sm" (click)="batch('approve')" [disabled]="!selectedIds.length">✅ 批量审核通过</button>
          <button *ngIf="auth.isRole(['行政经理','后勤主管'])" class="btn btn-warning btn-sm" (click)="openReject()" [disabled]="!selectedIds.length">↩️ 批量退回补正</button>
          <button *ngIf="auth.isRole(['后勤主管'])" class="btn btn-success btn-sm" (click)="openDeduct()" [disabled]="!selectedIds.length">📦 批量库存扣减</button>
          <button *ngIf="auth.isRole(['行政经理','后勤主管'])" class="btn btn-default btn-sm" (click)="openFixException()" [disabled]="!selectedIds.length">🔧 批量补正清异常</button>
          <button *ngIf="auth.isRole(['行政经理'])" class="btn btn-default btn-sm" (click)="openResetDeadline()" [disabled]="!selectedIds.length">📅 批量调整截止日</button>
          <button class="btn btn-default btn-sm" (click)="selectedIds=[]; syncAll(false)">取消全选</button>
        </div>
      </div>
      <div *ngIf="batchResult" class="alert" [class.alert-success]="batchResult.success===batchResult.total" [class.alert-warning]="batchResult.failed>0" style="margin-top:12px;">
        <b>批量结果：成功 {{batchResult.success}} / 失败 {{batchResult.failed}}</b>
        <button class="btn btn-default btn-sm" style="float:right;" (click)="expandBatch=!expandBatch">
          {{ expandBatch ? '收起详情' : '展开详情' }}
        </button>
        <div *ngIf="expandBatch" style="margin-top:8px; max-height: 320px; overflow-y:auto; font-size:12px;">
          <div *ngFor="let d of batchResult.details" style="padding:6px 0; display:flex; gap:8px; align-items:flex-start; flex-wrap:wrap; border-bottom:1px dashed #f0f0f0;">
            <span style="color: {{d.success?'#237804':'#8c0014'}}; font-size:14px; padding-top:1px;">{{ d.success?'✅':'❌' }}</span>
            <div style="flex:1; min-width:0;">
              <div style="display:flex; gap:6px; align-items:center; flex-wrap:wrap;">
                <span style="font-family:monospace; font-weight:500;">{{ d.request_no }}</span>
                <span *ngIf="d.version !== undefined" style="color:#8c8c8c; font-size:11px;">v{{d.version}}</span>
                <span *ngIf="d.type && !d.success" class="tag tag-exception">{{ d.type }}</span>
                <span *ngIf="d.exception?.type" class="tag tag-exception" style="margin-left:2px;">{{ d.exception.type }}</span>
              </div>
              <div style="color:#595959; margin-top:2px;">{{ d.message }}</div>
              <div *ngIf="d.type==='VERSION_CONFLICT'" style="color:#ff4d4f; font-size:11px; margin-top:2px;">
                📌 提交版本: v{{ d.submitted_version ?? '未传' }} · 当前版本: v{{ d.current_version ?? '未知' }} — 请刷新后重试
              </div>
            </div>
            <button *ngIf="!d.success" class="btn btn-sm btn-warning" [routerLink]="['/requests', d.request_id]">去补正</button>
            <button *ngIf="d.success" class="btn btn-sm btn-default" [routerLink]="['/requests', d.request_id]">详情</button>
          </div>
        </div>
      </div>
    </div>

    <div class="card" style="padding:0;">
      <div class="table-wrap" style="border: none; border-radius: 10px;">
        <table>
          <thead>
            <tr>
              <th style="width:38px;" *ngIf="canBatch">
                <input type="checkbox" [checked]="isAllSelected()" (change)="syncAll($any($event.target).checked)">
              </th>
              <th>单号</th>
              <th>标题</th>
              <th>部门/申请人</th>
              <th>办公用品明细</th>
              <th>状态</th>
              <th>当前处理人</th>
              <th>申领日期</th>
              <th>截止日 / 分组</th>
              <th>核验状态</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            <tr *ngFor="let r of list">
              <td *ngIf="canBatch">
                <input type="checkbox" [checked]="selectedIds.includes(r.id)" (change)="toggle(r.id, $any($event.target).checked)">
              </td>
              <td style="font-family: monospace; font-size: 12px;">
                <a [routerLink]="['/requests', r.id]">{{ r.request_no }}</a>
                <div *ngIf="r.urgent" style="margin-top:2px;"><span class="tag tag-urgent">紧急</span></div>
              </td>
              <td style="max-width:220px;">
                <div style="display:flex; align-items:center; gap:6px;">
                  <span *ngIf="r.has_exception" class="tag tag-exception" title="存在异常">异常</span>
                  <span style="white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">{{ r.title }}</span>
                </div>
                <div *ngIf="r.exception_reason" style="font-size:11px; color:#ff4d4f; margin-top:3px;">{{ r.exception_reason }}</div>
              </td>
              <td>
                <div>{{ r.department }}</div>
                <div style="font-size:12px; color:#8c8c8c;">{{ r.applicant_name }}</div>
              </td>
              <td style="font-size:12px; max-width:240px;">
                <div style="font-weight:500; color:#262626;">
                  {{ r.item_summary || '（无用品明细）' }}
                </div>
                <div style="color:#8c8c8c; margin-top:2px;">
                  共 {{ r.item_count || 0 }} 项
                  <span *ngIf="r.item_more">（还有 {{ r.item_more }} 项…）</span>
                  <span style="margin-left:8px;">📎 {{ r.attachments_count || 0 }} 附件</span>
                </div>
              </td>
              <td>
                <span [class]="'tag tag-'+statusClass(r.status)">{{ r.status }}</span>
                <div style="font-size:11px; color:#8c8c8c; margin-top:3px;">v{{ r.version }}</div>
              </td>
              <td>
                <span *ngIf="r.current_handler_role">{{ r.current_handler_role }}</span>
                <div style="font-size:12px; color:#8c8c8c;">
                  {{ r.current_handler ? (r.current_handler===auth.get()?.id?'(即我)':'已指派') : '—' }}
                </div>
              </td>
              <td style="font-size:12px; color:#595959;">{{ r.apply_date }}</td>
              <td>
                <span [class]="'tag tag-'+r.deadline_group">{{ r.deadline_group }}</span>
                <div style="font-size:11px; color:#8c8c8c; margin-top:3px;">{{ r.deadline }}</div>
              </td>
              <td style="font-size:12px;">
                <div style="display:flex; align-items:center; gap:4px;">
                  <span class="badge-dot" [class.green]="r.review_status==='已核验'" [class.red]="r.review_status==='异常'" [class.orange]="r.review_status==='待核验'"></span>
                  审批核验：<b>{{ r.review_status || '待核验' }}</b>
                </div>
                <div style="display:flex; align-items:center; gap:4px; margin-top:4px;">
                  <span class="badge-dot" [class.green]="r.stock_status==='已核验'" [class.red]="r.stock_status==='异常'" [class.orange]="r.stock_status==='待核验'"></span>
                  扣减核验：<b>{{ r.stock_status || '未开始' }}</b>
                </div>
                <div style="margin-top:4px; color:#8c8c8c;">
                  记录 {{ r.records_count || 0 }} · 备注 {{ r.notes_count || 0 }}
                </div>
              </td>
              <td>
                <button class="btn btn-sm btn-primary" [routerLink]="['/requests', r.id]">办理详情</button>
              </td>
            </tr>
            <tr *ngIf="!list.length">
              <td [attr.colspan]="canBatch?11:10" style="padding:40px; text-align:center; color:#8c8c8c;">
                <div style="font-size:40px;">📭</div>
                <div style="margin-top:10px;">暂无符合条件的申领单</div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- 新建申领单 -->
    <div *ngIf="showCreate" class="modal-bg" (click)="showCreate=false">
      <div class="modal" style="max-width: 760px;" (click)="$event.stopPropagation()">
        <div class="modal-head">
          <h3>📝 新建办公用品申领单</h3>
          <button class="btn btn-default btn-sm" (click)="showCreate=false">✕</button>
        </div>
        <div class="modal-body">
          <div class="form-row">
            <div class="form-group">
              <label>标题 *</label>
              <input type="text" [(ngModel)]="createForm.title" placeholder="如：XX部X月办公用品申领">
            </div>
            <div class="form-group">
              <label>部门 *</label>
              <input type="text" [(ngModel)]="createForm.department" placeholder="所属部门">
            </div>
          </div>
          <div class="form-row">
            <div class="form-group">
              <label>截止日期 *</label>
              <input type="date" [(ngModel)]="createForm.deadline">
            </div>
            <div class="form-group checkbox-wrap">
              <input type="checkbox" id="cr_urgent" [(ngModel)]="createForm.urgent">
              <label for="cr_urgent">紧急申请</label>
            </div>
          </div>
          <div class="form-row">
            <div class="form-group full">
              <label>用途说明</label>
              <textarea [(ngModel)]="createForm.purpose" rows="2"></textarea>
            </div>
          </div>
          <div class="form-row">
            <div class="form-group full">
              <label>申领材料（文件名，用英文逗号分隔；实际附件上传功能请在详情页补充）</label>
              <input type="text" [(ngModel)]="createForm.materials" placeholder="如：预算审批单.pdf,需求汇总表.xlsx">
            </div>
          </div>

          <div class="section-title">申领明细</div>
          <table class="mini-table" style="width:100%;">
            <thead>
              <tr><th style="width:200px;">用品 *</th><th>分类/规格</th><th>单价</th><th style="width:110px;">数量 *</th><th>小计</th><th></th></tr>
            </thead>
            <tbody>
              <tr *ngFor="let it of createForm.items; let i=index;">
                <td>
                  <select [(ngModel)]="it.supply_id" (ngModelChange)="pickSupply(i, it.supply_id)" style="width:100%; padding:5px; border-radius:5px; border:1px solid #d9d9d9;">
                    <option value="">选择用品</option>
                    <option *ngFor="let s of allSupplies" [value]="s.id">{{ s.name }}</option>
                  </select>
                </td>
                <td style="font-size:12px; color:#8c8c8c;">{{ it.category || '' }}<br>{{ it.spec || '' }}</td>
                <td><input type="number" [(ngModel)]="it.unit_price" style="width:80px; padding:4px; border-radius:5px; border:1px solid #d9d9d9;"></td>
                <td><input type="number" min="1" [(ngModel)]="it.quantity" (ngModelChange)="calcSubtotal()"
                     style="width:100%; padding:5px; border-radius:5px; border:1px solid #d9d9d9;"></td>
                <td>¥ {{ ((it.unit_price||0)*(it.quantity||0)).toFixed(2) }}</td>
                <td><button class="btn btn-danger btn-sm" (click)="createForm.items.splice(i,1)">删除</button></td>
              </tr>
              <tr>
                <td colspan="6" style="text-align:center;">
                  <button class="btn btn-default btn-sm" (click)="addItem()">+ 添加一行</button>
                </td>
              </tr>
            </tbody>
          </table>
          <div style="text-align:right; margin-top:8px;">合计：<b style="font-size:16px; color:#1677ff;">¥ {{ createTotal }}</b></div>
        </div>
        <div class="modal-foot">
          <button class="btn btn-default" (click)="showCreate=false">取消</button>
          <button class="btn btn-primary" (click)="doCreate()" [disabled]="creating">
            {{ creating ? '提交中...' : '提交申领' }}
          </button>
        </div>
      </div>
    </div>

    <!-- 批量对话框 -->
    <div *ngIf="showBatchModal" class="modal-bg" (click)="showBatchModal=false; batchForm={};">
      <div class="modal" (click)="$event.stopPropagation()">
        <div class="modal-head">
          <h3>{{ batchModalTitle }}</h3>
          <button class="btn btn-default btn-sm" (click)="showBatchModal=false; batchForm={};">✕</button>
        </div>
        <div class="modal-body">
          <p style="font-size:13px; color:#595959;">将对 <b>{{ selectedIds.length }}</b> 条申领单执行此操作</p>
          <div class="form-group" *ngIf="batchNeeds.remark">
            <label>{{ batchNeeds.remarkLabel || '说明' }} *</label>
            <textarea rows="3" [(ngModel)]="batchForm.remark" placeholder="必填"></textarea>
          </div>
          <div class="form-group" *ngIf="batchNeeds.evidence">
            <label>扣减凭证（出库单编号 / 附件名）*</label>
            <input type="text" [(ngModel)]="batchForm.evidence" placeholder="必填，如：出库单-2026-XXX">
          </div>
          <div class="form-group" *ngIf="batchNeeds.deadline">
            <label>新截止日期 *</label>
            <input type="date" [(ngModel)]="batchForm.deadline_reset">
          </div>
        </div>
        <div class="modal-foot">
          <button class="btn btn-default" (click)="showBatchModal=false; batchForm={};">取消</button>
          <button class="btn btn-primary" (click)="doBatchAction(batchAction!)">确认执行</button>
        </div>
      </div>
    </div>
  `
})
export class RequestsComponent implements OnInit {
  list: SupplyRequest[] = [];
  allSupplies: OfficeSupply[] = [];
  departments: string[] = [];
  supplyGroups: any[] = [];

  filter: any = {
    keyword: '', status: '', department: '', deadline_group: '',
    supply_keyword: '', supply_id: '',
    urgentFlag: false, has_exception: false, handler_only: false
  };

  selectedIds: string[] = [];
  selectedVersions: Record<string, number> = {};
  batchResult: BatchResult | null = null;
  expandBatch = false;

  showCreate = false;
  creating = false;
  createForm: any = {
    title: '', department: '', deadline: '', urgent: false,
    purpose: '', materials: '', items: []
  };

  showBatchModal = false;
  batchAction: string | null = null;
  batchModalTitle = '';
  batchForm: any = {};
  batchNeeds: any = {};

  constructor(
    private api: ApiService, public auth: AuthState,
    private route: ActivatedRoute, private router: Router
  ) {}

  get canCreate() { return this.auth.isRole(['行政专员', '后勤主管', '申请人']); }
  get canBatch() { return this.auth.isRole(['行政经理', '后勤主管']); }
  get createTotal() {
    return this.createForm.items.reduce((s: number, it: any) => s + (it.unit_price || 0) * (it.quantity || 0), 0).toFixed(2);
  }

  statusClass(s: string) { return s === '待审核' ? 'pending' : s === '审核通过' ? 'approved' : 'synced'; }

  ngOnInit() {
    this.route.queryParams.subscribe(p => {
      if (p['status']) this.filter.status = p['status'];
      if (p['deadline_group']) this.filter.deadline_group = p['deadline_group'];
      this.loadSupplies();
      this.load();
    });
  }

  loadSupplies() {
    this.api.listSupplies().subscribe((res: any) => {
      if (res.success) {
        this.allSupplies = res.data;
        const m = new Map<string, OfficeSupply[]>();
        res.data.forEach((s: OfficeSupply) => {
          if (!m.has(s.category)) m.set(s.category, []);
          m.get(s.category)!.push(s);
        });
        this.supplyGroups = Array.from(m.entries()).map(([category, items]) => ({ category, items }));
      }
    });
  }

  load() {
    const q: any = {};
    if (this.filter.keyword) q.keyword = this.filter.keyword;
    if (this.filter.status) q.status = this.filter.status;
    if (this.filter.department) q.department = this.filter.department;
    if (this.filter.deadline_group) q.deadline_group = this.filter.deadline_group;
    if (this.filter.supply_keyword) q.supply_keyword = this.filter.supply_keyword;
    if (this.filter.supply_id) q.supply_id = this.filter.supply_id;
    if (this.filter.urgentFlag) q.urgent = '1';
    if (this.filter.has_exception) q.has_exception = '1';
    if (this.filter.handler_only) q.handler_only = '1';

    this.api.listRequests(q).subscribe((res: any) => {
      if (res.success) {
        this.list = res.data;
        this.departments = Array.from(new Set(res.data.map((r: SupplyRequest) => r.department)));
        const idSet = new Set(this.list.map((r: SupplyRequest) => r.id));
        this.selectedIds = this.selectedIds.filter(id => idSet.has(id));
        const newVersions: Record<string, number> = {};
        const versionMap = new Map(this.list.map((r: SupplyRequest) => [r.id, r.version] as const));
        this.selectedIds.forEach(id => { const nv = versionMap.get(id); if (nv !== undefined) newVersions[id] = nv; });
        this.selectedVersions = newVersions;
      }
    });
  }

  resetFilter() {
    this.filter = { keyword: '', status: '', department: '', deadline_group: '', supply_keyword: '', supply_id: '', urgentFlag: false, has_exception: false, handler_only: false };
    this.router.navigate([], { queryParams: {} });
    this.load();
  }

  getUnit(name: string) {
    const s = this.allSupplies.find(x => x.name === name);
    return s ? s.unit : '个';
  }

  isAllSelected() { return this.list.length > 0 && this.selectedIds.length === this.list.length; }
  syncAll(v: boolean) {
    if (v) {
      this.selectedIds = this.list.map(r => r.id);
      const vm: Record<string, number> = {};
      this.list.forEach(r => { vm[r.id] = r.version; });
      this.selectedVersions = vm;
    } else {
      this.selectedIds = [];
      this.selectedVersions = {};
    }
  }
  toggle(id: string, v: boolean) {
    if (v) {
      if (!this.selectedIds.includes(id)) this.selectedIds.push(id);
      const req = this.list.find(r => r.id === id);
      if (req) this.selectedVersions[id] = req.version;
    } else {
      this.selectedIds = this.selectedIds.filter(x => x !== id);
      delete this.selectedVersions[id];
    }
  }

  batch(action: string) {
    this.batchAction = action;
    const titleMap: any = {
      'approve': '✅ 批量审核通过',
      'reject': '↩️ 批量退回补正',
      'deduct-stock': '📦 批量库存扣减',
      'fix-exception': '🔧 批量补正清除异常',
      'reset-deadline': '📅 批量调整截止日期'
    };
    this.batchModalTitle = titleMap[action] || action;
    this.batchNeeds = {
      remark: action === 'reject' || action === 'fix-exception' || action === 'reset-deadline',
      evidence: action === 'deduct-stock',
      deadline: action === 'reset-deadline',
      remarkLabel: action === 'reject' ? '退回原因' : (action === 'fix-exception' ? '补正说明' : '调整原因')
    };
    if (action === 'approve') {
      this.doBatchAction(action);
    } else {
      this.batchForm = {};
      this.showBatchModal = true;
    }
  }

  openReject() { this.batch('reject'); }
  openDeduct() { this.batch('deduct-stock'); }
  openFixException() { this.batch('fix-exception'); }
  openResetDeadline() { this.batch('reset-deadline'); }

  doBatchAction(action: string) {
    const needs = this.batchNeeds || {};
    if (needs.remark && !this.batchForm.remark) { alert('请填写说明'); return; }
    if (needs.evidence && !this.batchForm.evidence) { alert('请填写扣减凭证'); return; }
    if (needs.deadline && !this.batchForm.deadline_reset) { alert('请选择新截止日期'); return; }

    this.showBatchModal = false;
    this.api.batchProcess({
      action, ids: this.selectedIds,
      versions: { ...this.selectedVersions },
      remark: this.batchForm.remark || '',
      evidence: this.batchForm.evidence || '',
      deadline_reset: this.batchForm.deadline_reset || ''
    }).subscribe((res: any) => {
      if (res.success) {
        this.batchResult = res.data;
        this.expandBatch = true;
        this.selectedIds = [];
        this.selectedVersions = {};
        this.load();
      } else {
        alert(res.message);
      }
    });
  }

  openCreate() {
    this.createForm = {
      title: '', department: this.auth.get()?.department || '',
      deadline: '', urgent: false, purpose: '', materials: '', items: []
    };
    this.addItem();
    this.showCreate = true;
  }

  addItem() {
    this.createForm.items.push({ supply_id: '', supply_name: '', category: '', spec: '', quantity: 1, unit_price: 0 });
  }

  pickSupply(i: number, id: string) {
    const s = this.allSupplies.find(x => x.id === id);
    if (s) {
      this.createForm.items[i].supply_name = s.name;
      this.createForm.items[i].category = s.category;
      this.createForm.items[i].spec = s.spec;
    }
  }

  calcSubtotal() {}

  doCreate() {
    const f = this.createForm;
    if (!f.title || !f.department || !f.deadline || !f.items.length) { alert('请完整填写表单'); return; }
    const validItems = f.items.filter((x: any) => x.supply_id && x.quantity > 0);
    if (!validItems.length) { alert('请至少添加一项用品并填写数量'); return; }
    this.creating = true;
    this.api.createRequest({
      title: f.title, department: f.department, deadline: f.deadline,
      urgent: f.urgent ? 1 : 0, purpose: f.purpose, materials: f.materials,
      items: validItems.map((x: any) => ({
        supply_id: x.supply_id, supply_name: x.supply_name, category: x.category,
        quantity: x.quantity, unit_price: x.unit_price || 0
      }))
    }).subscribe((res: any) => {
      this.creating = false;
      if (res.success) {
        this.showCreate = false;
        alert('✅ 提交成功：' + res.data.request_no);
        this.load();
      } else {
        alert(res.message);
      }
    });
  }
}
