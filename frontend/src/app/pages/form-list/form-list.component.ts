import { Component, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { ApiService } from '../../api.service';
import {
  ResignForm,
  FormStats,
  STATUS_MAP,
  STATUS_CLASS_MAP,
  ROLE_MAP,
  BUSINESS_LINE_MAP,
  BatchImportItem,
  BatchRecord,
} from '../../models';

@Component({
  selector: 'app-form-list',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div *ngIf="lastBatch" class="alert alert-info">
      <span>批次 <b>{{ lastBatch.batch_no }}</b> 已导入完成：成功 {{ lastBatch.success_count }} 条，失败 {{ lastBatch.fail_count }} 条</span>
      <button class="sm" (click)="goToBatch(lastBatch.batch_no)">查看批次结果</button>
    </div>

    <div class="business-tabs">
      <div *ngFor="let bl of businessLines"
           class="business-tab"
           [class.active]="currentBusinessLine === bl.key"
           (click)="setBusinessLine(bl.key)">
        {{ bl.icon }} {{ bl.label }}
      </div>
    </div>

    <div class="stats-grid">
      <div class="stat-card">
        <div class="stat-label">全部</div>
        <div class="stat-value">{{ stats.total || 0 }}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">待审核</div>
        <div class="stat-value" style="color: #92400e;">{{ stats.pending_review || 0 }}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">审核通过</div>
        <div class="stat-value" style="color: #1e40af;">{{ stats.review_passed || 0 }}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">已同步</div>
        <div class="stat-value" style="color: #065f46;">{{ stats.synced || 0 }}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">有异常</div>
        <div class="stat-value" style="color: #991b1b;">{{ stats.has_exception || 0 }}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">超时/逾期</div>
        <div class="stat-value" style="color: #b45309;">{{ stats.has_overdue || 0 }}</div>
      </div>
    </div>

    <div class="card">
      <div class="card-header">
        <div class="card-title">离职办理单列表</div>
        <div style="display: flex; gap: 8px;">
          <button *ngIf="canCreate" class="primary" (click)="showCreateModal = true">+ 新建离职办理单</button>
          <button *ngIf="canBatch" class="primary" (click)="showBatchModal = true">📥 批量导入</button>
        </div>
      </div>
      <div class="card-body">
        <div class="filter-bar">
          <select [(ngModel)]="filter.status" (change)="loadList()">
            <option value="">全部状态</option>
            <option value="pending_review">待审核</option>
            <option value="review_passed">审核通过</option>
            <option value="synced">已同步</option>
          </select>
          <input type="text" placeholder="搜索单据号/姓名/工号" [(ngModel)]="filter.keyword" (input)="debounceLoad()" />
        </div>
        <table>
          <thead>
            <tr>
              <th>单据号</th>
              <th>员工姓名</th>
              <th>工号</th>
              <th>部门</th>
              <th>业务线</th>
              <th>离职日期</th>
              <th>状态</th>
              <th>当前处理人</th>
              <th>异常</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            <tr *ngIf="loading">
              <td colspan="10" class="empty">加载中...</td>
            </tr>
            <tr *ngIf="!loading && list.length === 0">
              <td colspan="10" class="empty">暂无数据</td>
            </tr>
            <tr *ngFor="let f of list">
              <td>
                <a (click)="goDetail(f.id)" style="cursor: pointer;">{{ f.form_no }}</a>
              </td>
              <td>{{ f.employee_name }}</td>
              <td>{{ f.employee_id }}</td>
              <td>{{ f.department || '-' }}</td>
              <td>{{ BUSINESS_LINE_MAP[f.business_line] || f.business_line }}</td>
              <td>{{ f.resign_date || '-' }}</td>
              <td>
                <span class="status-badge" [ngClass]="STATUS_CLASS_MAP[f.status]">
                  {{ STATUS_MAP[f.status] }}
                </span>
              </td>
              <td>{{ f.current_handler || '-' }}</td>
              <td>
                <span *ngIf="f.has_exception" class="badge badge-danger">异常</span>
                <span *ngIf="f.has_overdue" class="badge badge-warning">逾期</span>
                <span *ngIf="f.diff_fields" class="badge badge-info">差异</span>
                <span *ngIf="!f.has_exception && !f.has_overdue && !f.diff_fields">-</span>
              </td>
              <td>
                <div style="display: flex; gap: 6px;">
                  <button class="sm" (click)="goDetail(f.id)">详情</button>
                  <button *ngIf="canSupplement(f)" class="sm warning" (click)="openSupplement(f)">补正</button>
                  <button *ngIf="canProcess(f)" class="sm success" (click)="goDetail(f.id)">处理</button>
                  <button *ngIf="canReview(f)" class="sm primary" (click)="goDetail(f.id)">复核</button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
        <div class="pagination">
          <span>共 {{ total }} 条</span>
          <button (click)="changePage(page - 1)" [disabled]="page <= 1">上一页</button>
          <span>第 {{ page }} 页</span>
          <button (click)="changePage(page + 1)" [disabled]="page * pageSize >= total">下一页</button>
        </div>
      </div>
    </div>

    <div *ngIf="showCreateModal" class="modal-mask" (click.self)="showCreateModal = false">
      <div class="modal">
        <div class="modal-header">
          <span>新建离职办理单</span>
          <span class="modal-close" (click)="showCreateModal = false">&times;</span>
        </div>
        <div class="modal-body">
          <div class="form-row">
            <label>员工姓名 <span class="required">*</span></label>
            <input type="text" [(ngModel)]="createForm.employee_name" />
          </div>
          <div class="form-row">
            <label>员工工号 <span class="required">*</span></label>
            <input type="text" [(ngModel)]="createForm.employee_id" />
          </div>
          <div class="form-row">
            <label>部门</label>
            <input type="text" [(ngModel)]="createForm.department" />
          </div>
          <div class="form-row">
            <label>岗位</label>
            <input type="text" [(ngModel)]="createForm.position" />
          </div>
          <div class="form-row">
            <label>离职日期</label>
            <input type="date" [(ngModel)]="createForm.resign_date" />
          </div>
          <div class="form-row">
            <label>最后工作日</label>
            <input type="date" [(ngModel)]="createForm.last_working_date" />
          </div>
          <div class="form-row">
            <label>业务线</label>
            <select [(ngModel)]="createForm.business_line">
              <option value="registration">离职办理单登记</option>
              <option value="handoff">离职交接</option>
              <option value="asset">资产归还</option>
            </select>
          </div>
          <div class="form-row">
            <label>离职原因</label>
            <textarea [(ngModel)]="createForm.reason"></textarea>
          </div>
        </div>
        <div class="modal-footer">
          <button (click)="showCreateModal = false">取消</button>
          <button class="primary" (click)="submitCreate()">提交</button>
        </div>
      </div>
    </div>

    <div *ngIf="showSupplementModal" class="modal-mask" (click.self)="showSupplementModal = false">
      <div class="modal">
        <div class="modal-header">
          <span>补正离职办理单 - {{ supplementForm?.form_no }}</span>
          <span class="modal-close" (click)="showSupplementModal = false">&times;</span>
        </div>
        <div class="modal-body">
          <div class="form-row">
            <label>补正说明 <span class="required">*</span></label>
            <textarea [(ngModel)]="supplementRemark" placeholder="请填写补正说明"></textarea>
          </div>
          <div class="form-row">
            <label>补充附件</label>
            <div *ngFor="let att of supplementAttachments; let i = index" style="margin-bottom: 6px; display: flex; gap: 6px;">
              <input type="text" [(ngModel)]="att.file_name" placeholder="文件名" style="flex: 1;" />
              <button class="sm danger" (click)="supplementAttachments.splice(i, 1)">删除</button>
            </div>
            <button class="sm" (click)="addSupplementAttachment()">+ 添加附件</button>
          </div>
        </div>
        <div class="modal-footer">
          <button (click)="showSupplementModal = false">取消</button>
          <button class="primary" (click)="submitSupplement()">提交补正</button>
        </div>
      </div>
    </div>

    <div *ngIf="showBatchModal" class="modal-mask" (click.self)="showBatchModal = false">
      <div class="modal modal-lg">
        <div class="modal-header">
          <span>批量导入离职办理单</span>
          <span class="modal-close" (click)="showBatchModal = false">&times;</span>
        </div>
        <div class="modal-body">
          <div class="alert alert-info">
            <span>💡 提示：区分「新增」「覆盖」「冲突」三种模式。_mode=overwrite 强制覆盖，_mode=conflict 检测冲突；版本字段 _version<2 会判定为旧版本失败。</span>
          </div>
          <div style="margin-bottom: 10px; display: flex; gap: 8px;">
            <button class="sm" (click)="loadSampleBatch()">📋 加载示例数据</button>
            <button class="sm danger" (click)="batchItems = []">清空</button>
          </div>
          <div style="max-height: 360px; overflow-y: auto; border: 1px solid #e5e7eb; border-radius: 4px;">
            <table>
              <thead>
                <tr>
                  <th>行号</th>
                  <th>单据号</th>
                  <th>姓名</th>
                  <th>工号</th>
                  <th>部门</th>
                  <th>_version</th>
                  <th>_mode</th>
                </tr>
              </thead>
              <tbody>
                <tr *ngFor="let it of batchItems; let i = index">
                  <td>{{ i + 1 }}</td>
                  <td><input type="text" [(ngModel)]="it.form_no" style="width: 130px;" /></td>
                  <td><input type="text" [(ngModel)]="it.employee_name" style="width: 90px;" /></td>
                  <td><input type="text" [(ngModel)]="it.employee_id" style="width: 90px;" /></td>
                  <td><input type="text" [(ngModel)]="it.department" style="width: 100px;" /></td>
                  <td><input type="number" [(ngModel)]="it._version" style="width: 70px;" /></td>
                  <td>
                    <select [(ngModel)]="it._mode" style="width: 90px;">
                      <option value="">auto</option>
                      <option value="overwrite">overwrite</option>
                      <option value="conflict">conflict</option>
                    </select>
                  </td>
                </tr>
                <tr *ngIf="batchItems.length === 0">
                  <td colspan="7" class="empty">点击「加载示例数据」开始</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
        <div class="modal-footer">
          <button (click)="showBatchModal = false">取消</button>
          <button class="primary" (click)="doBatchImport()" [disabled]="batchImporting || batchItems.length === 0">
            {{ batchImporting ? '导入中...' : '开始导入' }}
          </button>
        </div>
      </div>
    </div>
  `,
})
export class FormListComponent implements OnInit, OnDestroy {
  list: ResignForm[] = [];
  total = 0;
  page = 1;
  pageSize = 20;
  loading = false;
  stats: FormStats = {
    pending_review: 0,
    review_passed: 0,
    synced: 0,
    total: 0,
    has_exception: 0,
    has_overdue: 0,
  };
  filter: any = { status: '', keyword: '', business_line: '' };
  user: any = null;
  STATUS_MAP = STATUS_MAP;
  STATUS_CLASS_MAP = STATUS_CLASS_MAP;
  BUSINESS_LINE_MAP = BUSINESS_LINE_MAP;

  businessLines = [
    { key: 'all', label: '全部业务线', icon: '📋' },
    { key: 'registration', label: '离职办理单登记', icon: '📝' },
    { key: 'handoff', label: '离职交接', icon: '🔄' },
    { key: 'asset', label: '资产归还', icon: '💼' },
  ];
  currentBusinessLine = 'all';

  showCreateModal = false;
  createForm: any = {
    employee_name: '',
    employee_id: '',
    department: '',
    position: '',
    resign_date: '',
    last_working_date: '',
    business_line: 'registration',
    reason: '',
  };

  showSupplementModal = false;
  supplementForm: ResignForm | null = null;
  supplementRemark = '';
  supplementAttachments: any[] = [];

  showBatchModal = false;
  batchItems: BatchImportItem[] = [];
  batchImporting = false;
  lastBatch: BatchRecord | null = null;

  private _debounceTimer: any;
  private _blListener: any;

  constructor(private api: ApiService, private router: Router) {}

  ngOnInit() {
    this.api.currentUser$.subscribe((u) => {
      this.user = u;
    });
    const saved = localStorage.getItem('resign_business_line');
    if (saved) this.currentBusinessLine = saved;
    this.filter.business_line = this.currentBusinessLine === 'all' ? '' : this.currentBusinessLine;

    this._blListener = (e: any) => {
      this.currentBusinessLine = e.detail;
      this.filter.business_line = this.currentBusinessLine === 'all' ? '' : this.currentBusinessLine;
      this.page = 1;
      this.loadAll();
    };
    window.addEventListener('businessLineChange', this._blListener);

    this.loadAll();
  }

  ngOnDestroy() {
    window.removeEventListener('businessLineChange', this._blListener);
  }

  setBusinessLine(key: string) {
    this.currentBusinessLine = key;
    localStorage.setItem('resign_business_line', key);
    this.filter.business_line = key === 'all' ? '' : key;
    this.page = 1;
    this.loadAll();
  }

  get canCreate(): boolean {
    return this.user?.role === 'hr_specialist' || this.user?.role === 'demo_admin';
  }
  get canBatch(): boolean {
    return this.user?.role === 'hr_specialist' || this.user?.role === 'demo_admin';
  }

  canSupplement(f: ResignForm): boolean {
    if (!(this.user?.role === 'hr_specialist' || this.user?.role === 'demo_admin')) return false;
    return f.has_exception ? true : false;
  }

  canProcess(f: ResignForm): boolean {
    if (this.user?.role !== 'salary_supervisor') return false;
    return f.status === 'pending_review' && f.current_handler_id === this.user?.id;
  }

  canReview(f: ResignForm): boolean {
    if (this.user?.role !== 'hrbp_lead') return false;
    return (f.status === 'pending_review' || f.status === 'review_passed') && f.current_handler_id === this.user?.id;
  }

  debounceLoad() {
    if (this._debounceTimer) clearTimeout(this._debounceTimer);
    this._debounceTimer = setTimeout(() => this.loadList(), 300);
  }

  loadAll() {
    this.loadStats();
    this.loadList();
  }

  loadStats() {
    this.api.getStats().subscribe((s) => (this.stats = s));
  }

  loadList() {
    this.loading = true;
    const params: any = {
      page: this.page,
      page_size: this.pageSize,
    };
    if (this.filter.status) params.status = this.filter.status;
    if (this.filter.keyword) params.keyword = this.filter.keyword;
    if (this.filter.business_line) params.business_line = this.filter.business_line;
    this.api.listForms(params).subscribe({
      next: (r) => {
        this.list = r.data;
        this.total = r.total;
        this.loading = false;
      },
      error: () => (this.loading = false),
    });
  }

  changePage(p: number) {
    if (p < 1) return;
    this.page = p;
    this.loadList();
  }

  goDetail(id: number) {
    this.router.navigate(['/forms', id]);
  }

  goToBatch(batchNo: string) {
    this.router.navigate(['/batch', batchNo]);
  }

  submitCreate() {
    if (!this.createForm.employee_name || !this.createForm.employee_id) {
      alert('请填写员工姓名和工号');
      return;
    }
    this.api.createForm(this.createForm).subscribe({
      next: () => {
        this.showCreateModal = false;
        this.createForm = {
          employee_name: '',
          employee_id: '',
          department: '',
          position: '',
          resign_date: '',
          last_working_date: '',
          business_line: 'registration',
          reason: '',
        };
        this.loadAll();
      },
      error: (e) => alert(e.error?.error || '创建失败'),
    });
  }

  openSupplement(f: ResignForm) {
    this.supplementForm = f;
    this.supplementRemark = '';
    this.supplementAttachments = [];
    this.showSupplementModal = true;
  }

  addSupplementAttachment() {
    this.supplementAttachments.push({ file_name: '', file_type: 'application/pdf', file_size: 0, source: 'supplement' });
  }

  submitSupplement() {
    if (!this.supplementRemark || !this.supplementForm) return;
    const atts = this.supplementAttachments.filter((a) => a.file_name);
    this.api.submitSupplement(this.supplementForm.id, this.supplementRemark, atts).subscribe({
      next: () => {
        this.showSupplementModal = false;
        this.loadAll();
      },
      error: (e) => alert(e.error?.error || '补正提交失败'),
    });
  }

  loadSampleBatch() {
    this.batchItems = [
      { form_no: '', employee_name: '测试员工1', employee_id: 'EMPTEST01', department: '技术部', position: '工程师', _version: 2, _mode: '', business_line: 'registration' },
      { form_no: '', employee_name: '测试员工2', employee_id: 'EMPTEST02', department: '市场部', position: '专员', _version: 2, _mode: '', business_line: 'handoff' },
      { form_no: 'LZ-2026-003', employee_name: '王建国(覆盖测试)', employee_id: 'EMP003', department: '财务部', position: '财务总监', _version: 2, _mode: 'overwrite', business_line: 'registration' },
      { form_no: 'LZ-2026-001', employee_name: '冲突测试', employee_id: 'EMP001', department: '技术部', position: '高级工程师', _version: 2, _mode: 'conflict', business_line: 'registration' },
      { form_no: '', employee_name: '', employee_id: '', department: '', _version: 2, _mode: '', business_line: 'registration' },
      { form_no: '', employee_name: '旧版本', employee_id: 'EMPOLD', department: '行政部', _version: 1, _mode: '', business_line: 'asset' },
    ];
  }

  doBatchImport() {
    if (this.batchItems.length === 0) return;
    this.batchImporting = true;
    this.api.batchImport(this.batchItems).subscribe({
      next: (r) => {
        this.batchImporting = false;
        this.showBatchModal = false;
        this.lastBatch = r;
        this.loadAll();
      },
      error: (e) => {
        this.batchImporting = false;
        alert(e.error?.error || '批量导入失败');
      },
    });
  }
}
