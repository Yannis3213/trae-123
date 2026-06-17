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
        <strong>业务线说明：</strong>
        <ul>
          <li><span class="text-info">探视申请登记</span>：探视登记员负责创建、补正材料、提交审核</li>
          <li><span class="text-warning">过程核验</span>：探视审核主管负责审核材料、办理、退回补正</li>
          <li><span class="text-success">复核归档</span>：养老护理院复核负责人负责最终复核、归档</li>
        </ul>
      </div>

      <div class="stats-row">
        <div class="stat-card">
          <div class="label">全部申请</div>
          <div class="value">{{ statistics?.total || 0 }}</div>
        </div>
        <div class="stat-card">
          <div class="label">草稿</div>
          <div class="value" style="color: #1890ff;">{{ statistics?.draft || 0 }}</div>
        </div>
        <div class="stat-card">
          <div class="label">待复核</div>
          <div class="value" style="color: #fa8c16;">{{ statistics?.pending_review || 0 }}</div>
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
        </div>

        <table>
          <thead>
            <tr>
              <th>申请编号</th>
              <th>老人姓名</th>
              <th>探视人</th>
              <th>探视日期</th>
              <th>业务线</th>
              <th>状态</th>
              <th>类型</th>
              <th>预警等级</th>
              <th>操作人</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            <tr *ngFor="let app of filteredApplications">
              <td>{{ app.application_no }}</td>
              <td>{{ app.elder_name }} ({{ app.elder_room_no }})</td>
              <td>{{ app.visitor_name }} ({{ app.visitor_relation }})</td>
              <td>{{ app.visit_date }} {{ app.visit_time_slot }}</td>
              <td>
                <span class="business-line-indicator line-{{ app.business_line }}">
                  {{ BusinessLineLabels[app.business_line] }}
                </span>
              </td>
              <td>
                <span class="badge badge-{{ getStatusBadgeClass(app.status) }}">
                  {{ StatusLabels[app.status] }}
                </span>
              </td>
              <td>
                <span [ngClass]="getTypeClass(app.application_type)">
                  {{ TypeLabels[app.application_type] }}
                </span>
              </td>
              <td>
                <span class="badge badge-warning-{{ app.warning_level }}">
                  {{ WarningLabels[app.warning_level] }}
                </span>
              </td>
              <td>
                <div *ngIf="app.status === 'draft'">{{ app.created_by_name }}</div>
                <div *ngIf="app.status === 'pending_review'">{{ app.handler_name || app.created_by_name }}</div>
                <div *ngIf="app.status === 'archived'">{{ app.reviewer_name }}</div>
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
                    *ngIf="permissionService.canHandleAudit(app.status)"
                    class="btn btn-success btn-sm"
                    (click)="handleAudit(app)"
                  >
                    审核办理
                  </button>
                  <button 
                    *ngIf="permissionService.canReturnForCorrection(app.status)"
                    class="btn btn-warning btn-sm"
                    (click)="showReturnModal(app)"
                  >
                    退回补正
                  </button>
                  <button 
                    *ngIf="permissionService.canArchive(app.status)"
                    class="btn btn-success btn-sm"
                    (click)="archiveApplication(app)"
                  >
                    归档
                  </button>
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

      <!-- 退回补正弹窗 -->
      <div *ngIf="showReturnForm" class="modal-overlay" (click)="closeReturnModal()">
        <div class="modal" (click)="$event.stopPropagation()">
          <div class="modal-header">
            <h3>退回补正 - {{ selectedApplication?.application_no }}</h3>
            <button class="close-btn" (click)="closeReturnModal()">&times;</button>
          </div>
          <div class="form-group">
            <label>补正说明</label>
            <textarea 
              [(ngModel)]="correction_note"
              rows="4"
              placeholder="请输入需要补正的内容..."
            ></textarea>
          </div>
          <div class="modal-footer">
            <button class="btn btn-default" (click)="closeReturnModal()">取消</button>
            <button class="btn btn-warning" (click)="confirmReturn()">确认退回</button>
          </div>
        </div>
      </div>

      <!-- 新建申请弹窗 -->
      <div *ngIf="showCreateModal" class="modal-overlay" (click)="showCreateModal = false">
        <div class="modal" (click)="$event.stopPropagation()">
          <div class="modal-header">
            <h3>新建探视申请</h3>
            <button class="close-btn" (click)="showCreateModal = false">&times;</button>
          </div>
          <div class="form-group">
            <label>老人姓名 *</label>
            <input [(ngModel)]="newForm.elder_name" placeholder="请输入老人姓名" />
          </div>
          <div class="form-group">
            <label>房间号 *</label>
            <input [(ngModel)]="newForm.elder_room_no" placeholder="如：A-101" />
          </div>
          <div class="form-group">
            <label>探视人姓名 *</label>
            <input [(ngModel)]="newForm.visitor_name" placeholder="请输入探视人姓名" />
          </div>
          <div class="form-group">
            <label>与老人关系 *</label>
            <input [(ngModel)]="newForm.visitor_relation" placeholder="如：儿子、女儿" />
          </div>
          <div class="form-group">
            <label>联系电话 *</label>
            <input [(ngModel)]="newForm.visitor_phone" placeholder="请输入联系电话" />
          </div>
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
          <div class="form-group">
            <label>申请类型</label>
            <select [(ngModel)]="newForm.application_type">
              <option value="normal">正常</option>
              <option value="missing_docs">缺材料</option>
              <option value="overdue">逾期</option>
              <option value="conflict">状态冲突</option>
            </select>
          </div>
          <div class="form-group">
            <label>核验证据</label>
            <textarea [(ngModel)]="newForm.evidence" rows="3" placeholder="已核验的证件材料..."></textarea>
          </div>
          <div class="form-group">
            <label>异常原因</label>
            <textarea [(ngModel)]="newForm.exception_reason" rows="3" placeholder="如有异常请说明..."></textarea>
          </div>
          <div class="modal-footer">
            <button class="btn btn-default" (click)="showCreateModal = false">取消</button>
            <button class="btn btn-primary" (click)="createApplication()">创建申请</button>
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

  filterStatus = {
    draft: true,
    pending_review: true,
    archived: true
  };

  showReturnForm = false;
  selectedApplication: VisitApplication | null = null;
  correction_note = '';

  showCreateModal = false;
  newForm: Partial<VisitApplication> = {
    application_type: 'normal',
    visit_time_slot: '09:00-10:00'
  };

  constructor(
    private applicationService: ApplicationService,
    private authService: AuthService,
    public permissionService: PermissionService,
    private router: Router
  ) {}

  ngOnInit(): void {
    this.loadData();
  }

  loadData(): void {
    this.applicationService.getStatistics().subscribe(stats => {
      this.statistics = stats;
    });

    this.applicationService.getApplications().subscribe(apps => {
      this.applications = apps;
      this.applyFilter();
    });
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
    if (!confirm(`确定要将申请 ${app.application_no} 提交审核吗？`)) return;

    this.applicationService.updateApplicationStatus(app.id, {
      status: 'pending_review',
      remark: '提交审核'
    }).subscribe({
      next: () => {
        alert('提交成功');
        this.loadData();
      },
      error: (err) => {
        alert('操作失败：' + (err.error?.message || err.message));
      }
    });
  }

  handleAudit(app: VisitApplication): void {
    if (!confirm(`确定要受理并审核申请 ${app.application_no} 吗？`)) return;

    this.applicationService.updateApplicationStatus(app.id, {
      status: 'pending_review',
      remark: '已受理审核'
    }).subscribe({
      next: () => {
        alert('受理成功');
        this.loadData();
      },
      error: (err) => {
        alert('操作失败：' + (err.error?.message || err.message));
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
      next: () => {
        alert('已退回补正');
        this.closeReturnModal();
        this.loadData();
      },
      error: (err) => {
        alert('操作失败：' + (err.error?.message || err.message));
      }
    });
  }

  archiveApplication(app: VisitApplication): void {
    if (!confirm(`确定要将申请 ${app.application_no} 归档吗？归档后不可修改。`)) return;

    this.applicationService.updateApplicationStatus(app.id, {
      status: 'archived',
      remark: '复核通过，已归档'
    }).subscribe({
      next: () => {
        alert('归档成功');
        this.loadData();
      },
      error: (err) => {
        alert('操作失败：' + (err.error?.message || err.message));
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
        alert('申请创建成功');
        this.showCreateModal = false;
        this.newForm = {
          application_type: 'normal',
          visit_time_slot: '09:00-10:00'
        };
        this.loadData();
      },
      error: (err) => {
        alert('创建失败：' + (err.error?.message || err.message));
      }
    });
  }
}
