import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, ActivatedRoute } from '@angular/router';
import { ApiService } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import {
  WorkOrder, WorkOrderUpdate, WorkOrderStatus, Priority, AbnormalType,
  OperationLog, Appeal, AppealCreate, AppealUpdate, AppealStatus,
  Role, User
} from '../../core/models';

@Component({
  selector: 'app-work-order-detail',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="work-order-detail" *ngIf="workOrder">
      <div class="page-header">
        <div class="header-left">
          <button class="btn btn-outline" (click)="goBack()">← 返回列表</button>
          <div>
            <h2 class="page-title">
              工单详情
              <span class="order-no-badge">{{ workOrder.order_no }}</span>
            </h2>
            <div class="status-bar">
              <span class="status-badge" [class]="'status-' + getStatusKey(workOrder.status)">
                {{ workOrder.status }}
              </span>
              <span class="priority-badge" [class]="'priority-' + getPriorityKey(workOrder.priority)">
                {{ workOrder.priority }}
              </span>
              <span class="abnormal-badge" [class]="'abnormal-' + getAbnormalKey(workOrder.abnormal_type)">
                {{ workOrder.abnormal_type }}
              </span>
            </div>
          </div>
        </div>
        <div class="header-right">
          <button
            *ngIf="showSubmitReview"
            class="btn btn-warning"
            (click)="submitForReview()"
            [disabled]="loading"
          >
            ⏫ 提交复核
          </button>
          <button
            *ngIf="showApproveButton"
            class="btn btn-success"
            (click)="openReviewModal(true)"
            [disabled]="loading"
          >
            ✅ 复核通过
          </button>
          <button
            *ngIf="showRejectButton"
            class="btn btn-danger"
            (click)="openReviewModal(false)"
            [disabled]="loading"
          >
            ❌ 退回补正
          </button>
          <button
            *ngIf="showEditButton"
            class="btn btn-primary"
            (click)="toggleEdit()"
            [disabled]="loading"
          >
            {{ isEditing ? '取消编辑' : '✏️ 编辑工单' }}
          </button>
        </div>
      </div>

      <div *ngIf="workOrder.abnormal_type !== AbnormalType.NORMAL && workOrder.abnormal_reason" class="abnormal-alert">
        <span class="alert-icon">⚠️</span>
        <div>
          <strong>异常提示：</strong>{{ workOrder.abnormal_type }}
          <p class="abnormal-reason">{{ workOrder.abnormal_reason }}</p>
        </div>
      </div>

      <div class="detail-grid">
        <div class="detail-main">
          <div class="detail-section" *ngIf="isEditing; else readOnlyInfo">
            <div class="edit-phase-section">
              <h3 class="section-title">📅 第一段：预约进厂（顾问可编辑）</h3>
              <div class="form-grid">
                <div class="form-group">
                  <label>车牌号</label>
                  <input type="text" [(ngModel)]="editForm.plate_number" class="form-input" />
                </div>
                <div class="form-group">
                  <label>车型</label>
                  <input type="text" [(ngModel)]="editForm.vehicle_model" class="form-input" />
                </div>
                <div class="form-group">
                  <label>客户姓名</label>
                  <input type="text" [(ngModel)]="editForm.customer_name" class="form-input" />
                </div>
                <div class="form-group">
                  <label>联系电话</label>
                  <input type="tel" [(ngModel)]="editForm.customer_phone" class="form-input" />
                </div>
                <div class="form-group">
                  <label>行驶里程</label>
                  <input type="number" [(ngModel)]="editForm.mileage" min="0" class="form-input" />
                </div>
                <div class="form-group">
                  <label>优先级</label>
                  <select [(ngModel)]="editForm.priority" class="form-select">
                    <option [value]="Priority.LOW">低</option>
                    <option [value]="Priority.MEDIUM">中</option>
                    <option [value]="Priority.HIGH">高</option>
                    <option [value]="Priority.URGENT">紧急</option>
                  </select>
                </div>
                <div class="form-group">
                  <label>预约进厂时间</label>
                  <input type="datetime-local" [(ngModel)]="appointmentTimeStr" (change)="onAppointmentTimeChange()" class="form-input" />
                </div>
                <div class="form-group">
                  <label>实际到店时间</label>
                  <input type="datetime-local" [(ngModel)]="actualArrivalTimeStr" (change)="onActualArrivalTimeChange()" class="form-input" />
                </div>
                <div class="form-group">
                  <label>截止时间</label>
                  <input type="datetime-local" [(ngModel)]="deadlineStr" (change)="onDeadlineChange()" class="form-input" />
                </div>
                <div class="form-group" *ngIf="isAdvisor">
                  <label>派工给技师</label>
                  <select [(ngModel)]="editForm.assigned_to_id" (change)="onAssignChange()" class="form-select">
                    <option [ngValue]="null">-- 请选择 --</option>
                    <option *ngFor="let t of technicians" [ngValue]="t.id">{{ t.full_name }}</option>
                  </select>
                </div>
                <div class="form-group full-width">
                  <label>故障描述</label>
                  <textarea [(ngModel)]="editForm.fault_description" rows="2" class="form-textarea"></textarea>
                </div>
              </div>
            </div>

            <div class="section-divider"></div>

            <div class="edit-phase-section" *ngIf="isTechnician || isAdvisor">
              <h4 class="subsection-title">🔧 第二段：工单派修（技师可核验）</h4>
              <div class="form-grid">
                <div class="form-group">
                  <label>派工时间</label>
                  <input type="datetime-local" [(ngModel)]="assignedTimeStr" (change)="onAssignedTimeChange()" class="form-input" [disabled]="!isAdvisor" />
                </div>
                <div class="form-group">
                  <label>维修开始时间</label>
                  <input type="datetime-local" [(ngModel)]="repairStartTime" (change)="updateRepairStartTime()" class="form-input" [disabled]="!isTechnician" />
                </div>
                <div class="form-group">
                  <label>维修结束时间</label>
                  <input type="datetime-local" [(ngModel)]="repairEndTime" (change)="updateRepairEndTime()" class="form-input" [disabled]="!isTechnician" />
                </div>
                <div class="form-group">
                  <label>工时（小时）</label>
                  <input type="number" [(ngModel)]="editForm.labor_hours" min="0" step="0.5" class="form-input" [disabled]="!isTechnician" />
                </div>
                <div class="form-group">
                  <label>异常类型</label>
                  <select [(ngModel)]="editForm.abnormal_type" (change)="onAbnormalTypeChange()" class="form-select" [disabled]="!isTechnician && !isManager">
                    <option [value]="AbnormalType.NORMAL">顺利办结</option>
                    <option [value]="AbnormalType.MATERIAL_SHORTAGE">缺料</option>
                    <option [value]="AbnormalType.OVERTIME">超时</option>
                    <option [value]="AbnormalType.RETURN_FOR_CORRECTION">退回补正</option>
                    <option [value]="AbnormalType.STATUS_CONFLICT">状态冲突</option>
                  </select>
                </div>
                <div class="form-group" *ngIf="editForm.abnormal_type !== AbnormalType.NORMAL">
                  <label>异常原因</label>
                  <input type="text" [(ngModel)]="editForm.abnormal_reason" class="form-input" />
                </div>
                <div class="form-group full-width">
                  <label>维修内容</label>
                  <textarea [(ngModel)]="editForm.repair_content" rows="3" class="form-textarea" placeholder="请详细填写维修内容和过程" [disabled]="!isTechnician"></textarea>
                </div>
                <div class="form-group full-width">
                  <label>使用配件</label>
                  <textarea [(ngModel)]="editForm.parts_used" rows="2" class="form-textarea" placeholder="请列出使用的配件名称和数量" [disabled]="!isTechnician"></textarea>
                </div>
                <div class="form-group full-width">
                  <label>维修证据 <span class="required">*</span></label>
                  <textarea [(ngModel)]="editForm.evidence" rows="2" class="form-textarea" placeholder="请上传或描述维修证据（照片、视频链接等）" [disabled]="!isTechnician"></textarea>
                </div>
              </div>
            </div>

            <div class="section-divider"></div>

            <div class="edit-phase-section" *ngIf="isManager || phase === 'delivery-edit'">
              <h4 class="subsection-title">📋 第三段：交车回访（经理可核验）</h4>
              <div class="form-grid">
                <div class="form-group">
                  <label>车辆交付时间</label>
                  <input type="datetime-local" [(ngModel)]="deliveryTimeStr" (change)="onDeliveryTimeChange()" class="form-input" />
                </div>
                <div class="form-group">
                  <label>交车回访时间</label>
                  <input type="datetime-local" [(ngModel)]="followUpTimeStr" (change)="onFollowUpTimeChange()" class="form-input" />
                </div>
                <div class="form-group full-width">
                  <label>复核意见</label>
                  <textarea [(ngModel)]="editForm.review_comment" rows="2" class="form-textarea" placeholder="请填写复核意见"></textarea>
                </div>
                <div class="form-group full-width">
                  <label>回访结果</label>
                  <textarea [(ngModel)]="editForm.follow_up_result" rows="2" class="form-textarea" placeholder="请填写客户回访结果"></textarea>
                </div>
              </div>
            </div>

            <div class="form-actions">
              <button class="btn btn-outline" (click)="cancelEdit()">取消</button>
              <button class="btn btn-primary" (click)="saveChanges()" [disabled]="saving">
                {{ saving ? '保存中...' : '💾 保存修改' }}
              </button>
            </div>
          </div>

          <ng-template #readOnlyInfo>
            <div class="phase-section" [class.phase-active]="phase === 'appointment'" *ngIf="phase === 'appointment' || phase === 'all'">
                <div class="phase-header">
                <div class="phase-title">
                  <span class="phase-icon">📅</span>
                  <span class="phase-name">第一段：预约进厂</span>
                  <span class="phase-badge" [class]="'status-' + getStatusKey(workOrder.status)">
                    {{ isAdvisor ? '可编辑' : '已登记' }}
                  </span>
                </div>
                <div class="phase-actions" *ngIf="isAdvisor && workOrder.status === WorkOrderStatus.DRAFT">
                  <button class="btn btn-sm btn-outline" (click)="setPhase('appointment-edit')">
                    ✏️ 编辑
                  </button>
                </div>
              </div>
            <div class="phase-body">
              <div class="info-grid">
                <div class="info-item">
                  <span class="info-label">车牌号</span>
                  <span class="info-value plate">{{ workOrder.plate_number }}</span>
                </div>
                <div class="info-item">
                  <span class="info-label">车型</span>
                  <span class="info-value">{{ workOrder.vehicle_model }}</span>
                </div>
                <div class="info-item">
                  <span class="info-label">客户姓名</span>
                  <span class="info-value">{{ workOrder.customer_name }}</span>
                </div>
                <div class="info-item">
                  <span class="info-label">联系电话</span>
                  <span class="info-value">{{ workOrder.customer_phone }}</span>
                </div>
                <div class="info-item">
                  <span class="info-label">行驶里程</span>
                  <span class="info-value">{{ workOrder.mileage || '-' }} km</span>
                </div>
                <div class="info-item">
                  <span class="info-label">预约时间</span>
                  <span class="info-value">{{ workOrder.appointment_time ? formatDateTime(workOrder.appointment_time) : '-' }}</span>
                </div>
                <div class="info-item">
                  <span class="info-label">实际到店</span>
                  <span class="info-value">{{ workOrder.actual_arrival_time ? formatDateTime(workOrder.actual_arrival_time) : '-' }}</span>
                </div>
                <div class="info-item">
                  <span class="info-label">截止时间</span>
                  <span class="info-value" [class.overdue]="isOverdue">{{ formatDateTime(workOrder.deadline) }}</span>
                </div>
                <div class="info-item">
                  <span class="info-label">服务顾问</span>
                  <span class="info-value">{{ workOrder.created_by?.full_name || '-' }}</span>
                </div>
                <div class="info-item">
                  <span class="info-label">维修技师</span>
                  <span class="info-value">{{ workOrder.assigned_to?.full_name || '-' }}</span>
                </div>
              </div>
              <div class="detail-group">
                <div class="detail-label">故障描述</div>
                <div class="detail-content">{{ workOrder.fault_description || '-' }}</div>
              </div>
            </div>
          </div>

          <div class="phase-section" [class.phase-active]="phase === 'repair'" *ngIf="phase === 'repair' || phase === 'all'">
            <div class="phase-header">
              <div class="phase-title">
                <span class="phase-icon">🔧</span>
                <span class="phase-name">第二段：工单派修</span>
                <span class="phase-badge" [class]="phaseRepairStatus">
                  {{ phaseRepairStatus }}
                </span>
              </div>
              <div class="phase-actions" *ngIf="isTechnician && workOrder.status === WorkOrderStatus.DRAFT && workOrder.assigned_to_id === currentUserId">
                <button class="btn btn-sm btn-primary" (click)="setPhase('repair-edit')">
                  ✏️ 核验编辑
                </button>
              </div>
            </div>
            <div class="phase-body">
              <div class="info-grid">
                <div class="info-item">
                  <span class="info-label">派工时间</span>
                  <span class="info-value">{{ workOrder.assigned_time ? formatDateTime(workOrder.assigned_time) : '-' }}</span>
                </div>
                <div class="info-item">
                  <span class="info-label">维修开始</span>
                  <span class="info-value">{{ workOrder.repair_start_time ? formatDateTime(workOrder.repair_start_time) : '-' }}</span>
                </div>
                <div class="info-item">
                  <span class="info-label">维修结束</span>
                  <span class="info-value">{{ workOrder.repair_end_time ? formatDateTime(workOrder.repair_end_time) : '-' }}</span>
                </div>
                <div class="info-item">
                  <span class="info-label">工时</span>
                  <span class="info-value">{{ workOrder.labor_hours ? workOrder.labor_hours + ' 小时' : '-' }}</span>
                </div>
              </div>
              <div class="detail-group" *ngIf="workOrder.repair_content">
                <div class="detail-label">维修内容</div>
                <div class="detail-content">{{ workOrder.repair_content }}</div>
              </div>
              <div class="detail-group" *ngIf="workOrder.parts_used">
                <div class="detail-label">使用配件</div>
                <div class="detail-content">{{ workOrder.parts_used }}</div>
              </div>
              <div class="detail-group" *ngIf="workOrder.evidence">
                <div class="detail-label">维修证据</div>
                <div class="detail-content evidence">{{ workOrder.evidence }}</div>
              </div>
              <div class="detail-group" *ngIf="!workOrder.repair_content">
                <div class="detail-label">维修状态</div>
                <div class="detail-content pending">暂未填写维修内容</div>
              </div>
            </div>
          </div>

          <div class="phase-section" [class.phase-active]="phase === 'delivery'" *ngIf="phase === 'delivery' || phase === 'all'">
            <div class="phase-header">
              <div class="phase-title">
                <span class="phase-icon">📋</span>
                <span class="phase-name">第三段：交车回访</span>
                <span class="phase-badge" [class]="phaseDeliveryStatus">
                  {{ phaseDeliveryStatus }}
                </span>
              </div>
              <div class="phase-actions" *ngIf="isManager && workOrder.status === WorkOrderStatus.PENDING_REVIEW">
                <button class="btn btn-sm btn-outline" (click)="setPhase('delivery-edit')">
                  ✏️ 编辑核验
                </button>
                <button class="btn btn-sm btn-success" (click)="openReviewModal(true)">
                  ✅ 复核通过
                </button>
                <button class="btn btn-sm btn-danger" (click)="openReviewModal(false)">
                  ❌ 退回补正
                </button>
              </div>
            </div>
            <div class="phase-body">
              <div class="info-grid">
                <div class="info-item">
                  <span class="info-label">车辆交付</span>
                  <span class="info-value">{{ workOrder.delivery_time ? formatDateTime(workOrder.delivery_time) : '-' }}</span>
                </div>
                <div class="info-item">
                  <span class="info-label">回访时间</span>
                  <span class="info-value">{{ workOrder.follow_up_time ? formatDateTime(workOrder.follow_up_time) : '-' }}</span>
                </div>
              </div>
              <div class="detail-group" *ngIf="workOrder.review_comment">
                <div class="detail-label">复核意见</div>
                <div class="detail-content">{{ workOrder.review_comment }}</div>
              </div>
              <div class="detail-group" *ngIf="workOrder.follow_up_result">
                <div class="detail-label">回访结果</div>
                <div class="detail-content">{{ workOrder.follow_up_result }}</div>
              </div>
              <div class="detail-group" *ngIf="!workOrder.review_comment && !workOrder.follow_up_result">
                <div class="detail-label">归档状态</div>
                <div class="detail-content pending">待售后经理复核归档</div>
              </div>
            </div>
          </div>

          <div *ngIf="isReturnedForCorrection" class="correction-banner">
            <span class="correction-icon">⚠️</span>
            <div class="correction-content">
              <strong>退回补正提示</strong>
              <p>{{ workOrder.abnormal_reason }}</p>
            </div>
            <button class="btn btn-warning" (click)="startCorrection()" *ngIf="canCorrect">
              📝 补正后提交
            </button>
          </div>
        </ng-template>
        </div>

        <div class="detail-side">
          <div class="side-section">
            <h3 class="section-title">⚖️ 异常申诉</h3>
            <button
              *ngIf="showAppealButton"
              class="btn btn-primary btn-block"
              (click)="openAppealModal()"
            >
              ➕ 提交申诉
            </button>

            <div class="appeal-list" *ngIf="appeals.length > 0">
              <div class="appeal-item" *ngFor="let appeal of appeals">
                <div class="appeal-header">
                  <span class="appeal-type" [class]="'type-' + getAbnormalKey(appeal.appeal_type)">
                    {{ appeal.appeal_type }}
                  </span>
                  <span class="appeal-status" [class]="'status-' + getAppealStatusKey(appeal.status)">
                    {{ appeal.status }}
                  </span>
                </div>
                <p class="appeal-reason">{{ appeal.reason }}</p>
                <div class="appeal-meta">
                  <span>申诉人：{{ appeal.user.full_name }}</span>
                  <span>{{ formatDateTime(appeal.created_at) }}</span>
                </div>
                <div *ngIf="appeal.handler_comment" class="appeal-comment">
                  <strong>处理意见：</strong>{{ appeal.handler_comment }}
                </div>
                <div *ngIf="appeal.correction_content" class="appeal-correction">
                  <strong>补正内容：</strong>{{ appeal.correction_content }}
                </div>
                <div class="appeal-actions" *ngIf="canHandleAppeal(appeal)">
                  <button
                    *ngIf="isManager && appeal.status === AppealStatus.SUBMITTED"
                    class="btn btn-sm btn-success"
                    (click)="handleAppeal(appeal.id, AppealStatus.ACCEPTED)"
                  >
                    受理
                  </button>
                  <button
                    *ngIf="isManager && appeal.status === AppealStatus.SUBMITTED"
                    class="btn btn-sm btn-warning"
                    (click)="openRejectModal(appeal.id)"
                  >
                    驳回补正
                  </button>
                  <button
                    *ngIf="isManager && (appeal.status === AppealStatus.ACCEPTED || appeal.status === AppealStatus.RESUBMITTED)"
                    class="btn btn-sm btn-success"
                    (click)="handleAppeal(appeal.id, AppealStatus.RESOLVED)"
                  >
                    办结
                  </button>
                  <button
                    *ngIf="!isManager && appeal.status === AppealStatus.REJECTED"
                    class="btn btn-sm btn-primary"
                    (click)="openResubmitModal(appeal)"
                  >
                    补正后再次提交
                  </button>
                </div>
              </div>
            </div>
            <p class="empty-text" *ngIf="appeals.length === 0">暂无申诉记录</p>
          </div>

          <div class="side-section">
            <h3 class="section-title">📝 操作记录</h3>
            <div class="operation-list" *ngIf="operationLogs.length > 0">
              <div class="operation-item" *ngFor="let log of operationLogs">
                <div class="operation-icon">
                  {{ getOperationIcon(log.action) }}
                </div>
                <div class="operation-content">
                  <div class="operation-action">{{ log.action }}</div>
                  <div class="operation-user">{{ log.user.full_name }}</div>
                  <div class="operation-details" *ngIf="log.details">{{ log.details }}</div>
                  <div class="operation-status" *ngIf="log.old_status || log.new_status">
                    <span *ngIf="log.old_status" class="old-status">{{ log.old_status }}</span>
                    <span *ngIf="log.old_status && log.new_status"> → </span>
                    <span *ngIf="log.new_status" class="new-status">{{ log.new_status }}</span>
                  </div>
                  <div class="operation-time">{{ formatDateTime(log.created_at) }}</div>
                </div>
              </div>
            </div>
            <p class="empty-text" *ngIf="operationLogs.length === 0">暂无操作记录</p>
          </div>
        </div>
      </div>

      <div class="modal" *ngIf="showReviewModal">
        <div class="modal-content">
          <h3>{{ reviewApproved ? '✅ 复核通过' : '❌ 退回补正' }}</h3>
          <p>请填写{{ reviewApproved ? '复核意见' : '退回原因' }}：</p>
          <textarea [(ngModel)]="reviewComment" rows="4" class="form-textarea" placeholder="请输入意见..."></textarea>
          <div class="modal-actions">
            <button class="btn btn-outline" (click)="closeReviewModal()">取消</button>
            <button
              class="btn"
              [class]="reviewApproved ? 'btn-success' : 'btn-danger'"
              (click)="confirmReview()"
              [disabled]="!reviewComment.trim()"
            >
              确认{{ reviewApproved ? '通过' : '退回' }}
            </button>
          </div>
        </div>
      </div>

      <div class="modal" *ngIf="showAppealModal">
        <div class="modal-content">
          <h3>⚖️ 提交异常申诉</h3>
          <div class="form-group">
            <label>异常类型</label>
            <select [(ngModel)]="newAppeal.appeal_type" class="form-select">
              <option [value]="AbnormalType.MATERIAL_SHORTAGE">缺料</option>
              <option [value]="AbnormalType.OVERTIME">超时</option>
              <option [value]="AbnormalType.RETURN_FOR_CORRECTION">退回补正</option>
              <option [value]="AbnormalType.STATUS_CONFLICT">状态冲突</option>
            </select>
          </div>
          <div class="form-group">
            <label>申诉理由</label>
            <textarea [(ngModel)]="newAppeal.reason" rows="4" class="form-textarea" placeholder="请详细描述申诉理由..."></textarea>
          </div>
          <div class="modal-actions">
            <button class="btn btn-outline" (click)="closeAppealModal()">取消</button>
            <button class="btn btn-primary" (click)="submitAppeal()" [disabled]="!newAppeal.reason.trim()">
              提交申诉
            </button>
          </div>
        </div>
      </div>

      <div class="modal" *ngIf="showRejectModal">
        <div class="modal-content">
          <h3>⚠️ 驳回补正</h3>
          <p>请填写需要补正的内容：</p>
          <textarea [(ngModel)]="rejectComment" rows="4" class="form-textarea" placeholder="请详细说明需要补正的内容..."></textarea>
          <div class="modal-actions">
            <button class="btn btn-outline" (click)="closeRejectModal()">取消</button>
            <button class="btn btn-warning" (click)="confirmReject()" [disabled]="!rejectComment.trim()">
              确认驳回
            </button>
          </div>
        </div>
      </div>

      <div class="modal" *ngIf="showResubmitModal">
        <div class="modal-content">
          <h3>📝 补正后再次提交</h3>
          <div class="form-group">
            <label>补正内容</label>
            <textarea [(ngModel)]="correctionContent" rows="4" class="form-textarea" placeholder="请填写补正的内容..."></textarea>
          </div>
          <div class="form-group">
            <label>补充说明（可选）</label>
            <textarea [(ngModel)]="resubmitReason" rows="2" class="form-textarea" placeholder="补充说明..."></textarea>
          </div>
          <div class="modal-actions">
            <button class="btn btn-outline" (click)="closeResubmitModal()">取消</button>
            <button class="btn btn-primary" (click)="confirmResubmit()" [disabled]="!correctionContent.trim()">
              再次提交
            </button>
          </div>
        </div>
      </div>

      <div *ngIf="toastMessage" class="toast" [class.toast-success]="toastType === 'success'" [class.toast-error]="toastType === 'error'">
        {{ toastMessage }}
      </div>
    </div>
  `,
  styles: [`
    .work-order-detail { max-width: 1600px; margin: 0 auto; }
    .page-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 20px; flex-wrap: wrap; gap: 16px; }
    .header-left { display: flex; align-items: center; gap: 16px; }
    .page-title { font-size: 22px; color: #1e293b; margin: 0 0 8px 0; display: flex; align-items: center; gap: 12px; }
    .order-no-badge { font-family: 'SF Mono', Monaco, monospace; background: #3b82f6; color: white; padding: 4px 12px; border-radius: 6px; font-size: 14px; font-weight: 500; }
    .status-bar { display: flex; gap: 8px; flex-wrap: wrap; }
    .status-badge, .priority-badge, .abnormal-badge { padding: 4px 12px; border-radius: 20px; font-size: 12px; font-weight: 500; }
    .status-草稿 { background: #fef3c7; color: #92400e; }
    .status-待复核 { background: #ede9fe; color: #6d28d9; }
    .status-已归档 { background: #dcfce7; color: #15803d; }
    .priority-低 { background: #dcfce7; color: #15803d; }
    .priority-中 { background: #dbeafe; color: #1d4ed8; }
    .priority-高 { background: #fed7aa; color: #c2410c; }
    .priority-紧急 { background: #fee2e2; color: #b91c1c; }
    .abnormal-顺利办结 { background: #dcfce7; color: #15803d; }
    .abnormal-缺料 { background: #fef3c7; color: #92400e; }
    .abnormal-超时 { background: #fee2e2; color: #b91c1c; }
    .abnormal-退回补正 { background: #ede9fe; color: #6d28d9; }
    .abnormal-状态冲突 { background: #fce7f3; color: #be185d; }
    .type-缺料 { background: #fef3c7; color: #92400e; }
    .type-超时 { background: #fee2e2; color: #b91c1c; }
    .type-退回补正 { background: #ede9fe; color: #6d28d9; }
    .type-状态冲突 { background: #fce7f3; color: #be185d; }
    .status-提交 { background: #dbeafe; color: #1d4ed8; }
    .status-受理 { background: #fef3c7; color: #92400e; }
    .status-驳回补正 { background: #fee2e2; color: #b91c1c; }
    .status-再次提交 { background: #ede9fe; color: #6d28d9; }
    .status-已解决 { background: #dcfce7; color: #15803d; }
    .btn { padding: 10px 20px; border-radius: 8px; font-size: 14px; font-weight: 500; cursor: pointer; border: none; transition: all 0.2s; }
    .btn-sm { padding: 6px 12px; font-size: 12px; }
    .btn-block { width: 100%; }
    .btn-primary { background: linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%); color: white; }
    .btn-primary:hover:not(:disabled) { transform: translateY(-1px); box-shadow: 0 4px 12px rgba(37,99,235,0.4); }
    .btn-primary:disabled { opacity: 0.6; cursor: not-allowed; }
    .btn-outline { background: white; color: #64748b; border: 1px solid #cbd5e1; }
    .btn-outline:hover { border-color: #3b82f6; color: #3b82f6; }
    .btn-success { background: #10b981; color: white; }
    .btn-success:hover:not(:disabled) { background: #059669; }
    .btn-danger { background: #ef4444; color: white; }
    .btn-danger:hover:not(:disabled) { background: #dc2626; }
    .btn-warning { background: #f59e0b; color: white; }
    .btn-warning:hover:not(:disabled) { background: #d97706; }
    .header-right { display: flex; gap: 8px; flex-wrap: wrap; }
    .abnormal-alert { display: flex; gap: 12px; background: #fef3c7; border: 1px solid #fcd34d; color: #92400e; padding: 16px; border-radius: 8px; margin-bottom: 20px; }
    .abnormal-alert .alert-icon { font-size: 24px; }
    .abnormal-reason { margin: 4px 0 0 0; font-size: 13px; }
    .detail-grid { display: grid; grid-template-columns: 1fr 400px; gap: 20px; }
    @media (max-width: 1200px) { .detail-grid { grid-template-columns: 1fr; } }
    .detail-section, .side-section { background: white; border-radius: 12px; padding: 24px; margin-bottom: 20px; box-shadow: 0 1px 3px rgba(0,0,0,0.1); }
    .section-title { font-size: 16px; color: #1e293b; margin: 0 0 20px 0; font-weight: 600; }
    .subsection-title { grid-column: 1 / -1; font-size: 14px; color: #334155; margin: 0 0 8px 0; font-weight: 600; }
    .info-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 16px; }
    .info-item { display: flex; flex-direction: column; gap: 4px; }
    .info-label { font-size: 12px; color: #64748b; }
    .info-value { font-size: 14px; color: #1e293b; font-weight: 500; }
    .info-value.plate { background: #fef3c7; color: #92400e; padding: 2px 8px; border-radius: 4px; display: inline-block; }
    .info-value.overdue { color: #dc2626; }
    .timeline { position: relative; padding-left: 8px; }
    .timeline-item { display: flex; gap: 12px; padding: 12px 0; position: relative; }
    .timeline-item:not(:last-child):before { content: ''; position: absolute; left: 15px; top: 44px; width: 2px; height: calc(100% - 24px); background: #e2e8f0; }
    .timeline-icon { width: 32px; height: 32px; border-radius: 50%; background: #f1f5f9; display: flex; align-items: center; justify-content: center; font-size: 14px; flex-shrink: 0; }
    .timeline-content { flex: 1; padding-top: 4px; }
    .timeline-title { font-size: 13px; font-weight: 500; color: #1e293b; }
    .timeline-time { font-size: 12px; color: #64748b; margin-top: 2px; }
    .detail-group { margin-bottom: 16px; }
    .detail-label { font-size: 12px; color: #64748b; margin-bottom: 4px; }
    .detail-content { font-size: 14px; color: #334155; line-height: 1.6; }
    .detail-content.evidence { background: #f8fafc; padding: 12px; border-radius: 6px; border-left: 3px solid #3b82f6; }
    .section-divider { height: 1px; background: #e2e8f0; margin: 24px 0; }
    .form-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 16px; }
    .form-group.full-width { grid-column: 1 / -1; }
    .form-group { display: flex; flex-direction: column; gap: 6px; }
    .form-group label { font-size: 13px; color: #334155; font-weight: 500; }
    .required { color: #dc2626; }
    .form-input, .form-select, .form-textarea {
      padding: 10px 14px;
      border: 1px solid #cbd5e1;
      border-radius: 6px;
      font-size: 14px;
      font-family: inherit;
      transition: all 0.2s;
    }
    .form-input:focus, .form-select:focus, .form-textarea:focus {
      outline: none;
      border-color: #3b82f6;
      box-shadow: 0 0 0 3px rgba(59,130,246,0.1);
    }
    .form-textarea { resize: vertical; }
    .form-actions { display: flex; justify-content: flex-end; gap: 12px; margin-top: 24px; padding-top: 24px; border-top: 1px solid #e2e8f0; }
    .appeal-list { display: flex; flex-direction: column; gap: 16px; margin-top: 16px; }
    .appeal-item { border: 1px solid #e2e8f0; border-radius: 8px; padding: 16px; }
    .appeal-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px; }
    .appeal-type, .appeal-status { padding: 2px 8px; border-radius: 10px; font-size: 11px; font-weight: 500; }
    .appeal-reason { font-size: 13px; color: #334155; margin: 8px 0; line-height: 1.5; }
    .appeal-meta { display: flex; justify-content: space-between; font-size: 11px; color: #64748b; }
    .appeal-comment, .appeal-correction { margin-top: 8px; padding: 8px; background: #f8fafc; border-radius: 4px; font-size: 12px; color: #475569; }
    .appeal-actions { display: flex; gap: 8px; margin-top: 12px; }
    .operation-list { display: flex; flex-direction: column; gap: 16px; max-height: 600px; overflow-y: auto; }
    .operation-item { display: flex; gap: 12px; }
    .operation-icon { width: 36px; height: 36px; border-radius: 50%; background: #eff6ff; color: #2563eb; display: flex; align-items: center; justify-content: center; font-size: 16px; flex-shrink: 0; }
    .operation-content { flex: 1; }
    .operation-action { font-size: 13px; font-weight: 600; color: #1e293b; }
    .operation-user { font-size: 11px; color: #64748b; }
    .operation-details { font-size: 12px; color: #475569; margin-top: 4px; line-height: 1.4; }
    .operation-status { font-size: 12px; color: #64748b; margin-top: 4px; }
    .operation-status .old-status { color: #f59e0b; }
    .operation-status .new-status { color: #10b981; }
    .operation-time { font-size: 11px; color: #94a3b8; margin-top: 4px; }
    .empty-text { text-align: center; padding: 24px 0; color: #94a3b8; font-size: 13px; }
    .overdue { color: #dc2626; }
    .modal { position: fixed; top: 0; left: 0; right: 0; bottom: 0; background: rgba(0,0,0,0.5); display: flex; align-items: center; justify-content: center; z-index: 1000; padding: 20px; }
    .modal-content { background: white; border-radius: 12px; padding: 28px; max-width: 500px; width: 100%; box-shadow: 0 20px 60px rgba(0,0,0,0.3); }
    .modal-content h3 { margin: 0 0 16px 0; color: #1e293b; font-size: 18px; }
    .modal-content p { color: #64748b; margin: 0 0 16px 0; font-size: 14px; }
    .modal-actions { display: flex; justify-content: flex-end; gap: 12px; margin-top: 24px; }
    .toast { position: fixed; top: 20px; right: 20px; padding: 14px 24px; border-radius: 8px; color: white; font-size: 14px; font-weight: 500; z-index: 2000; animation: slideIn 0.3s ease; }
    .toast-success { background: #10b981; }
    .toast-error { background: #ef4444; }
    @keyframes slideIn { from { transform: translateX(100%); opacity: 0; } to { transform: translateX(0); opacity: 1; } }
    .phase-section { background: white; border-radius: 12px; margin-bottom: 16px; overflow: hidden; box-shadow: 0 1px 3px rgba(0,0,0,0.1); transition: box-shadow 0.2s, border-color 0.2s; border: 2px solid transparent; }
    .phase-section.phase-active { border-color: #3b82f6; box-shadow: 0 4px 12px rgba(59,130,246,0.2); }
    .phase-header { display: flex; justify-content: space-between; align-items: center; padding: 16px 20px; background: linear-gradient(135deg, #f8fafc 0%, #f1f5f9 100%); border-bottom: 1px solid #e2e8f0; }
    .phase-title { display: flex; align-items: center; gap: 10px; }
    .phase-icon { font-size: 20px; }
    .phase-name { font-size: 16px; font-weight: 600; color: #1e293b; }
    .phase-badge { padding: 4px 12px; border-radius: 20px; font-size: 12px; font-weight: 500; background: #e2e8f0; color: #475569; }
    .phase-badge.status-草稿 { background: #dbeafe; color: #1d4ed8; }
    .phase-badge.status-待复核 { background: #fef3c7; color: #92400e; }
    .phase-badge.status-已归档 { background: #dcfce7; color: #15803d; }
    .phase-actions { display: flex; gap: 8px; }
    .phase-body { padding: 20px; }
    .correction-banner { display: flex; align-items: center; gap: 16px; padding: 16px 20px; background: linear-gradient(135deg, #fef3c7 0%, #fde68a 100%); border-radius: 12px; margin-bottom: 16px; }
    .correction-icon { font-size: 24px; }
    .correction-content { flex: 1; }
    .correction-content strong { display: block; color: #92400e; font-size: 14px; margin-bottom: 4px; }
    .correction-content p { margin: 0; color: #78350f; font-size: 13px; }
    .edit-phase-section { margin-bottom: 24px; }
    .edit-phase-section .section-title { padding-bottom: 12px; border-bottom: 2px solid #eff6ff; margin-bottom: 16px; }
    .edit-phase-section .subsection-title { padding: 8px 12px; background: #f8fafc; border-left: 4px solid #3b82f6; border-radius: 0 6px 6px 0; margin-bottom: 16px; }
    .form-input:disabled, .form-select:disabled, .form-textarea:disabled { background: #f8fafc; color: #64748b; cursor: not-allowed; }
    .pending { color: #94a3b8; font-style: italic; }
    .evidence { background: #f8fafc; padding: 12px; border-radius: 6px; border-left: 3px solid #3b82f6; }
  `]
})
export class WorkOrderDetailComponent implements OnInit {
  WorkOrderStatus = WorkOrderStatus;
  Priority = Priority;
  AbnormalType = AbnormalType;
  AppealStatus = AppealStatus;

  workOrder: WorkOrder | null = null;
  operationLogs: OperationLog[] = [];
  appeals: Appeal[] = [];
  technicians: User[] = [];

  isEditing = false;
  loading = false;
  saving = false;

  editForm: WorkOrderUpdate = {};
  repairStartTime = '';
  repairEndTime = '';
  appointmentTimeStr = '';
  actualArrivalTimeStr = '';
  assignedTimeStr = '';
  deliveryTimeStr = '';
  followUpTimeStr = '';
  deadlineStr = '';

  showReviewModal = false;
  reviewApproved = false;
  reviewComment = '';

  showAppealModal = false;
  newAppeal: AppealCreate = {
    work_order_id: 0,
    appeal_type: AbnormalType.OVERTIME,
    reason: ''
  };

  showRejectModal = false;
  rejectAppealId = 0;
  rejectComment = '';

  showResubmitModal = false;
  resubmitAppeal: Appeal | null = null;
  correctionContent = '';
  resubmitReason = '';

  toastMessage = '';
  toastType: 'success' | 'error' = 'success';

  phase: 'all' | 'appointment' | 'appointment-edit' | 'repair' | 'repair-edit' | 'delivery' | 'delivery-edit' = 'all';

  get currentUserId() {
    return this.authService.currentUser?.id;
  }

  get phaseRepairStatus(): string {
    if (!this.workOrder) return '待派修';
    if (this.workOrder.repair_end_time) return '已完成';
    if (this.workOrder.repair_start_time) return '维修中';
    if (this.workOrder.assigned_time) return '已派修';
    return '待派修';
  }

  get phaseDeliveryStatus(): string {
    if (!this.workOrder) return '待办理';
    if (this.workOrder.status === WorkOrderStatus.ARCHIVED) return '已归档';
    if (this.workOrder.status === WorkOrderStatus.PENDING_REVIEW) return '待复核';
    if (this.workOrder.abnormal_type === AbnormalType.RETURN_FOR_CORRECTION) return '退回补正';
    return '待办理';
  }

  get isReturnedForCorrection(): boolean {
    if (!this.workOrder) return false;
    return this.workOrder.abnormal_type === AbnormalType.RETURN_FOR_CORRECTION;
  }

  get canCorrect(): boolean {
    if (!this.workOrder) return false;
    if (this.workOrder.status !== WorkOrderStatus.DRAFT) return false;
    if (this.isReturnedForCorrection && this.isTechnician && this.workOrder.assigned_to_id === this.currentUserId) {
      return true;
    }
    if (this.isReturnedForCorrection && this.isAdvisor && this.workOrder.created_by_id === this.currentUserId) {
      return true;
    }
    return false;
  }

  get isAdvisor() {
    return this.authService.currentUser?.role === Role.SERVICE_ADVISOR;
  }

  get isTechnician() {
    return this.authService.currentUser?.role === Role.TECHNICIAN;
  }

  get isManager() {
    return this.authService.currentUser?.role === Role.SERVICE_MANAGER;
  }

  get isOverdue() {
    if (!this.workOrder || this.workOrder.status === WorkOrderStatus.ARCHIVED) return false;
    return new Date(this.workOrder.deadline) < new Date();
  }

  get showSubmitReview() {
    return this.isTechnician &&
           this.workOrder?.status === WorkOrderStatus.DRAFT &&
           this.workOrder?.assigned_to_id === this.authService.currentUser?.id;
  }

  get showApproveButton() {
    return this.isManager && this.workOrder?.status === WorkOrderStatus.PENDING_REVIEW;
  }

  get showRejectButton() {
    return this.isManager && this.workOrder?.status === WorkOrderStatus.PENDING_REVIEW;
  }

  get showEditButton() {
    if (!this.workOrder) return false;
    if (this.isManager) return false;
    if (this.workOrder.status === WorkOrderStatus.ARCHIVED) return false;
    if (this.isAdvisor && this.workOrder.created_by_id === this.authService.currentUser?.id) {
      return this.workOrder.status === WorkOrderStatus.DRAFT;
    }
    if (this.isTechnician && this.workOrder.assigned_to_id === this.authService.currentUser?.id) {
      return this.workOrder.status === WorkOrderStatus.DRAFT;
    }
    return false;
  }

  get showAppealButton() {
    if (!this.workOrder || !this.authService.currentUser) return false;
    if (this.isManager) return false;
    if (this.workOrder.abnormal_type === AbnormalType.NORMAL) return false;
    return true;
  }

  constructor(
    private apiService: ApiService,
    private authService: AuthService,
    private router: Router,
    private route: ActivatedRoute
  ) {}

  ngOnInit() {
    const id = Number(this.route.snapshot.paramMap.get('id'));
    if (id) {
      this.newAppeal.work_order_id = id;
      this.loadData(id);
    }
    this.loadTechnicians();
  }

  loadTechnicians() {
    this.apiService.getUsers(Role.TECHNICIAN).subscribe({
      next: (users) => {
        this.technicians = users;
      }
    });
  }

  loadData(id: number) {
    this.loading = true;
    this.apiService.getWorkOrder(id).subscribe({
      next: (order) => {
        this.workOrder = order;
        this.loading = false;
      },
      error: () => {
        this.loading = false;
        this.showToast('工单不存在或无权限查看', 'error');
        this.router.navigate(['/work-orders']);
      }
    });
    this.loadLogs(id);
    this.loadAppeals(id);
  }

  loadLogs(id: number) {
    this.apiService.getWorkOrderLogs(id).subscribe({
      next: (logs) => {
        this.operationLogs = logs;
      }
    });
  }

  loadAppeals(id: number) {
    this.apiService.getAppeals({ work_order_id: id }).subscribe({
      next: (appeals) => {
        this.appeals = appeals;
      }
    });
  }

  toggleEdit() {
    if (this.isEditing) {
      this.cancelEdit();
    } else {
      this.startEdit();
    }
  }

  startEdit() {
    if (!this.workOrder) return;
    this.editForm = {
      plate_number: this.workOrder.plate_number,
      vehicle_model: this.workOrder.vehicle_model,
      customer_name: this.workOrder.customer_name,
      customer_phone: this.workOrder.customer_phone,
      priority: this.workOrder.priority,
      abnormal_type: this.workOrder.abnormal_type,
      abnormal_reason: this.workOrder.abnormal_reason,
      mileage: this.workOrder.mileage,
      fault_description: this.workOrder.fault_description,
      repair_content: this.workOrder.repair_content,
      parts_used: this.workOrder.parts_used,
      labor_hours: this.workOrder.labor_hours,
      evidence: this.workOrder.evidence,
      review_comment: this.workOrder.review_comment,
      follow_up_result: this.workOrder.follow_up_result,
      assigned_to_id: this.workOrder.assigned_to_id
    };
    if (this.workOrder.repair_start_time) {
      this.repairStartTime = this.formatDateTimeLocal(new Date(this.workOrder.repair_start_time));
    }
    if (this.workOrder.repair_end_time) {
      this.repairEndTime = this.formatDateTimeLocal(new Date(this.workOrder.repair_end_time));
    }
    if (this.workOrder.appointment_time) {
      this.appointmentTimeStr = this.formatDateTimeLocal(new Date(this.workOrder.appointment_time));
    }
    if (this.workOrder.actual_arrival_time) {
      this.actualArrivalTimeStr = this.formatDateTimeLocal(new Date(this.workOrder.actual_arrival_time));
    }
    if (this.workOrder.assigned_time) {
      this.assignedTimeStr = this.formatDateTimeLocal(new Date(this.workOrder.assigned_time));
    }
    if (this.workOrder.delivery_time) {
      this.deliveryTimeStr = this.formatDateTimeLocal(new Date(this.workOrder.delivery_time));
    }
    if (this.workOrder.follow_up_time) {
      this.followUpTimeStr = this.formatDateTimeLocal(new Date(this.workOrder.follow_up_time));
    }
    if (this.workOrder.deadline) {
      this.deadlineStr = this.formatDateTimeLocal(new Date(this.workOrder.deadline));
    }
    this.isEditing = true;
  }

  cancelEdit() {
    this.isEditing = false;
    this.editForm = {};
    if (this.phase.includes('-edit')) {
      this.phase = this.phase.replace('-edit', '') as any;
    }
  }

  setPhase(phase: string) {
    this.phase = phase as any;
    if (phase.includes('-edit')) {
      this.startEdit();
    }
  }

  startCorrection() {
    this.startEdit();
    this.phase = 'all';
    this.showToast('请补充完善相关信息后提交复核', 'success');
  }

  onAbnormalTypeChange() {
    if (this.editForm.abnormal_type === AbnormalType.NORMAL) {
      this.editForm.abnormal_reason = undefined;
    }
  }

  onAppointmentTimeChange() {
    if (this.appointmentTimeStr) {
      this.editForm.appointment_time = new Date(this.appointmentTimeStr);
    }
  }

  onActualArrivalTimeChange() {
    if (this.actualArrivalTimeStr) {
      this.editForm.actual_arrival_time = new Date(this.actualArrivalTimeStr);
    }
  }

  onAssignedTimeChange() {
    if (this.assignedTimeStr) {
      this.editForm.assigned_time = new Date(this.assignedTimeStr);
    }
  }

  onDeliveryTimeChange() {
    if (this.deliveryTimeStr) {
      this.editForm.delivery_time = new Date(this.deliveryTimeStr);
    }
  }

  onFollowUpTimeChange() {
    if (this.followUpTimeStr) {
      this.editForm.follow_up_time = new Date(this.followUpTimeStr);
    }
  }

  onDeadlineChange() {
    if (this.deadlineStr) {
      this.editForm.deadline = new Date(this.deadlineStr);
    }
  }

  onAssignChange() {
    if (this.editForm.assigned_to_id) {
      this.editForm.assigned_time = new Date();
      this.assignedTimeStr = this.formatDateTimeLocal(this.editForm.assigned_time);
    }
  }

  updateRepairStartTime() {
    if (this.repairStartTime) {
      this.editForm.repair_start_time = new Date(this.repairStartTime);
    }
  }

  updateRepairEndTime() {
    if (this.repairEndTime) {
      this.editForm.repair_end_time = new Date(this.repairEndTime);
    }
  }

  formatDateTimeLocal(date: Date): string {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    const hours = String(date.getHours()).padStart(2, '0');
    const minutes = String(date.getMinutes()).padStart(2, '0');
    return `${year}-${month}-${day}T${hours}:${minutes}`;
  }

  saveChanges() {
    if (!this.workOrder) return;
    this.saving = true;

    this.apiService.updateWorkOrder(this.workOrder.id, this.editForm).subscribe({
      next: (order) => {
        this.workOrder = order;
        this.isEditing = false;
        this.saving = false;
        this.showToast('保存成功', 'success');
        this.loadLogs(order.id);
      },
      error: (err) => {
        this.saving = false;
        this.showToast(err.message || '保存失败', 'error');
      }
    });
  }

  submitForReview() {
    if (!this.workOrder) return;
    if (!this.workOrder.repair_content || !this.workOrder.evidence) {
      this.showToast('请先填写维修内容和维修证据', 'error');
      return;
    }

    this.loading = true;
    this.apiService.submitForReview(this.workOrder.id).subscribe({
      next: (order) => {
        this.workOrder = order;
        this.loading = false;
        this.showToast('已提交复核', 'success');
        this.loadLogs(order.id);
      },
      error: (err) => {
        this.loading = false;
        this.showToast(err.message || '提交失败', 'error');
      }
    });
  }

  openReviewModal(approved: boolean) {
    this.reviewApproved = approved;
    this.reviewComment = '';
    this.showReviewModal = true;
  }

  closeReviewModal() {
    this.showReviewModal = false;
    this.reviewComment = '';
  }

  confirmReview() {
    if (!this.workOrder) return;
    this.loading = true;
    this.apiService.reviewWorkOrder(this.workOrder.id, {
      approved: this.reviewApproved,
      review_comment: this.reviewComment
    }).subscribe({
      next: (order) => {
        this.workOrder = order;
        this.closeReviewModal();
        this.loading = false;
        this.showToast(
          this.reviewApproved ? '复核通过，工单已归档' : '已退回补正',
          'success'
        );
        this.loadLogs(order.id);
      },
      error: (err) => {
        this.loading = false;
        this.showToast(err.message || '操作失败', 'error');
      }
    });
  }

  openAppealModal() {
    this.newAppeal = {
      work_order_id: this.workOrder?.id || 0,
      appeal_type: AbnormalType.OVERTIME,
      reason: ''
    };
    this.showAppealModal = true;
  }

  closeAppealModal() {
    this.showAppealModal = false;
    this.newAppeal.reason = '';
  }

  submitAppeal() {
    this.loading = true;
    this.apiService.createAppeal(this.newAppeal).subscribe({
      next: () => {
        this.closeAppealModal();
        this.loading = false;
        this.showToast('申诉已提交', 'success');
        if (this.workOrder) {
          this.loadData(this.workOrder.id);
        }
      },
      error: (err) => {
        this.loading = false;
        this.showToast(err.message || '提交失败', 'error');
      }
    });
  }

  canHandleAppeal(appeal: Appeal): boolean {
    if (this.isManager) {
      return [AppealStatus.SUBMITTED, AppealStatus.ACCEPTED, AppealStatus.RESUBMITTED].includes(appeal.status);
    }
    if ((appeal.user_id ?? appeal.user?.id) === this.authService.currentUser?.id) {
      return appeal.status === AppealStatus.REJECTED;
    }
    return false;
  }

  openRejectModal(appealId: number) {
    this.rejectAppealId = appealId;
    this.rejectComment = '';
    this.showRejectModal = true;
  }

  closeRejectModal() {
    this.showRejectModal = false;
    this.rejectAppealId = 0;
    this.rejectComment = '';
  }

  confirmReject() {
    this.loading = true;
    const update: AppealUpdate = {
      status: AppealStatus.REJECTED,
      handler_comment: this.rejectComment
    };
    this.apiService.updateAppeal(this.rejectAppealId, update).subscribe({
      next: () => {
        this.closeRejectModal();
        this.loading = false;
        this.showToast('已驳回，需补正', 'success');
        if (this.workOrder) {
          this.loadData(this.workOrder.id);
        }
      },
      error: (err) => {
        this.loading = false;
        this.showToast(err.message || '操作失败', 'error');
      }
    });
  }

  openResubmitModal(appeal: Appeal) {
    this.resubmitAppeal = appeal;
    this.correctionContent = '';
    this.resubmitReason = '';
    this.showResubmitModal = true;
  }

  closeResubmitModal() {
    this.showResubmitModal = false;
    this.resubmitAppeal = null;
    this.correctionContent = '';
    this.resubmitReason = '';
  }

  confirmResubmit() {
    if (!this.resubmitAppeal) return;
    this.loading = true;
    const update: AppealUpdate = {
      correction_content: this.correctionContent
    };
    if (this.resubmitReason) {
      update.reason = this.resubmitReason;
    }
    this.apiService.updateAppeal(this.resubmitAppeal.id, update).subscribe({
      next: () => {
        this.closeResubmitModal();
        this.loading = false;
        this.showToast('已再次提交申诉', 'success');
        if (this.workOrder) {
          this.loadData(this.workOrder.id);
        }
      },
      error: (err) => {
        this.loading = false;
        this.showToast(err.message || '操作失败', 'error');
      }
    });
  }

  handleAppeal(appealId: number, status: AppealStatus) {
    this.loading = true;
    const update: AppealUpdate = { status };
    if (status === AppealStatus.ACCEPTED) {
      update.handler_comment = '已受理，正在核实';
    } else if (status === AppealStatus.RESOLVED) {
      update.handler_comment = '申诉已解决';
    }
    this.apiService.updateAppeal(appealId, update).subscribe({
      next: () => {
        this.loading = false;
        const msg = status === AppealStatus.ACCEPTED ? '已受理申诉' : '申诉已办结';
        this.showToast(msg, 'success');
        if (this.workOrder) {
          this.loadData(this.workOrder.id);
        }
      },
      error: (err) => {
        this.loading = false;
        this.showToast(err.message || '操作失败', 'error');
      }
    });
  }

  formatDateTime(date: Date | string): string {
    const d = new Date(date);
    return d.toLocaleString('zh-CN', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  getStatusKey(status: WorkOrderStatus): string {
    return status as string;
  }

  getPriorityKey(priority: Priority): string {
    return priority as string;
  }

  getAbnormalKey(type: AbnormalType): string {
    return type as string;
  }

  getAppealStatusKey(status: AppealStatus): string {
    return status as string;
  }

  getOperationIcon(action: string): string {
    const icons: Record<string, string> = {
      '创建工单': '➕',
      '开始维修': '🔧',
      '完成维修': '✅',
      '提交复核': '⏫',
      '复核通过': '✔️',
      '退回补正': '↩️',
      '更新工单': '✏️',
      '提交申诉': '⚖️',
      '受理申诉': '📋',
      '驳回申诉': '❌',
      '再次提交': '📝',
      '申诉办结': '✅'
    };
    return icons[action] || '📌';
  }

  showToast(message: string, type: 'success' | 'error') {
    this.toastMessage = message;
    this.toastType = type;
    setTimeout(() => {
      this.toastMessage = '';
    }, 3000);
  }

  goBack() {
    this.router.navigate(['/work-orders']);
  }
}