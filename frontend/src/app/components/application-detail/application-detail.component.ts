import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { forkJoin } from 'rxjs';
import { ApplicationService } from '../../services/application.service';
import { PermissionService } from '../../services/permission.service';
import { AuthService } from '../../services/auth.service';
import {
  VisitApplication,
  OperationLog,
  Statistics,
  StatusLabels,
  TypeLabels,
  WarningLabels,
  BusinessLineLabels,
  RoleLabels,
  UpdateStatusResponse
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
            待办理: {{ statistics?.pending_handle || 0 }} | 待归档: {{ statistics?.pending_archive || 0 }}
          </div>
        </div>
        <div class="stat-card">
          <div class="label">已归档</div>
          <div class="value" style="color: #52c41a;">{{ statistics?.archived || 0 }}</div>
        </div>
      </div>

      <div *ngIf="application" class="card">
        <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 20px;">
          <div>
            <h2 style="margin: 0 0 8px 0;">
              探视申请详情 - {{ application.application_no }}
            </h2>
            <div style="display: flex; gap: 12px; align-items: center; flex-wrap: wrap;">
              <span class="badge badge-{{ getStatusBadgeClass(application.status) }}">
                {{ StatusLabels[application.status] }}
              </span>
              <span class="business-line-indicator line-{{ getCurrentLine() }}">
                {{ BusinessLineLabels[getCurrentLine()] }}
              </span>
              <span class="process-pill" [ngClass]="getProcessClass()">
                <span class="dot"></span>
                {{ getProcessNodeLabel() }}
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
              *ngIf="permissionService.canHandleAudit(application.status, application.handled_completed)"
              class="btn btn-success"
              (click)="showHandleModal = true"
            >
              审核办理（完成）
            </button>
            <button
              *ngIf="permissionService.canReturnForCorrection(application.status, application.handled_completed)"
              class="btn btn-warning"
              (click)="showReturnModal = true"
            >
              退回补正
            </button>
            <button
              *ngIf="permissionService.canArchive(application.status, application.handled_completed)"
              class="btn btn-success"
              (click)="archiveApplication()"
              [disabled]="!application.handled_completed"
            >
              复核归档
            </button>
            <span
              *ngIf="application.status === 'pending_review' && !application.handled_completed && authService.hasRole(['review_director'])"
              style="font-size: 12px; color: #d4380d; max-width: 160px; display: inline-block;"
            >
              归档前置约束：该申请尚未办理完成，需先由审核主管办理
            </span>
          </div>
        </div>

        <div class="info-box" style="margin-bottom: 24px;">
          <strong>状态口径说明：</strong>
          <span style="margin-left: 8px;">
            当前状态为 <strong>{{ StatusLabels[application.status] }}</strong>，
            位于 <strong>{{ BusinessLineLabels[getCurrentLine()] }}</strong> 业务线，
            过程节点为 <strong>{{ getProcessNodeLabel() }}</strong>。
          </span>
          <div *ngIf="application.status === 'pending_review'" style="margin-top: 8px;">
            <span *ngIf="!application.handled_completed" style="color: #d4380d;">
              ⚠ 办理状态：尚未办理完成（handled_completed = false），责任人：探视审核主管
            </span>
            <span *ngIf="application.handled_completed" style="color: #389e0d;">
              ✓ 办理状态：已办理完成（handled_completed = true），
              办理时间：{{ application.handled_at ? formatDate(application.handled_at) : '-' }}，
              责任人：养老护理院复核负责人（待归档）
            </span>
          </div>
          <div *ngIf="latestLog" style="margin-top: 12px; padding-top: 12px; border-top: 1px dashed #e8e8e8;">
            <strong>最新操作摘要：</strong>
            <span style="margin-left: 8px;">
              <span class="badge badge-{{ getStatusBadgeClass(latestLog.new_status) }}" style="margin-right: 6px;">
                {{ latestLog.action }}
              </span>
              由 <strong>{{ latestLog.operator_name }}</strong>（{{ RoleLabels[latestLog.operator_role] }}）操作
              <span *ngIf="latestLog.remark">，备注：{{ latestLog.remark }}</span>
            </span>
            <div style="font-size: 12px; color: #888; margin-top: 4px;">
              操作时间：{{ formatDate(latestLog.created_at) }}
            </div>
          </div>
        </div>

        <h3 class="section-title">三条业务线推进情况</h3>
        <div class="business-line-flow">
          <div class="flow-step" [ngClass]="{'active': getCurrentLine() === 'registration', 'done': true}">
            <div class="step-num">1</div>
            <div class="step-title">探视申请登记</div>
            <div class="step-role">{{ RoleLabels['registrar'] }}</div>
            <div class="step-result">
              <span *ngIf="true" class="step-done">✓ 已完成</span>
              <span class="step-person">责任人：{{ application.created_by_name }}</span>
            </div>
          </div>

          <div class="flow-arrow">→</div>

          <div class="flow-step" [ngClass]="{
            'active': getCurrentLine() === 'verification',
            'done': application.handled_completed || application.status === 'archived'
          }">
            <div class="step-num">2</div>
            <div class="step-title">过程核验</div>
            <div class="step-role">{{ RoleLabels['auditor'] }}</div>
            <div class="step-result">
              <span *ngIf="application.status === 'draft'" class="step-pending">○ 待进入</span>
              <span *ngIf="application.status !== 'draft' && !application.handled_completed" class="step-wait">
                ◐ 待办理
              </span>
              <span *ngIf="application.handled_completed || application.status === 'archived'" class="step-done">
                ✓ 已办理完成
              </span>
              <span class="step-person">
                责任人：{{ application.handler_name || '待分配审核主管' }}
              </span>
              <span *ngIf="application.handled_at" class="step-person">
                办理时间：{{ formatDate(application.handled_at) }}
              </span>
            </div>
          </div>

          <div class="flow-arrow">→</div>

          <div class="flow-step" [ngClass]="{
            'active': getCurrentLine() === 'review',
            'done': application.status === 'archived'
          }">
            <div class="step-num">3</div>
            <div class="step-title">复核归档</div>
            <div class="step-role">{{ RoleLabels['review_director'] }}</div>
            <div class="step-result">
              <span *ngIf="application.status !== 'archived' && !application.handled_completed" class="step-pending">
                ○ 待进入（需先完成办理）
              </span>
              <span *ngIf="application.status !== 'archived' && application.handled_completed" class="step-wait">
                ◐ 待归档
              </span>
              <span *ngIf="application.status === 'archived'" class="step-done">✓ 已归档</span>
              <span class="step-person">
                责任人：{{ application.reviewer_name || '待分配复核负责人' }}
              </span>
            </div>
          </div>
        </div>

        <h3 class="section-title" style="margin-top: 32px;">基本信息</h3>
        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 40px;">
          <div>
            <h4 style="color: #1890ff; margin-bottom: 12px;">🔵 探视申请登记信息</h4>
            <div class="detail-row">
              <span class="label">老人姓名</span>
              <span class="value">{{ application.elder_name }}</span>
            </div>
            <div class="detail-row">
              <span class="label">房间号</span>
              <span class="value">{{ application.elder_room_no }}</span>
            </div>
            <div class="detail-row">
              <span class="label">探视人姓名</span>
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
            <h4 style="color: #fa8c16; margin-bottom: 12px;">🟠 过程核验与证据</h4>
            <div class="detail-row">
              <span class="label">创建人（登记员）</span>
              <span class="value">{{ application.created_by_name }}</span>
            </div>
            <div class="detail-row">
              <span class="label">创建时间</span>
              <span class="value">{{ formatDate(application.created_at) }}</span>
            </div>
            <div class="detail-row">
              <span class="label">审核主管</span>
              <span class="value">{{ application.handler_name || '尚未分配' }}</span>
            </div>
            <div class="detail-row">
              <span class="label">办理完成状态</span>
              <span class="value" [ngClass]="application.handled_completed ? 'text-success' : 'text-warning'">
                {{ application.handled_completed ? '✓ 已办理完成' : '○ 待办理' }}
              </span>
            </div>
            <div class="detail-row" *ngIf="application.handled_at">
              <span class="label">办理完成时间</span>
              <span class="value">{{ formatDate(application.handled_at) }}</span>
            </div>
            <div class="detail-row">
              <span class="label">核验证据</span>
              <span class="value">{{ application.evidence || '无' }}</span>
            </div>
            <div class="detail-row" *ngIf="application.exception_reason">
              <span class="label">异常原因</span>
              <span class="value text-danger">{{ application.exception_reason }}</span>
            </div>

            <h4 style="color: #52c41a; margin: 24px 0 12px 0;">🟢 复核归档信息</h4>
            <div class="detail-row">
              <span class="label">复核负责人</span>
              <span class="value">{{ application.reviewer_name || (application.handled_completed ? '待归档' : '待进入') }}</span>
            </div>
            <div class="detail-row">
              <span class="label">截止日期</span>
              <span class="value" [ngClass]="isOverdue(application.due_date) ? 'text-danger' : ''">
                {{ application.due_date }}
                <span *ngIf="isOverdue(application.due_date)">(已逾期)</span>
              </span>
            </div>
            <div class="detail-row" *ngIf="application.correction_note">
              <span class="label">补正说明</span>
              <span class="value text-warning">{{ application.correction_note }}</span>
            </div>
          </div>
        </div>
      </div>

      <div *ngIf="logs.length > 0" class="card">
        <h3 class="section-title">操作记录（与状态同口径）</h3>
        <div class="timeline">
          <div class="timeline-item" *ngFor="let log of logs">
            <div class="timeline-left">
              <div class="time">{{ formatDate(log.created_at) }}</div>
            </div>
            <div class="timeline-content">
              <div class="action">
                <span class="business-line-indicator line-{{ log.business_line }}" style="margin-right: 8px;">
                  {{ BusinessLineLabels[log.business_line] }}
                </span>
                <strong>{{ log.action }}</strong>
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
              </div>
              <div *ngIf="log.remark" class="remark">{{ log.remark }}</div>
            </div>
          </div>
        </div>
      </div>

      <!-- 审核办理完成弹窗 -->
      <div *ngIf="showHandleModal" class="modal-overlay" (click)="showHandleModal = false">
        <div class="modal" (click)="$event.stopPropagation()">
          <div class="modal-header">
            <h3>审核办理完成 - {{ application?.application_no }}</h3>
            <button class="close-btn" (click)="showHandleModal = false">&times;</button>
          </div>
          <div class="modal-body">
            <div class="info-box" style="margin-bottom: 16px; background: #f6ffed;">
              <strong>办理完成规则：</strong>
              标记完成后 handled_completed = true，申请进入【复核归档 · 待归档】节点，
              养老护理院复核负责人方可执行归档操作。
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
          </div>
          <div class="modal-footer">
            <button class="btn btn-default" (click)="showHandleModal = false">取消</button>
            <button class="btn btn-success" (click)="confirmHandle()">确认办理完成</button>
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
          <div class="modal-body">
            <div class="info-box" style="margin-bottom: 16px; background: #fff7e6;">
              <strong>补正入口说明：</strong>
              退回后申请回到【探视申请登记 · 草稿】状态，由探视登记员补充材料后再次提交审核。
            </div>
            <div class="form-group">
              <label>补正说明 *</label>
              <textarea
                [(ngModel)]="returnForm.correction_note"
                rows="4"
                placeholder="请详细说明需要补正的内容，如：缺少亲属关系证明、健康证明等..."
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
          </div>
          <div class="modal-footer">
            <button class="btn btn-default" (click)="showReturnModal = false">取消</button>
            <button class="btn btn-warning" (click)="confirmReturn()">确认退回补正</button>
          </div>
        </div>
      </div>
    </div>
  `
})
export class ApplicationDetailComponent implements OnInit {
  application: VisitApplication | null = null;
  logs: OperationLog[] = [];
  statistics: Statistics | null = null;
  latestLog: OperationLog | null = null;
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
    public permissionService: PermissionService,
    public authService: AuthService
  ) {}

  ngOnInit(): void {
    const id = this.route.snapshot.params['id'];
    this.loadData(id);
  }

  loadData(id: number): void {
    forkJoin({
      app: this.applicationService.getApplication(id),
      logs: this.applicationService.getApplicationLogs(id),
      stats: this.applicationService.getStatistics()
    }).subscribe({
      next: (result) => {
        this.application = result.app;
        this.logs = result.logs;
        this.statistics = result.stats;
        this.latestLog = result.logs.length > 0 ? result.logs[0] : null;
      }
    });
  }

  goBack(): void {
    this.router.navigate(['/applications']);
  }

  getCurrentLine(): 'registration' | 'verification' | 'review' {
    if (!this.application) return 'registration';
    const app = this.application;
    if (app.status === 'draft') return 'registration';
    if (app.status === 'pending_review' && !app.handled_completed) return 'verification';
    if (app.status === 'pending_review' && app.handled_completed) return 'review';
    return 'review';
  }

  getProcessNodeLabel(): string {
    if (!this.application) return '';
    const app = this.application;
    if (app.status === 'draft') return '探视申请登记 · 待提交';
    if (app.status === 'pending_review' && !app.handled_completed) return '过程核验 · 待办理';
    if (app.status === 'pending_review' && app.handled_completed) return '复核归档 · 待归档';
    return '复核归档 · 已归档';
  }

  getProcessClass(): string {
    if (!this.application) return 'process-draft';
    const app = this.application;
    if (app.status === 'draft') return 'process-draft';
    if (app.status === 'pending_review' && !app.handled_completed) return 'process-pending-handle';
    if (app.status === 'pending_review' && app.handled_completed) return 'process-pending-archive';
    return 'process-archived';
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
    if (!confirm(`确定要将申请 ${this.application.application_no} 提交审核吗？\n提交后由【探视审核主管】办理。`)) return;

    this.applicationService.updateApplicationStatus(this.application.id, {
      status: 'pending_review',
      remark: '提交审核，进入过程核验阶段'
    }).subscribe({
      next: (res) => {
        this.applyUpdateResponse(res);
        alert('提交成功，已进入【过程核验 · 待办理】节点');
      },
      error: (err) => {
        alert('操作失败：' + (err.error || err.message));
      }
    });
  }

  confirmHandle(): void {
    if (!this.application) return;

    this.applicationService.updateApplicationStatus(this.application.id, {
      status: 'pending_review',
      handled: true,
      evidence: this.handleForm.evidence,
      remark: this.handleForm.remark || '审核办理完成，进入待归档节点'
    }).subscribe({
      next: (res) => {
        this.applyUpdateResponse(res);
        this.showHandleModal = false;
        this.handleForm = { evidence: '', remark: '' };
        alert('办理完成，已进入【复核归档 · 待归档】节点');
      },
      error: (err) => {
        alert('操作失败：' + (err.error || err.message));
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
      next: (res) => {
        this.applyUpdateResponse(res);
        this.showReturnModal = false;
        this.returnForm = { correction_note: '', remark: '' };
        alert('已退回补正，申请回到【探视申请登记 · 草稿】状态');
      },
      error: (err) => {
        alert('操作失败：' + (err.error || err.message));
      }
    });
  }

  archiveApplication(): void {
    if (!this.application) return;
    if (!this.application.handled_completed) {
      alert('归档前置约束未满足：该申请尚未由审核主管办理完成，无法归档');
      return;
    }
    if (!confirm(`确定要将申请 ${this.application.application_no} 归档吗？\n归档后不可修改。`)) return;

    this.applicationService.updateApplicationStatus(this.application.id, {
      status: 'archived',
      remark: '复核通过，已归档'
    }).subscribe({
      next: (res) => {
        this.applyUpdateResponse(res);
        alert('归档成功');
      },
      error: (err) => {
        alert('操作失败：' + (err.error || err.message));
      }
    });
  }

  applyUpdateResponse(res: UpdateStatusResponse): void {
    this.application = res.application;
    this.logs = res.logs;
    this.statistics = res.statistics;
    this.latestLog = res.latest_log;
  }
}
