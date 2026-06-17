import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { ApplicationService } from '../../services/application.service';
import { PermissionService } from '../../services/permission.service';
import {
  VisitApplication,
  OperationLog,
  StatusLabels,
  TypeLabels,
  WarningLabels,
  BusinessLineLabels,
  RoleLabels
} from '../../models';

@Component({
  selector: 'app-application-detail',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="container">
      <div style="margin-bottom: 20px;">
        <button class="btn btn-default" (click)="goBack()">
          ← 返回列表
        </button>
      </div>

      <div *ngIf="application" class="card">
        <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 20px;">
          <div>
            <h2 style="margin: 0 0 8px 0;">
              探视申请详情 - {{ application.application_no }}
            </h2>
            <div style="display: flex; gap: 12px; align-items: center;">
              <span class="badge badge-{{ getStatusBadgeClass(application.status) }}">
                {{ StatusLabels[application.status] }}
              </span>
              <span class="business-line-indicator line-{{ application.business_line }}">
                {{ BusinessLineLabels[application.business_line] }}
              </span>
              <span [ngClass]="getTypeClass(application.application_type)">
                {{ TypeLabels[application.application_type] }}
              </span>
              <span class="badge badge-warning-{{ application.warning_level }}">
                预警: {{ WarningLabels[application.warning_level] }}
              </span>
            </div>
          </div>
          <div class="action-buttons">
            <button 
              *ngIf="permissionService.canSubmitForReview(application.status)"
              class="btn btn-primary"
              (click)="submitForReview()"
            >
              提交审核
            </button>
            <button 
              *ngIf="permissionService.canHandleAudit(application.status)"
              class="btn btn-success"
              (click)="showHandleModal = true"
            >
              审核办理
            </button>
            <button 
              *ngIf="permissionService.canReturnForCorrection(application.status)"
              class="btn btn-warning"
              (click)="showReturnModal = true"
            >
              退回补正
            </button>
            <button 
              *ngIf="permissionService.canArchive(application.status)"
              class="btn btn-success"
              (click)="archiveApplication()"
            >
              复核归档
            </button>
          </div>
        </div>

        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 40px;">
          <div>
            <h3 class="section-title">老人信息</h3>
            <div class="detail-row">
              <span class="label">姓名</span>
              <span class="value">{{ application.elder_name }}</span>
            </div>
            <div class="detail-row">
              <span class="label">房间号</span>
              <span class="value">{{ application.elder_room_no }}</span>
            </div>

            <h3 class="section-title" style="margin-top: 24px;">探视人信息</h3>
            <div class="detail-row">
              <span class="label">姓名</span>
              <span class="value">{{ application.visitor_name }}</span>
            </div>
            <div class="detail-row">
              <span class="label">与老人关系</span>
              <span class="value">{{ application.visitor_relation }}</span>
            </div>
            <div class="detail-row">
              <span class="label">联系电话</span>
              <span class="value">{{ application.visitor_phone }}</span>
            </div>

            <h3 class="section-title" style="margin-top: 24px;">探视安排</h3>
            <div class="detail-row">
              <span class="label">探视日期</span>
              <span class="value">{{ application.visit_date }}</span>
            </div>
            <div class="detail-row">
              <span class="label">探视时段</span>
              <span class="value">{{ application.visit_time_slot }}</span>
            </div>
          </div>

          <div>
            <h3 class="section-title">处理信息</h3>
            <div class="detail-row">
              <span class="label">创建人</span>
              <span class="value">{{ application.created_by_name }}</span>
            </div>
            <div class="detail-row">
              <span class="label">创建时间</span>
              <span class="value">{{ formatDate(application.created_at) }}</span>
            </div>
            <div class="detail-row" *ngIf="application.handler_name">
              <span class="label">审核人</span>
              <span class="value">{{ application.handler_name }}</span>
            </div>
            <div class="detail-row" *ngIf="application.reviewer_name">
              <span class="label">归档人</span>
              <span class="value">{{ application.reviewer_name }}</span>
            </div>
            <div class="detail-row">
              <span class="label">截止日期</span>
              <span class="value" [ngClass]="isOverdue(application.due_date) ? 'text-danger' : ''">
                {{ application.due_date }}
                <span *ngIf="isOverdue(application.due_date)">(已逾期)</span>
              </span>
            </div>

            <h3 class="section-title" style="margin-top: 24px;">核验信息</h3>
            <div class="detail-row">
              <span class="label">核验证据</span>
              <span class="value">{{ application.evidence || '无' }}</span>
            </div>
            <div class="detail-row" *ngIf="application.exception_reason">
              <span class="label">异常原因</span>
              <span class="value text-danger">{{ application.exception_reason }}</span>
            </div>
            <div class="detail-row" *ngIf="application.correction_note">
              <span class="label">补正说明</span>
              <span class="value text-warning">{{ application.correction_note }}</span>
            </div>
          </div>
        </div>
      </div>

      <div *ngIf="logs.length > 0" class="card">
        <h3 class="section-title">操作记录</h3>
        <div class="timeline">
          <div class="timeline-item" *ngFor="let log of logs">
            <div class="time">{{ formatDate(log.created_at) }}</div>
            <div class="action">
              {{ log.action }}
              <span *ngIf="log.old_status !== log.new_status" style="margin-left: 8px;">
                <span class="badge badge-{{ getStatusBadgeClass(log.old_status) }}" style="margin-right: 4px;">
                  {{ StatusLabels[log.old_status] }}
                </span>
                →
                <span class="badge badge-{{ getStatusBadgeClass(log.new_status) }}" style="margin-left: 4px;">
                  {{ StatusLabels[log.new_status] }}
                </span>
              </span>
            </div>
            <div class="operator">
              {{ log.operator_name }} 
              <span style="color: #999;">({{ RoleLabels[log.operator_role] }})</span>
              ·
              <span class="business-line-indicator line-{{ log.business_line }}" style="margin-left: 4px;">
                {{ BusinessLineLabels[log.business_line] }}
              </span>
            </div>
            <div *ngIf="log.remark" class="remark">{{ log.remark }}</div>
          </div>
        </div>
      </div>

      <!-- 审核办理弹窗 -->
      <div *ngIf="showHandleModal" class="modal-overlay" (click)="showHandleModal = false">
        <div class="modal" (click)="$event.stopPropagation()">
          <div class="modal-header">
            <h3>审核办理 - {{ application?.application_no }}</h3>
            <button class="close-btn" (click)="showHandleModal = false">&times;</button>
          </div>
          <div class="form-group">
            <label>核验证据补充</label>
            <textarea 
              [(ngModel)]="handleForm.evidence"
              rows="3"
              placeholder="请输入已核验的证件材料..."
            ></textarea>
          </div>
          <div class="form-group">
            <label>办理备注</label>
            <textarea 
              [(ngModel)]="handleForm.remark"
              rows="3"
              placeholder="请输入办理意见..."
            ></textarea>
          </div>
          <div class="modal-footer">
            <button class="btn btn-default" (click)="showHandleModal = false">取消</button>
            <button class="btn btn-success" (click)="confirmHandle()">确认办理</button>
          </div>
        </div>
      </div>

      <!-- 退回补正弹窗 -->
      <div *ngIf="showReturnModal" class="modal-overlay" (click)="showReturnModal = false">
        <div class="modal" (click)="$event.stopPropagation()">
          <div class="modal-header">
            <h3>退回补正 - {{ application?.application_no }}</h3>
            <button class="close-btn" (click)="showReturnModal = false">&times;</button>
          </div>
          <div class="form-group">
            <label>补正说明 *</label>
            <textarea 
              [(ngModel)]="returnForm.correction_note"
              rows="4"
              placeholder="请详细说明需要补正的内容..."
            ></textarea>
          </div>
          <div class="form-group">
            <label>备注</label>
            <textarea 
              [(ngModel)]="returnForm.remark"
              rows="2"
              placeholder="其他说明..."
            ></textarea>
          </div>
          <div class="modal-footer">
            <button class="btn btn-default" (click)="showReturnModal = false">取消</button>
            <button class="btn btn-warning" (click)="confirmReturn()">确认退回</button>
          </div>
        </div>
      </div>
    </div>
  `
})
export class ApplicationDetailComponent implements OnInit {
  application: VisitApplication | null = null;
  logs: OperationLog[] = [];
  StatusLabels = StatusLabels;
  TypeLabels = TypeLabels;
  WarningLabels = WarningLabels;
  BusinessLineLabels = BusinessLineLabels;
  RoleLabels = RoleLabels;

  showHandleModal = false;
  handleForm = {
    evidence: '',
    remark: ''
  };

  showReturnModal = false;
  returnForm = {
    correction_note: '',
    remark: ''
  };

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private applicationService: ApplicationService,
    public permissionService: PermissionService
  ) {}

  ngOnInit(): void {
    const id = this.route.snapshot.params['id'];
    this.loadData(id);
  }

  loadData(id: number): void {
    this.applicationService.getApplication(id).subscribe(app => {
      this.application = app;
    });

    this.applicationService.getApplicationLogs(id).subscribe(logs => {
      this.logs = logs;
    });
  }

  goBack(): void {
    this.router.navigate(['/applications']);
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

  formatDate(dateStr: string): string {
    return new Date(dateStr).toLocaleString('zh-CN');
  }

  isOverdue(dueDate: string): boolean {
    return new Date(dueDate) < new Date(new Date().toDateString());
  }

  submitForReview(): void {
    if (!this.application) return;
    if (!confirm(`确定要将申请 ${this.application.application_no} 提交审核吗？`)) return;

    this.applicationService.updateApplicationStatus(this.application.id, {
      status: 'pending_review',
      remark: '提交审核'
    }).subscribe({
      next: () => {
        alert('提交成功');
        this.loadData(this.application!.id);
      },
      error: (err) => {
        alert('操作失败：' + (err.error?.message || err.message));
      }
    });
  }

  confirmHandle(): void {
    if (!this.application) return;

    this.applicationService.updateApplicationStatus(this.application.id, {
      status: 'pending_review',
      evidence: this.handleForm.evidence,
      remark: this.handleForm.remark || '审核办理完成'
    }).subscribe({
      next: () => {
        alert('办理成功');
        this.showHandleModal = false;
        this.handleForm = { evidence: '', remark: '' };
        this.loadData(this.application!.id);
      },
      error: (err) => {
        alert('操作失败：' + (err.error?.message || err.message));
      }
    });
  }

  confirmReturn(): void {
    if (!this.returnForm.correction_note.trim()) {
      alert('请填写补正说明');
      return;
    }
    if (!this.application) return;

    this.applicationService.updateApplicationStatus(this.application.id, {
      status: 'draft',
      correction_note: this.returnForm.correction_note,
      remark: this.returnForm.remark || '退回补正'
    }).subscribe({
      next: () => {
        alert('已退回补正');
        this.showReturnModal = false;
        this.returnForm = { correction_note: '', remark: '' };
        this.loadData(this.application!.id);
      },
      error: (err) => {
        alert('操作失败：' + (err.error?.message || err.message));
      }
    });
  }

  archiveApplication(): void {
    if (!this.application) return;
    if (!confirm(`确定要将申请 ${this.application.application_no} 归档吗？归档后不可修改。`)) return;

    this.applicationService.updateApplicationStatus(this.application.id, {
      status: 'archived',
      remark: '复核通过，已归档'
    }).subscribe({
      next: () => {
        alert('归档成功');
        this.loadData(this.application!.id);
      },
      error: (err) => {
        alert('操作失败：' + (err.error?.message || err.message));
      }
    });
  }
}
