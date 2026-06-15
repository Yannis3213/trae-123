import { Component, OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { OrderService } from '../../services/order.service';
import { AuthService } from '../../services/auth.service';
import { EquipmentOrder, EquipmentItem } from '../../models';

@Component({
  selector: 'app-order-detail',
  template: `
    <div class="detail-container" *ngIf="order">
      <div class="detail-header">
        <div class="header-left">
          <button class="back-btn" (click)="goBack()">← 返回</button>
          <h2>
            {{ order.title }}
            <span class="order-no-badge">{{ order.order_no }}</span>
            <span class="status-badge" [ngClass]="'status-' + order.status">
              {{ order.statusName }}
            </span>
          </h2>
        </div>
        <div class="header-right">
          <span class="version-info">版本: v{{ order.version }}</span>
        </div>
      </div>

      <div class="detail-content">
        <div class="main-column">
          <div class="card">
            <div class="card-header">
              <h3>📝 基本信息</h3>
            </div>
            <div class="card-body">
              <div class="info-grid">
                <div class="info-item">
                  <label>申请人</label>
                  <span>{{ order.applicant }}</span>
                </div>
                <div class="info-item">
                  <label>申请部门</label>
                  <span>{{ order.applicant_dept || '-' }}</span>
                </div>
                <div class="info-item">
                  <label>联系电话</label>
                  <span>{{ order.applicant_phone || '-' }}</span>
                </div>
                <div class="info-item">
                  <label>使用场馆</label>
                  <span>{{ order.venue }}</span>
                </div>
                <div class="info-item">
                  <label>借用日期</label>
                  <span>{{ order.borrow_date }}</span>
                </div>
                <div class="info-item">
                  <label>预计归还</label>
                  <span>{{ order.return_date || '-' }}</span>
                </div>
                <div class="info-item">
                  <label>截止时间</label>
                  <span [class.overdue]="isOverdue">
                    {{ order.deadline ? (order.deadline | slice:0:16) : '-' }}
                    <span *ngIf="isOverdue" class="overdue-tag">已逾期</span>
                  </span>
                </div>
                <div class="info-item">
                  <label>优先级</label>
                  <span class="priority-badge" [ngClass]="'priority-' + order.priority">
                    {{ getPriorityName(order.priority) }}
                  </span>
                </div>
                <div class="info-item full-width">
                  <label>借用用途</label>
                  <span>{{ order.borrow_purpose || '-' }}</span>
                </div>
              </div>
            </div>
          </div>

          <div class="card" *ngIf="isEditMode || order.items?.length">
            <div class="card-header">
              <h3>🏋️ 器材明细</h3>
              <button 
                *ngIf="isEditMode" 
                class="btn btn-small btn-primary"
                (click)="addItem()"
              >+ 添加器材</button>
            </div>
            <div class="card-body">
              <table class="items-table">
                <thead>
                  <tr>
                    <th>器材名称</th>
                    <th>器材编码</th>
                    <th>规格型号</th>
                    <th>数量</th>
                    <th>单位</th>
                    <th>单价(元)</th>
                    <th>总价(元)</th>
                    <th>借用时状态</th>
                    <th *ngIf="showReturnColumn">归还时状态</th>
                    <th *ngIf="isEditMode">操作</th>
                  </tr>
                </thead>
                <tbody>
                  <tr *ngFor="let item of editItems; let i = index">
                    <td>
                      <input 
                        *ngIf="isEditMode" 
                        [(ngModel)]="item.equipment_name" 
                        class="table-input"
                      >
                      <span *ngIf="!isEditMode">{{ item.equipment_name }}</span>
                    </td>
                    <td>
                      <input 
                        *ngIf="isEditMode" 
                        [(ngModel)]="item.equipment_code" 
                        class="table-input"
                      >
                      <span *ngIf="!isEditMode">{{ item.equipment_code || '-' }}</span>
                    </td>
                    <td>
                      <input 
                        *ngIf="isEditMode" 
                        [(ngModel)]="item.specification" 
                        class="table-input"
                      >
                      <span *ngIf="!isEditMode">{{ item.specification || '-' }}</span>
                    </td>
                    <td>
                      <input 
                        *ngIf="isEditMode" 
                        type="number" 
                        [(ngModel)]="item.quantity" 
                        class="table-input"
                        (change)="calcItemTotal(item)"
                      >
                      <span *ngIf="!isEditMode">{{ item.quantity }}</span>
                    </td>
                    <td>
                      <input 
                        *ngIf="isEditMode" 
                        [(ngModel)]="item.unit" 
                        class="table-input"
                      >
                      <span *ngIf="!isEditMode">{{ item.unit || '-' }}</span>
                    </td>
                    <td>
                      <input 
                        *ngIf="isEditMode" 
                        type="number" 
                        [(ngModel)]="item.unit_price" 
                        class="table-input"
                        (change)="calcItemTotal(item)"
                      >
                      <span *ngIf="!isEditMode">{{ item.unit_price || 0 }}</span>
                    </td>
                    <td>{{ (item.unit_price || 0) * (item.quantity || 0) | number:'1.2-2' }}</td>
                    <td>
                      <input 
                        *ngIf="isEditMode" 
                        [(ngModel)]="item.borrow_condition" 
                        class="table-input"
                        placeholder="完好/磨损/损坏"
                      >
                      <span *ngIf="!isEditMode">{{ item.borrow_condition || '-' }}</span>
                    </td>
                    <td *ngIf="showReturnColumn">
                      <select 
                        *ngIf="canEditReturn"
                        [(ngModel)]="item.return_condition"
                        class="table-select"
                      >
                        <option value="">请选择</option>
                        <option value="完好">完好</option>
                        <option value="轻微磨损">轻微磨损</option>
                        <option value="损坏">损坏</option>
                        <option value="丢失">丢失</option>
                      </select>
                      <span *ngIf="!canEditReturn">{{ item.return_condition || '-' }}</span>
                    </td>
                    <td *ngIf="isEditMode">
                      <button class="link-btn danger" (click)="removeItem(i)">删除</button>
                    </td>
                  </tr>
                </tbody>
                <tfoot>
                  <tr>
                    <td colspan="3">合计</td>
                    <td>{{ totalQuantity }}</td>
                    <td></td>
                    <td></td>
                    <td>{{ totalValue | number:'1.2-2' }}</td>
                    <td colspan="3"></td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>

          <div class="card" *ngIf="showReturnSection">
            <div class="card-header">
              <h3>🔄 归还验收</h3>
            </div>
            <div class="card-body">
              <div class="info-grid">
                <div class="info-item">
                  <label>归还状态</label>
                  <select 
                    *ngIf="canEditReturn"
                    [(ngModel)]="editForm.return_status"
                    class="form-select"
                  >
                    <option value="">请选择</option>
                    <option value="returned">已归还</option>
                    <option value="partial_returned">部分归还</option>
                    <option value="not_returned">未归还</option>
                  </select>
                  <span *ngIf="!canEditReturn">{{ getReturnStatusName(order.return_status) }}</span>
                </div>
                <div class="info-item">
                  <label>验收结果</label>
                  <select 
                    *ngIf="canEditReturn"
                    [(ngModel)]="editForm.acceptance_result"
                    class="form-select"
                  >
                    <option value="">请选择</option>
                    <option value="accepted">验收合格</option>
                    <option value="accepted_with_loss">验收合格(有损耗)</option>
                    <option value="rejected">验收不合格</option>
                  </select>
                  <span *ngIf="!canEditReturn">{{ getAcceptanceResultName(order.acceptance_result) }}</span>
                </div>
              </div>
            </div>
          </div>

          <div class="card" *ngIf="showLossSection">
            <div class="card-header">
              <h3>📉 损耗确认</h3>
            </div>
            <div class="card-body">
              <div class="info-grid">
                <div class="info-item">
                  <label>是否有损耗</label>
                  <span>{{ order.has_loss ? '是' : '否' }}</span>
                </div>
                <div class="info-item">
                  <label>损耗金额(元)</label>
                  <span>{{ order.loss_amount || 0 }}</span>
                </div>
                <div class="info-item">
                  <label>损耗确认状态</label>
                  <select 
                    *ngIf="canConfirmLoss"
                    [(ngModel)]="editForm.loss_confirmation"
                    class="form-select"
                  >
                    <option value="">请选择</option>
                    <option value="confirmed">已确认</option>
                    <option value="pending">待确认</option>
                    <option value="disputed">有争议</option>
                  </select>
                  <span *ngIf="!canConfirmLoss">
                    {{ getLossConfirmationName(order.loss_confirmation) }}
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div class="card" *ngIf="order.exception_reason">
            <div class="card-header exception-header">
              <h3>⚠️ 异常原因</h3>
            </div>
            <div class="card-body">
              <div class="exception-box">
                {{ order.exception_reason }}
              </div>
            </div>
          </div>

          <div class="card">
            <div class="card-header">
              <h3>📜 处理记录</h3>
            </div>
            <div class="card-body">
              <div class="timeline">
                <div 
                  *ngFor="let record of order.processingRecords" 
                  class="timeline-item"
                >
                  <div class="timeline-dot"></div>
                  <div class="timeline-content">
                    <div class="timeline-header">
                      <span class="timeline-action">{{ record.action }}</span>
                      <span class="timeline-time">{{ record.processing_time | slice:0:16 }}</span>
                    </div>
                    <div class="timeline-meta">
                      处理人：{{ record.processor }}（{{ getRoleName(record.processor_role) }}）
                      <span *ngIf="record.from_status">
                        &nbsp;|&nbsp; {{ getStatusName(record.from_status) }} → {{ getStatusName(record.to_status) }}
                      </span>
                      <span *ngIf="record.version">
                        &nbsp;|&nbsp; v{{ record.version }}
                      </span>
                    </div>
                    <div *ngIf="record.processing_opinion" class="timeline-opinion">
                      处理意见：{{ record.processing_opinion }}
                    </div>
                  </div>
                </div>
                <div *ngIf="!order.processingRecords?.length" class="empty-text">
                  暂无处理记录
                </div>
              </div>
            </div>
          </div>

          <div class="card">
            <div class="card-header">
              <h3>📋 审计备注</h3>
            </div>
            <div class="card-body">
              <div class="audit-remark" *ngIf="order.audit_remark">
                {{ order.audit_remark }}
              </div>
              <div *ngIf="!order.audit_remark" class="empty-text">
                暂无审计备注
              </div>
              <div class="audit-tags">
                <span 
                  *ngFor="let tag of auditTags" 
                  class="audit-tag"
                  [ngClass]="'tag-' + tag.type"
                >{{ tag.label }}</span>
              </div>
            </div>
          </div>

          <div class="card" *ngIf="order.exceptionLogs?.length">
            <div class="card-header">
              <h3>🔴 异常日志（仅供查证）</h3>
            </div>
            <div class="card-body">
              <div class="exception-log-list">
                <div 
                  *ngFor="let log of order.exceptionLogs" 
                  class="exception-log-item"
                  [class.resolved]="log.resolved"
                >
                  <div class="exception-log-header">
                    <span class="exception-type">{{ getExceptionTypeName(log.exception_type) }}</span>
                    <span class="exception-code">{{ log.exception_code }}</span>
                    <span class="exception-time">{{ log.created_at | slice:0:16 }}</span>
                    <span class="exception-status" *ngIf="log.resolved">已处理</span>
                    <span class="exception-status unresolved" *ngIf="!log.resolved">未处理</span>
                  </div>
                  <div class="exception-log-message">
                    {{ log.exception_message }}
                  </div>
                  <div class="exception-log-meta">
                    操作人：{{ log.operator }}（{{ getRoleName(log.operator_role) }}）
                    &nbsp;|&nbsp; 证据类型：{{ log.evidence_type }}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div class="side-column">
          <div class="card action-card">
            <div class="card-header">
              <h3>⚡ 操作</h3>
            </div>
            <div class="card-body">
              <div *ngIf="isEditMode" class="edit-actions">
                <button class="btn btn-primary full-width" (click)="saveOrder()">
                  保存修改
                </button>
                <button class="btn full-width" (click)="cancelEdit()">
                  取消编辑
                </button>
              </div>
              
              <div *ngIf="!isEditMode && order.allowedActions?.length" class="action-buttons">
                <button 
                  *ngFor="let action of order.allowedActions"
                  class="btn full-width"
                  [ngClass]="getActionBtnClass(action.action)"
                  (click)="showActionModal(action)"
                >
                  {{ action.label }}
                </button>
              </div>

              <div *ngIf="!isEditMode && canEditNow" class="edit-entry">
                <button class="btn full-width" (click)="enterEditMode()">
                  ✏️ 编辑单据
                </button>
              </div>

              <div *ngIf="!order.allowedActions?.length && !isEditMode && !canEditNow" class="no-actions">
                当前状态无可执行操作
              </div>
            </div>
          </div>

          <div class="card">
            <div class="card-header">
              <h3>👤 责任人信息</h3>
            </div>
            <div class="card-body">
              <div class="person-info">
                <div class="person-item">
                  <span class="person-label">登记员</span>
                  <span class="person-value">{{ order.registrar || '-' }}</span>
                </div>
                <div class="person-item">
                  <span class="person-label">审核主管</span>
                  <span class="person-value">{{ order.supervisor || '-' }}</span>
                </div>
                <div class="person-item">
                  <span class="person-label">复核负责人</span>
                  <span class="person-value">{{ order.manager || '-' }}</span>
                </div>
                <div class="person-item">
                  <span class="person-label">当前处理人</span>
                  <span class="person-value highlight">{{ order.current_handler || '-' }}</span>
                </div>
              </div>
            </div>
          </div>

          <div class="card" *ngIf="order.batch_no">
            <div class="card-header">
              <h3>📦 导入信息</h3>
            </div>
            <div class="card-body">
              <div class="import-info">
                <div class="info-item-small">
                  <label>导入批次</label>
                  <span class="batch-no">{{ order.batch_no }}</span>
                </div>
                <div class="info-item-small">
                  <label>数据来源</label>
                  <span>{{ getSourceName(order.source) }}</span>
                </div>
                <div class="info-item-small" *ngIf="order.offline_ledger_no">
                  <label>离线台账号</label>
                  <span>{{ order.offline_ledger_no }}</span>
                </div>
              </div>
            </div>
          </div>

          <div class="card">
            <div class="card-header">
              <h3>📊 统计信息</h3>
            </div>
            <div class="card-body">
              <div class="stats-grid">
                <div class="stat-box">
                  <span class="stat-number">{{ order.equipment_count }}</span>
                  <span class="stat-label">器材数量</span>
                </div>
                <div class="stat-box">
                  <span class="stat-number">{{ order.total_value | number:'1.2-2' }}</span>
                  <span class="stat-label">总价值(元)</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div class="modal-overlay" *ngIf="showModal" (click)="closeModal()">
        <div class="modal modal-large" (click)="$event.stopPropagation()">
          <div class="modal-header">
            <h3>{{ currentAction?.label }}</h3>
            <button class="close-btn" (click)="closeModal()">×</button>
          </div>
          <div class="modal-body">
            <p class="action-tip">确定要执行「{{ currentAction?.label }}」操作吗？</p>
            
            <div *ngIf="showReturnForm" class="form-section">
              <h4 class="section-title">🔄 归还验收信息</h4>
              <div class="info-grid form-grid">
                <div class="info-item">
                  <label>归还状态 <span class="required">*</span></label>
                  <select 
                    [(ngModel)]="actionForm.return_status"
                    class="form-select"
                  >
                    <option value="">请选择</option>
                    <option value="returned">已归还</option>
                    <option value="partial_returned">部分归还</option>
                    <option value="not_returned">未归还</option>
                  </select>
                </div>
                <div class="info-item">
                  <label>验收结果</label>
                  <select 
                    [(ngModel)]="actionForm.acceptance_result"
                    class="form-select"
                  >
                    <option value="">请选择</option>
                    <option value="accepted">验收合格</option>
                    <option value="accepted_with_loss">验收合格(有损耗)</option>
                    <option value="rejected">验收不合格</option>
                  </select>
                </div>
              </div>
            </div>

            <div *ngIf="showLossForm" class="form-section">
              <h4 class="section-title">📉 损耗确认信息</h4>
              <div class="info-grid form-grid">
                <div class="info-item">
                  <label>是否有损耗</label>
                  <span class="loss-summary">{{ hasLossInItems ? '是' : '否' }}</span>
                </div>
                <div class="info-item" *ngIf="hasLossInItems">
                  <label>损耗金额(元)</label>
                  <span class="loss-amount">{{ totalLossAmount | number:'1.2-2' }}</span>
                </div>
                <div class="info-item full-width" *ngIf="hasLossInItems">
                  <label>损耗确认 <span class="required">*</span></label>
                  <select 
                    [(ngModel)]="actionForm.loss_confirmation"
                    class="form-select"
                  >
                    <option value="">请选择</option>
                    <option value="confirmed">已确认</option>
                    <option value="pending">待确认</option>
                    <option value="disputed">有争议</option>
                  </select>
                </div>
              </div>
              <div class="loss-items-hint" *ngIf="hasLossInItems">
                提示：共 {{ lossItemCount }} 项器材存在损耗，操作后将更新器材明细
              </div>
            </div>

            <div *ngIf="showEvidenceUpload" class="form-section">
              <h4 class="section-title">📎 证据材料</h4>
              <div class="evidence-form">
                <label>证据说明 <span *ngIf="evidenceRequired" class="required">*</span></label>
                <textarea 
                  [(ngModel)]="actionForm.evidence_desc" 
                  rows="3" 
                  placeholder="请填写证据材料说明，如附件编号、证明材料位置等..."
                ></textarea>
                <div class="evidence-note">
                  提示：关键操作需提供证据材料，可在此填写相关说明
                </div>
              </div>
            </div>

            <div *ngIf="needOpinion" class="form-section">
              <h4 class="section-title">📝 处理意见</h4>
              <label>意见内容 <span class="required">*</span></label>
              <textarea 
                [(ngModel)]="actionOpinion" 
                rows="3" 
                placeholder="请输入处理意见..."
              ></textarea>
            </div>
          </div>
          <div class="modal-footer">
            <button class="btn" (click)="closeModal()">取消</button>
            <button 
              class="btn btn-primary" 
              (click)="executeAction()"
              [disabled]="actionLoading"
            >
              {{ actionLoading ? '处理中...' : '确认提交' }}
            </button>
          </div>
        </div>
      </div>
    </div>

    <div class="loading" *ngIf="loading">加载中...</div>
  `,
  styles: [`
    .detail-container {
      display: flex;
      flex-direction: column;
      gap: 16px;
    }
    .detail-header {
      background: #fff;
      padding: 16px 20px;
      border-radius: 8px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      box-shadow: 0 1px 2px rgba(0,0,0,0.06);
    }
    .header-left {
      display: flex;
      align-items: center;
      gap: 16px;
    }
    .back-btn {
      background: none;
      border: none;
      color: #1890ff;
      cursor: pointer;
      font-size: 14px;
    }
    .detail-header h2 {
      margin: 0;
      font-size: 18px;
      display: flex;
      align-items: center;
      gap: 10px;
    }
    .order-no-badge {
      font-size: 12px;
      background: #f0f0f0;
      color: #666;
      padding: 4px 8px;
      border-radius: 4px;
      font-family: monospace;
    }
    .version-info {
      font-size: 13px;
      color: #999;
    }
    .detail-content {
      display: flex;
      gap: 16px;
      align-items: flex-start;
    }
    .main-column {
      flex: 1;
      display: flex;
      flex-direction: column;
      gap: 16px;
      min-width: 0;
    }
    .side-column {
      width: 300px;
      flex-shrink: 0;
      display: flex;
      flex-direction: column;
      gap: 16px;
    }
    .card {
      background: #fff;
      border-radius: 8px;
      box-shadow: 0 1px 2px rgba(0,0,0,0.06);
    }
    .card-header {
      padding: 14px 20px;
      border-bottom: 1px solid #f0f0f0;
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    .card-header h3 {
      margin: 0;
      font-size: 15px;
      color: #1a1a1a;
    }
    .exception-header h3 {
      color: #fa8c16;
    }
    .card-body {
      padding: 20px;
    }
    .info-grid {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 16px;
    }
    .info-item {
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    .info-item.full-width {
      grid-column: span 2;
    }
    .info-item label {
      font-size: 12px;
      color: #999;
    }
    .info-item span {
      font-size: 14px;
      color: #333;
    }
    .info-item .overdue {
      color: #ff4d4f;
      font-weight: 500;
    }
    .overdue-tag {
      background: #ff4d4f;
      color: #fff;
      font-size: 11px;
      padding: 2px 6px;
      border-radius: 3px;
      margin-left: 6px;
    }
    .items-table {
      width: 100%;
      border-collapse: collapse;
    }
    .items-table th {
      background: #fafafa;
      padding: 10px;
      text-align: left;
      font-size: 12px;
      color: #666;
      border-bottom: 1px solid #f0f0f0;
    }
    .items-table td {
      padding: 10px;
      border-bottom: 1px solid #f0f0f0;
      font-size: 13px;
    }
    .table-input {
      width: 100%;
      padding: 6px 8px;
      border: 1px solid #d9d9d9;
      border-radius: 4px;
      font-size: 12px;
    }
    .table-input:focus {
      outline: none;
      border-color: #1890ff;
    }
    .table-select {
      width: 100%;
      padding: 6px 8px;
      border: 1px solid #d9d9d9;
      border-radius: 4px;
      font-size: 12px;
    }
    .items-table tfoot td {
      font-weight: 500;
      background: #fafafa;
    }
    .status-badge, .priority-badge {
      display: inline-block;
      padding: 4px 10px;
      border-radius: 12px;
      font-size: 12px;
    }
    .priority-urgent { background: #fff1f0; color: #ff4d4f; }
    .priority-high { background: #fff7e6; color: #fa8c16; }
    .priority-normal { background: #e6f7ff; color: #1890ff; }
    .priority-low { background: #f6ffed; color: #52c41a; }
    .status-draft { background: #f5f5f5; color: #999; }
    .status-pending_dispatch { background: #fff7e6; color: #fa8c16; }
    .status-processing { background: #e6f7ff; color: #1890ff; }
    .status-supplement_needed { background: #fff2e8; color: #fa8c16; }
    .status-pending_review { background: #f9f0ff; color: #722ed1; }
    .status-returned { background: #fff1f0; color: #ff4d4f; }
    .status-completed { background: #f6ffed; color: #52c41a; }
    .status-closed { background: #f5f5f5; color: #666; }
    .timeline {
      position: relative;
      padding-left: 20px;
    }
    .timeline-item {
      position: relative;
      padding-bottom: 20px;
    }
    .timeline-item:last-child {
      padding-bottom: 0;
    }
    .timeline-dot {
      position: absolute;
      left: -20px;
      top: 4px;
      width: 10px;
      height: 10px;
      border-radius: 50%;
      background: #1890ff;
      border: 2px solid #fff;
      box-shadow: 0 0 0 2px #1890ff;
    }
    .timeline-item:not(:last-child)::before {
      content: '';
      position: absolute;
      left: -16px;
      top: 14px;
      bottom: 0;
      width: 2px;
      background: #f0f0f0;
    }
    .timeline-content {
      background: #fafafa;
      padding: 12px;
      border-radius: 6px;
    }
    .timeline-header {
      display: flex;
      justify-content: space-between;
      margin-bottom: 6px;
    }
    .timeline-action {
      font-weight: 500;
      color: #1a1a1a;
      font-size: 13px;
    }
    .timeline-time {
      font-size: 12px;
      color: #999;
    }
    .timeline-meta {
      font-size: 12px;
      color: #666;
    }
    .timeline-opinion {
      margin-top: 8px;
      padding-top: 8px;
      border-top: 1px dashed #e8e8e8;
      font-size: 12px;
      color: #555;
    }
    .exception-box {
      background: #fff7e6;
      border: 1px solid #ffd591;
      padding: 12px;
      border-radius: 6px;
      color: #d46b08;
      font-size: 13px;
    }
    .audit-remark {
      background: #f6ffed;
      padding: 12px;
      border-radius: 6px;
      font-size: 13px;
      color: #389e0d;
      margin-bottom: 12px;
    }
    .audit-tags {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }
    .audit-tag {
      padding: 4px 10px;
      border-radius: 12px;
      font-size: 11px;
    }
    .tag-pending { background: #fff7e6; color: #fa8c16; }
    .tag-processing { background: #e6f7ff; color: #1890ff; }
    .tag-closed { background: #f6ffed; color: #52c41a; }
    .exception-log-list {
      display: flex;
      flex-direction: column;
      gap: 10px;
    }
    .exception-log-item {
      padding: 12px;
      border-radius: 6px;
      border-left: 3px solid #ff4d4f;
      background: #fff1f0;
    }
    .exception-log-item.resolved {
      border-left-color: #52c41a;
      background: #f6ffed;
    }
    .exception-log-header {
      display: flex;
      align-items: center;
      gap: 10px;
      margin-bottom: 6px;
      font-size: 12px;
    }
    .exception-type {
      font-weight: 500;
      color: #cf1322;
    }
    .exception-log-item.resolved .exception-type {
      color: #389e0d;
    }
    .exception-code {
      color: #999;
      font-family: monospace;
    }
    .exception-time {
      color: #999;
    }
    .exception-status {
      margin-left: auto;
      padding: 2px 8px;
      border-radius: 10px;
      font-size: 11px;
      background: #ffccc7;
      color: #cf1322;
    }
    .exception-status.resolved {
      background: #b7eb8f;
      color: #389e0d;
    }
    .exception-log-message {
      font-size: 13px;
      color: #333;
      margin-bottom: 4px;
    }
    .exception-log-meta {
      font-size: 11px;
      color: #999;
    }
    .btn {
      padding: 8px 16px;
      border-radius: 4px;
      border: none;
      cursor: pointer;
      font-size: 13px;
      transition: all 0.2s;
      background: #f0f0f0;
      color: #333;
    }
    .btn:hover {
      background: #e6e6e6;
    }
    .btn-primary {
      background: #1890ff;
      color: #fff;
    }
    .btn-primary:hover {
      background: #40a9ff;
    }
    .btn-danger {
      background: #ff4d4f;
      color: #fff;
    }
    .btn-warning {
      background: #faad14;
      color: #fff;
    }
    .btn-success {
      background: #52c41a;
      color: #fff;
    }
    .btn-small {
      padding: 4px 12px;
      font-size: 12px;
    }
    .btn.full-width {
      width: 100%;
      margin-bottom: 10px;
    }
    .btn.full-width:last-child {
      margin-bottom: 0;
    }
    .link-btn {
      background: none;
      border: none;
      color: #1890ff;
      cursor: pointer;
      padding: 4px;
      font-size: 12px;
    }
    .link-btn.danger {
      color: #ff4d4f;
    }
    .action-card .card-body {
      padding: 16px;
    }
    .no-actions {
      text-align: center;
      color: #999;
      padding: 20px 0;
      font-size: 13px;
    }
    .edit-entry {
      margin-top: 10px;
    }
    .person-info {
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    .person-item {
      display: flex;
      justify-content: space-between;
      font-size: 13px;
    }
    .person-label {
      color: #999;
    }
    .person-value {
      color: #333;
    }
    .person-value.highlight {
      color: #1890ff;
      font-weight: 500;
    }
    .import-info {
      display: flex;
      flex-direction: column;
      gap: 10px;
    }
    .info-item-small {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .info-item-small label {
      font-size: 11px;
      color: #999;
    }
    .info-item-small span {
      font-size: 13px;
      color: #333;
    }
    .batch-no {
      font-family: monospace;
      color: #1890ff;
    }
    .stats-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 12px;
    }
    .stat-box {
      text-align: center;
      padding: 12px;
      background: #fafafa;
      border-radius: 6px;
    }
    .stat-number {
      display: block;
      font-size: 20px;
      font-weight: 600;
      color: #1890ff;
    }
    .stat-label {
      font-size: 11px;
      color: #999;
    }
    .empty-text {
      text-align: center;
      color: #999;
      padding: 20px;
      font-size: 13px;
    }
    .form-select {
      padding: 8px 12px;
      border: 1px solid #d9d9d9;
      border-radius: 4px;
      font-size: 13px;
    }
    .modal-overlay {
      position: fixed;
      top: 0;
      left: 0;
      right: 0;
      bottom: 0;
      background: rgba(0,0,0,0.5);
      display: flex;
      align-items: center;
      justify-content: center;
      z-index: 1000;
    }
    .modal {
      background: #fff;
      border-radius: 8px;
      width: 480px;
      max-width: 90vw;
    }
    .modal.modal-large {
      width: 560px;
    }
    .modal-header {
      padding: 16px 20px;
      border-bottom: 1px solid #f0f0f0;
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    .modal-header h3 {
      margin: 0;
      font-size: 16px;
    }
    .close-btn {
      background: none;
      border: none;
      font-size: 24px;
      cursor: pointer;
      color: #999;
      line-height: 1;
    }
    .modal-body {
      padding: 20px;
    }
    .modal-body p {
      margin: 0 0 16px 0;
      font-size: 14px;
    }
    .action-tip {
      padding: 10px 12px;
      background: #e6f7ff;
      border-radius: 4px;
      color: #1890ff;
      margin-bottom: 16px;
    }
    .form-section {
      margin-bottom: 20px;
      padding-bottom: 16px;
      border-bottom: 1px dashed #e8e8e8;
    }
    .form-section:last-of-type {
      border-bottom: none;
      margin-bottom: 0;
      padding-bottom: 0;
    }
    .section-title {
      margin: 0 0 12px 0;
      font-size: 14px;
      color: #1a1a1a;
      font-weight: 500;
    }
    .form-grid {
      margin-bottom: 0;
    }
    .loss-summary {
      font-weight: 500;
      color: #ff4d4f;
    }
    .loss-amount {
      font-weight: 500;
      color: #ff4d4f;
      font-family: monospace;
    }
    .loss-items-hint {
      margin-top: 8px;
      padding: 8px 12px;
      background: #fffbe6;
      border-radius: 4px;
      font-size: 12px;
      color: #d48806;
    }
    .evidence-form {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .evidence-form textarea {
      width: 100%;
      padding: 10px;
      border: 1px solid #d9d9d9;
      border-radius: 4px;
      font-size: 13px;
      resize: vertical;
      box-sizing: border-box;
    }
    .evidence-note {
      font-size: 12px;
      color: #999;
    }
    .modal-footer {
      padding: 16px 20px;
      border-top: 1px solid #f0f0f0;
      display: flex;
      justify-content: flex-end;
      gap: 10px;
    }
    .loading {
      text-align: center;
      padding: 60px;
      color: #999;
    }
  `]
})
export class OrderDetailComponent implements OnInit {
  order!: EquipmentOrder;
  loading = false;
  isEditMode = false;
  editItems: any[] = [];
  editForm: any = {};
  showModal = false;
  currentAction: any = null;
  actionOpinion = '';
  actionLoading = false;
  needOpinion = false;
  showEvidenceUpload = false;
  showReturnForm = false;
  showLossForm = false;
  evidenceRequired = false;
  actionForm: any = {
    return_status: '',
    acceptance_result: '',
    loss_confirmation: '',
    evidence_desc: ''
  };

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private orderService: OrderService,
    private authService: AuthService
  ) {}

  get isRegistrar(): boolean {
    return this.authService.hasRole('registrar');
  }

  get isSupervisor(): boolean {
    return this.authService.hasRole('supervisor');
  }

  get isManager(): boolean {
    return this.authService.hasRole('manager');
  }

  get isOverdue(): boolean {
    if (!this.order?.deadline) return false;
    if (['completed', 'closed'].includes(this.order.status)) return false;
    return new Date(this.order.deadline) < new Date();
  }

  get canEditNow(): boolean {
    if (!this.order) return false;
    if (this.order.status === 'draft' && this.isRegistrar) return true;
    if (this.order.status === 'supplement_needed' && this.isRegistrar) return true;
    return false;
  }

  get showReturnColumn(): boolean {
    if (!this.order) return false;
    return ['processing', 'pending_review', 'completed', 'closed'].includes(this.order.status);
  }

  get canEditReturn(): boolean {
    if (!this.order) return false;
    return this.order.status === 'processing' && this.isSupervisor;
  }

  get showReturnSection(): boolean {
    if (!this.order) return false;
    return ['processing', 'pending_review', 'completed', 'closed'].includes(this.order.status);
  }

  get showLossSection(): boolean {
    if (!this.order) return false;
    return ['pending_review', 'completed', 'closed'].includes(this.order.status) || 
           (this.order.status === 'processing' && this.order.has_loss);
  }

  get canConfirmLoss(): boolean {
    if (!this.order) return false;
    return this.isManager && this.order.status === 'pending_review';
  }

  get totalQuantity(): number {
    return this.editItems.reduce((sum, item) => sum + (item.quantity || 0), 0);
  }

  get totalValue(): number {
    return this.editItems.reduce((sum, item) => sum + (item.unit_price || 0) * (item.quantity || 0), 0);
  }

  get hasLossInItems(): boolean {
    if (!this.editItems || this.editItems.length === 0) return !!this.order?.has_loss;
    return this.editItems.some(item => 
      item.is_damaged || item.return_condition === '损坏' || item.return_condition === '丢失'
    );
  }

  get totalLossAmount(): number {
    if (!this.editItems || this.editItems.length === 0) return Number(this.order?.loss_amount) || 0;
    return this.editItems.reduce((sum, item) => {
      if (item.is_damaged || item.return_condition === '损坏' || item.return_condition === '丢失') {
        return sum + (Number(item.loss_amount) || 0);
      }
      return sum;
    }, 0);
  }

  get lossItemCount(): number {
    if (!this.editItems || this.editItems.length === 0) return 0;
    return this.editItems.filter(item => 
      item.is_damaged || item.return_condition === '损坏' || item.return_condition === '丢失'
    ).length;
  }

  get auditTags(): { label: string; type: string }[] {
    if (!this.order?.audit_remark) return [];
    const tags: { label: string; type: string }[] = [];
    if (this.order.audit_remark.includes('待派发')) {
      tags.push({ label: '待派发', type: 'pending' });
    }
    if (this.order.audit_remark.includes('处理中')) {
      tags.push({ label: '处理中', type: 'processing' });
    }
    if (this.order.audit_remark.includes('已关闭')) {
      tags.push({ label: '已关闭', type: 'closed' });
    }
    return tags;
  }

  ngOnInit() {
    this.route.params.subscribe(params => {
      const id = params['id'];
      if (id) {
        this.loadOrderDetail(id);
      }
      if (params['edit'] === 'edit') {
        this.isEditMode = true;
      }
    });
  }

  loadOrderDetail(id: string) {
    this.loading = true;
    this.orderService.getOrderDetail(id).subscribe({
      next: (res) => {
        if (res.code === 200) {
          this.order = res.data;
          this.editItems = [...(res.data.items || [])];
          this.editForm = {
            return_status: res.data.return_status || '',
            acceptance_result: res.data.acceptance_result || '',
            loss_confirmation: res.data.loss_confirmation || '',
            has_loss: res.data.has_loss || 0,
            loss_amount: res.data.loss_amount || 0
          };
        }
        this.loading = false;
      },
      error: () => {
        this.loading = false;
      }
    });
  }

  goBack() {
    history.back();
  }

  enterEditMode() {
    this.isEditMode = true;
    this.editItems = [...(this.order.items || [])];
  }

  cancelEdit() {
    this.isEditMode = false;
    this.editItems = [...(this.order.items || [])];
  }

  addItem() {
    this.editItems.push({
      equipment_name: '',
      equipment_code: '',
      specification: '',
      quantity: 1,
      unit: '',
      unit_price: 0,
      borrow_condition: '',
      return_condition: '',
      remark: ''
    });
  }

  removeItem(index: number) {
    this.editItems.splice(index, 1);
  }

  calcItemTotal(item: any) {
    item.total_price = (item.unit_price || 0) * (item.quantity || 0);
  }

  saveOrder() {
    if (!this.order?.title) {
      alert('请填写标题');
      return;
    }
    
    const updateData = {
      ...this.order,
      items: this.editItems,
      ...this.editForm
    };

    this.orderService.updateOrder(this.order.id, updateData).subscribe({
      next: (res) => {
        if (res.code === 200) {
          alert('保存成功');
          this.isEditMode = false;
          this.loadOrderDetail(String(this.order.id));
        }
      },
      error: (err) => {
        alert(err.error?.message || '保存失败');
      }
    });
  }

  getActionBtnClass(action: string): string {
    const map: Record<string, string> = {
      submit: 'btn-primary',
      dispatch: 'btn-primary',
      submit_review: 'btn-success',
      approve: 'btn-success',
      close: 'btn-success',
      return_supplement: 'btn-warning',
      reject: 'btn-danger',
      return_to_draft: 'btn-warning',
      resubmit: 'btn-primary',
      reopen: 'btn-primary'
    };
    return map[action] || '';
  }

  showActionModal(action: any) {
    this.currentAction = action;
    this.actionOpinion = '';
    
    const actionName = action.action;
    
    this.needOpinion = ['return_supplement', 'reject', 'return_to_draft', 'reopen'].includes(actionName);
    this.showEvidenceUpload = ['return_supplement', 'reject'].includes(actionName);
    this.evidenceRequired = ['return_supplement', 'reject'].includes(actionName);
    this.showReturnForm = ['submit_review', 'close'].includes(actionName);
    this.showLossForm = ['approve', 'close'].includes(actionName);
    
    this.actionForm = {
      return_status: this.editForm?.return_status || this.order?.return_status || '',
      acceptance_result: this.editForm?.acceptance_result || this.order?.acceptance_result || '',
      loss_confirmation: this.editForm?.loss_confirmation || this.order?.loss_confirmation || '',
      evidence_desc: ''
    };
    
    this.showModal = true;
  }

  closeModal() {
    this.showModal = false;
    this.currentAction = null;
    this.actionOpinion = '';
  }

  executeAction() {
    if (this.needOpinion && !this.actionOpinion.trim()) {
      alert('请填写处理意见');
      return;
    }

    const action = this.currentAction.action;
    const needReturnData = ['submit_review', 'close'].includes(action);
    const needLossData = ['approve', 'close'].includes(action);

    if (needReturnData && !this.actionForm.return_status) {
      alert('请选择归还状态');
      return;
    }

    const hasLoss = this.hasLossInItems ? 1 : 0;
    const lossAmount = this.totalLossAmount;

    if (needLossData && hasLoss) {
      if (this.actionForm.loss_confirmation !== 'confirmed') {
        alert('存在器材损耗，请将损耗确认状态设为"已确认"');
        return;
      }
    }

    const extra: any = {};
    
    if (needReturnData) {
      extra.return_status = this.actionForm.return_status || this.order.return_status;
      extra.acceptance_result = this.actionForm.acceptance_result || this.order.acceptance_result;
      extra.items = this.editItems;
    }
    
    if (needLossData) {
      extra.loss_confirmation = this.actionForm.loss_confirmation || this.order.loss_confirmation;
      extra.has_loss = hasLoss;
      extra.loss_amount = lossAmount;
      extra.items = this.editItems;
    }

    if (['dispatch', 'submit_review'].includes(action)) {
      extra.items = this.editItems;
    }

    if (this.actionForm.evidence_desc) {
      extra.evidence = [this.actionForm.evidence_desc];
    }

    this.actionLoading = true;
    this.orderService.performAction(
      this.order.id, 
      action, 
      this.actionOpinion,
      this.order.version,
      Object.keys(extra).length > 0 ? extra : undefined
    ).subscribe({
      next: (res) => {
        this.actionLoading = false;
        if (res.code === 200) {
          if (extra.return_status) {
            this.editForm.return_status = extra.return_status;
          }
          if (extra.acceptance_result) {
            this.editForm.acceptance_result = extra.acceptance_result;
          }
          if (extra.loss_confirmation) {
            this.editForm.loss_confirmation = extra.loss_confirmation;
          }
          if (extra.has_loss !== undefined) {
            this.editForm.has_loss = extra.has_loss;
          }
          if (extra.loss_amount !== undefined) {
            this.editForm.loss_amount = extra.loss_amount;
          }
          this.closeModal();
          this.loadOrderDetail(String(this.order.id));
        } else {
          alert(res.message || '操作失败');
        }
      },
      error: (err) => {
        this.actionLoading = false;
        const status = err.status;
        const message = err.error?.message || '操作失败';
        if (status === 409) {
          alert('版本冲突：' + message + '\n请刷新页面后重试');
        } else {
          alert(message);
        }
      }
    });
  }

  getPriorityName(priority: string): string {
    const map: Record<string, string> = {
      urgent: '紧急',
      high: '高',
      normal: '普通',
      low: '低'
    };
    return map[priority] || priority;
  }

  getStatusName(status: string): string {
    const map: Record<string, string> = {
      draft: '草稿',
      pending_dispatch: '待派发',
      processing: '处理中',
      supplement_needed: '需补正',
      pending_review: '待复核',
      returned: '已退回',
      completed: '已完成',
      closed: '已关闭'
    };
    return map[status] || status;
  }

  getRoleName(role: string): string {
    const map: Record<string, string> = {
      registrar: '器材借用登记员',
      supervisor: '器材借用审核主管',
      manager: '体育场馆复核负责人'
    };
    return map[role] || role;
  }

  getReturnStatusName(status: string): string {
    const map: Record<string, string> = {
      returned: '已归还',
      partial_returned: '部分归还',
      not_returned: '未归还'
    };
    return map[status] || status || '-';
  }

  getAcceptanceResultName(result: string): string {
    const map: Record<string, string> = {
      accepted: '验收合格',
      accepted_with_loss: '验收合格(有损耗)',
      rejected: '验收不合格'
    };
    return map[result] || result || '-';
  }

  getLossConfirmationName(confirmation: string): string {
    const map: Record<string, string> = {
      confirmed: '已确认',
      pending: '待确认',
      disputed: '有争议'
    };
    return map[confirmation] || confirmation || '-';
  }

  getSourceName(source: string): string {
    const map: Record<string, string> = {
      manual_create: '手工创建',
      offline_import: '离线台账导入',
      batch_import: '批量导入'
    };
    return map[source] || source || '-';
  }

  getExceptionTypeName(type: string): string {
    const map: Record<string, string> = {
      supplement_needed: '需补正材料',
      data_conflict: '数据冲突',
      version_conflict: '版本冲突',
      duplicate_import: '重复导入',
      online_offline_conflict: '线上线下冲突',
      review_rejected: '复核驳回',
      overdue_warning: '逾期预警'
    };
    return map[type] || type;
  }
}
