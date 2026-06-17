import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { ApplicationService } from '../../services/application.service';
import { AuthService } from '../../services/auth.service';
import { PermissionService } from '../../services/permission.service';
import {
  VisitApplication,
  Statistics,
  ApplicationStatus,
  StatusLabels,
  TypeLabels,
  WarningLabels,
  BusinessLineLabels,
  RoleLabels
} from '../../models';

@Component({
  selector: 'app-application-list',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="container">
      <div class="info-box">
        <strong>三条业务线说明：</strong>
        <div class="business-lines">
          <div class="line-card line-registration">
            <div class="line-title">① 探视申请登记</div>
            <div class="line-desc">责任人：探视登记员（李护理员）</div>
            <div class="line-desc">动作：新建申请、补正材料、提交审核</div>
            <div class="line-desc">目标状态：草稿 → 提交</div>
          </div>
          <div class="line-card line-verification">
            <div class="line-title">② 过程核验</div>
            <div class="line-desc">责任人：探视审核主管（王护士长）</div>
            <div class="line-desc">动作：审核办理（标记完成）、退回补正</div>
            <div class="line-desc">节点：待办理 → 办理完成</div>
          </div>
          <div class="line-card line-review">
            <div class="line-title">③ 复核归档</div>
            <div class="line-desc">责任人：养老护理院复核负责人（张院区主任）</div>
            <div class="line-desc">动作：复核归档（必须办理完成后才能归档）</div>
            <div class="line-desc">节点：待归档 → 已归档</div>
          </div>
        </div>
      </div>

      <div class="stats-row">
        <div class="stat-card">
          <div class="label">全部申请</div>
          <div class="value">{{ statistics?.total || 0 }}</div>
        </div>
        <div class="stat-card">
          <div class="label">草稿（待提交）</div>
          <div class="value" style="color: #1890ff;">{{ statistics?.draft || 0 }}</div>
        </div>
        <div class="stat-card">
          <div class="label">待复核</div>
          <div class="value" style="color: #fa8c16;">{{ statistics?.pending_review || 0 }}</div>
          <div class="sub-label" style="font-size: 12px; color: #888;">
            待办理: {{ pendingHandleCount }} | 待归档: {{ pendingArchiveCount }}
          </div>
        </div>
        <div class="stat-card">
          <div class="label">已归档</div>
          <div class="value" style="color: #52c41a;">{{ statistics?.archived || 0 }}</div>
        </div>
      </div>

      <div class="card">
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 16px;">
          <h2 style="margin: 0;">探视申请列表</h2>
          <button
            *ngIf="permissionService.canCreate()"
            class="btn btn-primary"
            (click)="showCreateModal = true"
          >
            + 新建申请
          </button>
        </div>

        <div class="filter-bar">
          <span style="font-weight: 500;">状态筛选：</span>
          <label class="filter-item">
            <input
              type="checkbox"
              [(ngModel)]="filterStatus.draft"
              (change)="applyFilter()"
            />
            <span class="badge badge-draft">草稿</span>
          </label>
          <label class="filter-item">
            <input
              type="checkbox"
              [(ngModel)]="filterStatus.pending_review"
              (change)="applyFilter()"
            />
            <span class="badge badge-pending">待复核</span>
          </label>
          <label class="filter-item">
            <input
              type="checkbox"
              [(ngModel)]="filterStatus.archived"
              (change)="applyFilter()"
            />
            <span class="badge badge-archived">已归档</span>
          </label>
          <span style="margin-left: 16px; color: #888; font-size: 13px;">
            （待复核包含：待办理节点+待归档节点）
          </span>
        </div>

        <table>
          <thead>
            <tr>
              <th>申请编号</th>
              <th>老人 / 探视人</th>
              <th>探视日期</th>
              <th>业务线</th>
              <th>过程节点</th>
              <th>状态</th>
              <th>类型</th>
              <th>责任人</th>
              <th>预警</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            <tr *ngFor="let app of filteredApplications">
              <td><code>{{ app.application_no }}</code></td>
              <td>
                <div><strong>{{ app.elder_name }}</strong> <span style="color: #999;">({{ app.elder_room_no }})</span></div>
                <div style="font-size: 12px; color: #888;">{{ app.visitor_name }} · {{ app.visitor_relation }}</div>
              </td>
              <td>
                <div>{{ app.visit_date }}</div>
                <div style="font-size: 12px; color: #888;">{{ app.visit_time_slot }}</div>
              </td>
              <td>
                <span class="business-line-indicator line-{{ getCurrentLine(app) }}">
                  {{ BusinessLineLabels[getCurrentLine(app)] }}
                </span>
              </td>
              <td>
                <div class="process-pill" [ngClass]="getProcessClass(app)">
                  <span class="dot"></span>
                  {{ getProcessNodeLabel(app) }}
                </div>
              </td>
              <td>
                <span class="badge badge-{{ getStatusBadgeClass(app.status) }}">
                  {{ StatusLabels[app.status] }}
                </span>
                <div *ngIf="app.status === 'pending_review'" style="font-size: 12px; margin-top: 4px;">
                  <span *ngIf="!app.handled_completed" style="color: #d4380d;">待办理</span>
                  <span *ngIf="app.handled_completed" style="color: #389e0d;">待归档</span>
                </div>
              </td>
              <td>
                <span [ngClass]="getTypeClass(app.application_type)">
                  {{ TypeLabels[app.application_type] }}
                </span>
                <div *ngIf="app.correction_note" style="font-size: 11px; color: #d46b08; margin-top: 4px;">
                  需补正
                </div>
              </td>
              <td>
                <div>{{ getResponsible(app).name }}</div>
                <div style="font-size: 12px; color: #888;">
                  {{ RoleLabels[getResponsible(app).role] }}
                </div>
              </td>
              <td>
                <span class="badge badge-warning-{{ app.warning_level }}">
                  {{ WarningLabels[app.warning_level] }}
                </span>
                <div *ngIf="app.due_date" style="font-size: 11px; color: #888; margin-top: 4px;">
                  截止: {{ app.due_date }}
                </div>
              </td>
              <td>
                <div class="action-buttons">
                  <button
                    class="btn btn-default btn-sm"
                    (click)="viewDetail(app.id)"
                  >
                    详情
                  </button>
                  <button
                    *ngIf="permissionService.canSubmitForReview(app.status)"
                    class="btn btn-primary btn-sm"
                    (click)="submitForReview(app)"
                  >
                    提交审核
                  </button>
                  <button
                    *ngIf="permissionService.canHandleAudit(app.status, app.handled_completed)"
                    class="btn btn-success btn-sm"
                    (click)="handleAuditComplete(app)"
                  >
                    审核办理（完成）
                  </button>
                  <button
                    *ngIf="permissionService.canReturnForCorrection(app.status, app.handled_completed)"
                    class="btn btn-warning btn-sm"
                    (click)="showReturnModal(app)"
                  >
                    退回补正
                  </button>
                  <button
                    *ngIf="permissionService.canArchive(app.status, app.handled_completed)"
                    class="btn btn-success btn-sm"
                    [disabled]="!app.handled_completed"
                    (click)="archiveApplication(app)"
                  >
                    归档
                  </button>
                  <span
                    *ngIf="app.status === 'pending_review' && !app.handled_completed && authService.hasRole(['review_director'])"
                    style="font-size: 11px; color: #d4380d;"
                  >
                    未办理不可归档
                  </span>
                </div>
              </td>
            </tr>
            <tr *ngIf="filteredApplications.length === 0">
              <td colspan="10" style="text-align: center; padding: 40px; color: #888;">
                暂无数据
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <div class="card">
        <h3>状态流转与责任人规则</h3>
        <table class="rule-table">
          <thead>
            <tr>
              <th>业务线</th>
              <th>起始节点</th>
              <th>动作</th>
              <th>目标节点</th>
              <th>责任人角色</th>
              <th>前置约束</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>探视申请登记</td>
              <td>草稿</td>
              <td>提交审核</td>
              <td>待复核（待办理）</td>
              <td>探视登记员</td>
              <td>-</td>
            </tr>
            <tr>
              <td>过程核验</td>
              <td>待复核（待办理）</td>
              <td>审核办理完成</td>
              <td>待复核（待归档）</td>
              <td>探视审核主管</td>
              <td>handled_completed = true</td>
            </tr>
            <tr>
              <td>过程核验</td>
              <td>待复核（任意节点）</td>
              <td>退回补正</td>
              <td>草稿</td>
              <td>探视审核主管</td>
              <td>-</td>
            </tr>
            <tr>
              <td>复核归档</td>
              <td>待复核（待归档）</td>
              <td>复核归档</td>
              <td>已归档</td>
              <td>养老护理院复核负责人</td>
              <td style="color: #d4380d;">必须 handled_completed = true</td>
            </tr>
          </tbody>
        </table>
      </div>

      <!-- 退回补正弹窗 -->
      <div *ngIf="showReturnForm" class="modal-overlay" (click)="closeReturnModal()">
        <div class="modal" (click)="$event.stopPropagation()">
          <div class="modal-header">
            <h3>退回补正 - {{ selectedApplication?.application_no }}</h3>
            <button class="close-btn" (click)="closeReturnModal()">&times;</button>
          </div>
          <div class="modal-body">
            <div class="info-box" style="margin-bottom: 16px; background: #fff7e6;">
              <strong>补正入口说明：</strong>退回后申请回到"草稿"状态，由探视登记员补充材料后再次提交。
            </div>
            <div class="form-group">
              <label>补正说明 *</label>
              <textarea
                [(ngModel)]="correction_note"
                rows="4"
                placeholder="请详细说明需要补正的内容，如：缺少亲属关系证明、健康证明等..."
              ></textarea>
            </div>
          </div>
          <div class="modal-footer">
            <button class="btn btn-default" (click)="closeReturnModal()">取消</button>
            <button class="btn btn-warning" (click)="confirmReturn()">确认退回补正</button>
          </div>
        </div>
      </div>

      <!-- 审核办理完成弹窗 -->
      <div *ngIf="showHandleForm" class="modal-overlay" (click)="closeHandleModal()">
        <div class="modal" (click)="$event.stopPropagation()">
          <div class="modal-header">
            <h3>审核办理完成 - {{ selectedApplication?.application_no }}</h3>
            <button class="close-btn" (click)="closeHandleModal()">&times;</button>
          </div>
          <div class="modal-body">
            <div class="info-box" style="margin-bottom: 16px; background: #f6ffed;">
              <strong>办理完成规则：</strong>标记完成后，该申请进入"待归档"节点，方可由养老护理院复核负责人执行归档。
            </div>
            <div class="form-group">
              <label>核验证据</label>
              <textarea
                [(ngModel)]="handleForm.evidence"
                rows="3"
                placeholder="已核验的证件材料..."
              ></textarea>
            </div>
            <div class="form-group">
              <label>办理备注</label>
              <textarea
                [(ngModel)]="handleForm.remark"
                rows="3"
                placeholder="审核办理情况说明..."
              ></textarea>
            </div>
          </div>
          <div class="modal-footer">
            <button class="btn btn-default" (click)="closeHandleModal()">取消</button>
            <button class="btn btn-success" (click)="confirmHandleComplete()">确认办理完成</button>
          </div>
        </div>
      </div>

      <!-- 新建申请弹窗 -->
      <div *ngIf="showCreateModal" class="modal-overlay" (click)="showCreateModal = false">
        <div class="modal" (click)="$event.stopPropagation()">
          <div class="modal-header">
            <h3>新建探视申请（探视申请登记）</h3>
            <button class="close-btn" (click)="showCreateModal = false">&times;</button>
          </div>
          <div class="modal-body">
            <div class="form-row">
              <div class="form-group">
                <label>老人姓名 *</label>
                <input [(ngModel)]="newForm.elder_name" placeholder="请输入老人姓名" />
              </div>
              <div class="form-group">
                <label>房间号 *</label>
                <input [(ngModel)]="newForm.elder_room_no" placeholder="如：A-101" />
              </div>
            </div>
            <div class="form-row">
              <div class="form-group">
                <label>探视人姓名 *</label>
                <input [(ngModel)]="newForm.visitor_name" placeholder="请输入探视人姓名" />
              </div>
              <div class="form-group">
                <label>与老人关系 *</label>
                <input [(ngModel)]="newForm.visitor_relation" placeholder="如：儿子、女儿" />
              </div>
            </div>
            <div class="form-group">
              <label>联系电话 *</label>
              <input [(ngModel)]="newForm.visitor_phone" placeholder="请输入联系电话" />
            </div>
            <div class="form-row">
              <div class="form-group">
                <label>探视日期 *</label>
                <input type="date" [(ngModel)]="newForm.visit_date" />
              </div>
              <div class="form-group">
                <label>探视时段 *</label>
                <select [(ngModel)]="newForm.visit_time_slot">
                  <option value="09:00-10:00">09:00-10:00</option>
                  <option value="10:00-11:00">10:00-11:00</option>
                  <option value="14:00-15:00">14:00-15:00</option>
                  <option value="15:00-16:00">15:00-16:00</option>
                </select>
              </div>
            </div>
            <div class="form-row">
              <div class="form-group">
                <label>申请类型</label>
                <select [(ngModel)]="newForm.application_type">
                  <option value="normal">正常</option>
                  <option value="missing_docs">缺材料</option>
                  <option value="overdue">逾期</option>
                  <option value="conflict">状态冲突</option>
                </select>
              </div>
            </div>
            <div class="form-group">
              <label>核验证据</label>
              <textarea [(ngModel)]="newForm.evidence" rows="2" placeholder="已核验的证件材料..."></textarea>
            </div>
            <div class="form-group">
              <label>异常原因</label>
              <textarea [(ngModel)]="newForm.exception_reason" rows="2" placeholder="如有异常请说明..."></textarea>
            </div>
          </div>
          <div class="modal-footer">
            <button class="btn btn-default" (click)="showCreateModal = false">取消</button>
            <button class="btn btn-primary" (click)="createApplication()">创建申请（草稿）</button>
          </div>
        </div>
      </div>
    </div>
  `
})
export class ApplicationListComponent implements OnInit {
  applications: VisitApplication[] = [];
  filteredApplications: VisitApplication[] = [];
  statistics: Statistics | null = null;
  StatusLabels = StatusLabels;
  TypeLabels = TypeLabels;
  WarningLabels = WarningLabels;
  BusinessLineLabels = BusinessLineLabels;
  RoleLabels = RoleLabels;

  pendingHandleCount = 0;
  pendingArchiveCount = 0;

  filterStatus = {
    draft: true,
    pending_review: true,
    archived: true
  };

  showReturnForm = false;
  showHandleForm = false;
  selectedApplication: VisitApplication | null = null;
  correction_note = '';
  handleForm = {
    evidence: '',
    remark: ''
  };

  showCreateModal = false;
  newForm: Partial<VisitApplication> = {
    application_type: 'normal',
    visit_time_slot: '09:00-10:00'
  };

  constructor(
    private applicationService: ApplicationService,
    public authService: AuthService,
    public permissionService: PermissionService,
    private router: Router
  ) {}

  ngOnInit(): void {
    this.loadData();
  }

  loadData(): void {
    this.applicationService.getStatistics().subscribe(stats => {
      this.statistics = stats;
      this.updatePendingCounts();
    });

    this.applicationService.getApplications().subscribe(apps => {
      this.applications = apps;
      this.updatePendingCounts();
      this.applyFilter();
    });
  }

  updatePendingCounts(): void {
    if (this.statistics) {
      this.pendingHandleCount = this.statistics.pending_handle || 0;
      this.pendingArchiveCount = this.statistics.pending_archive || 0;
    } else {
      this.pendingHandleCount = this.applications.filter(
        a => a.status === 'pending_review' && !a.handled_completed
      ).length;
      this.pendingArchiveCount = this.applications.filter(
        a => a.status === 'pending_review' && a.handled_completed
      ).length;
    }
  }

  applyFilter(): void {
    const statusFilter: ApplicationStatus[] = [];
    if (this.filterStatus.draft) statusFilter.push('draft');
    if (this.filterStatus.pending_review) statusFilter.push('pending_review');
    if (this.filterStatus.archived) statusFilter.push('archived');

    this.filteredApplications = this.applications.filter(app =>
      statusFilter.includes(app.status)
    );
  }

  getCurrentLine(app: VisitApplication): 'registration' | 'verification' | 'review' {
    if (app.status === 'draft') return 'registration';
    if (app.status === 'pending_review' && !app.handled_completed) return 'verification';
    if (app.status === 'pending_review' && app.handled_completed) return 'review';
    return 'review';
  }

  getProcessNodeLabel(app: VisitApplication): string {
    if (app.status === 'draft') return '待提交';
    if (app.status === 'pending_review' && !app.handled_completed) return '过程核验 · 待办理';
    if (app.status === 'pending_review' && app.handled_completed) return '复核归档 · 待归档';
    return '已归档';
  }

  getProcessClass(app: VisitApplication): string {
    if (app.status === 'draft') return 'process-draft';
    if (app.status === 'pending_review' && !app.handled_completed) return 'process-pending-handle';
    if (app.status === 'pending_review' && app.handled_completed) return 'process-pending-archive';
    return 'process-archived';
  }

  getResponsible(app: VisitApplication): { name: string; role: 'registrar' | 'auditor' | 'review_director' } {
    return this.permissionService.getResponsiblePerson(app.status, app.handled_completed, app);
  }

  getStatusBadgeClass(status: string): string {
    const map: Record<string, string> = {
      'draft': 'draft',
      'pending_review': 'pending',
      'archived': 'archived'
    };
    return map[status] || 'draft';
  }

  getTypeClass(type: string): string {
    const map: Record<string, string> = {
      'normal': 'text-success',
      'missing_docs': 'text-warning',
      'overdue': 'text-danger',
      'correction': 'text-warning',
      'conflict': 'text-danger'
    };
    return map[type] || '';
  }

  viewDetail(id: number): void {
    this.router.navigate(['/applications', id]);
  }

  submitForReview(app: VisitApplication): void {
    if (!confirm(`确定要将申请 ${app.application_no} 提交审核吗？\n提交后由【探视审核主管】办理。`)) return;

    this.applicationService.updateApplicationStatus(app.id, {
      status: 'pending_review',
      remark: '提交审核，进入过程核验阶段'
    }).subscribe({
      next: (res) => {
        this.statistics = res.statistics;
        this.updatePendingCounts();
        const idx = this.applications.findIndex(a => a.id === app.id);
        if (idx > -1) {
          this.applications[idx] = res.application;
        }
        this.applyFilter();
        alert('提交成功，已进入【过程核验 · 待办理】节点');
      },
      error: (err) => {
        alert('操作失败：' + (err.error || err.message));
      }
    });
  }

  handleAuditComplete(app: VisitApplication): void {
    this.selectedApplication = app;
    this.handleForm = { evidence: app.evidence || '', remark: '' };
    this.showHandleForm = true;
  }

  closeHandleModal(): void {
    this.showHandleForm = false;
    this.selectedApplication = null;
    this.handleForm = { evidence: '', remark: '' };
  }

  confirmHandleComplete(): void {
    if (!this.selectedApplication) return;

    this.applicationService.updateApplicationStatus(this.selectedApplication.id, {
      status: 'pending_review',
      handled: true,
      evidence: this.handleForm.evidence,
      remark: this.handleForm.remark || '审核办理完成，进入待归档节点'
    }).subscribe({
      next: (res) => {
        this.statistics = res.statistics;
        this.updatePendingCounts();
        const idx = this.applications.findIndex(a => a.id === this.selectedApplication!.id);
        if (idx > -1) {
          this.applications[idx] = res.application;
        }
        this.applyFilter();
        this.closeHandleModal();
        alert('办理完成，已进入【复核归档 · 待归档】节点');
      },
      error: (err) => {
        alert('操作失败：' + (err.error || err.message));
      }
    });
  }

  showReturnModal(app: VisitApplication): void {
    this.selectedApplication = app;
    this.correction_note = '';
    this.showReturnForm = true;
  }

  closeReturnModal(): void {
    this.showReturnForm = false;
    this.selectedApplication = null;
    this.correction_note = '';
  }

  confirmReturn(): void {
    if (!this.correction_note.trim()) {
      alert('请填写补正说明');
      return;
    }

    if (!this.selectedApplication) return;

    this.applicationService.updateApplicationStatus(this.selectedApplication.id, {
      status: 'draft',
      correction_note: this.correction_note,
      remark: '退回补正'
    }).subscribe({
      next: (res) => {
        this.statistics = res.statistics;
        this.updatePendingCounts();
        const idx = this.applications.findIndex(a => a.id === this.selectedApplication!.id);
        if (idx > -1) {
          this.applications[idx] = res.application;
        }
        this.applyFilter();
        this.closeReturnModal();
        alert('已退回补正，申请回到【探视申请登记 · 草稿】状态');
      },
      error: (err) => {
        alert('操作失败：' + (err.error || err.message));
      }
    });
  }

  archiveApplication(app: VisitApplication): void {
    if (!app.handled_completed) {
      alert('归档前置约束未满足：该申请尚未由审核主管办理完成，无法归档');
      return;
    }
    if (!confirm(`确定要将申请 ${app.application_no} 归档吗？\n归档后不可修改。`)) return;

    this.applicationService.updateApplicationStatus(app.id, {
      status: 'archived',
      remark: '复核通过，已归档'
    }).subscribe({
      next: (res) => {
        this.statistics = res.statistics;
        this.updatePendingCounts();
        const idx = this.applications.findIndex(a => a.id === app.id);
        if (idx > -1) {
          this.applications[idx] = res.application;
        }
        this.applyFilter();
        alert('归档成功');
      },
      error: (err) => {
        alert('操作失败：' + (err.error || err.message));
      }
    });
  }

  createApplication(): void {
    if (!this.newForm.elder_name || !this.newForm.elder_room_no ||
        !this.newForm.visitor_name || !this.newForm.visitor_relation ||
        !this.newForm.visitor_phone || !this.newForm.visit_date) {
      alert('请填写必填项');
      return;
    }

    this.applicationService.createApplication(this.newForm).subscribe({
      next: () => {
        alert('申请创建成功，当前状态：草稿（探视申请登记）');
        this.showCreateModal = false;
        this.newForm = {
          application_type: 'normal',
          visit_time_slot: '09:00-10:00'
        };
        this.loadData();
      },
      error: (err) => {
        alert('创建失败：' + (err.error || err.message));
      }
    });
  }
}
