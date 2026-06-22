import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { CheckinService } from '../../services/checkin.service';
import type {
  CheckinRecord,
  BaggageItem,
  ProcessingRecord,
  Attachment,
  AuditNote,
} from '../../models/checkin.model';
import { getStatusLabel, getRoleLabel } from '../../models/checkin.model';

@Component({
  selector: 'app-detail',
  standalone: true,
  imports: [CommonModule, FormsModule],
  providers: [CheckinService],
  template: `
    <div class="page-container" *ngIf="record">
      <div class="page-header">
        <div class="header-left">
          <button class="back-btn" (click)="goBack()">← 返回列表</button>
          <h2>值机记录详情</h2>
          <span class="record-no">{{ record.recordNo }}</span>
          <span 
            class="status-badge" 
            [style.background-color]="getStatusColor(record.overallStatus) + '15'"
            [style.color]="getStatusColor(record.overallStatus)"
            [style.border-color]="getStatusColor(record.overallStatus)"
          >
            {{ getStatusLabel(record.overallStatus) }}
          </span>
        </div>
        <div class="header-right">
          <span class="role-badge">当前处理：{{ getRoleLabel(record.currentHandlerRole) }}</span>
        </div>
      </div>

      <div class="grid-3">
        <div class="section-card" [class.can-correct]="canCorrectCheckin">
          <div class="section-header">
            <h3>🧑‍✈️ 旅客值机</h3>
            <span 
              class="status-dot"
              [class.completed]="record.checkinStatus === 'completed'"
              [class.warning]="record.checkinStatus === 'missing'"
            ></span>
          </div>
          <div class="info-grid">
            <div class="info-item">
              <span class="label">旅客姓名</span>
              <span class="value">{{ record.passengerName }}</span>
            </div>
            <div class="info-item">
              <span class="label">身份证号</span>
              <span class="value mono">{{ record.idCardNo }}</span>
            </div>
            <div class="info-item">
              <span class="label">航班号</span>
              <span class="value">{{ record.flightNo }}</span>
            </div>
            <div class="info-item">
              <span class="label">出发日期</span>
              <span class="value">{{ record.departureDate }}</span>
            </div>
            <div class="info-item full">
              <span class="label">航线</span>
              <span class="value">{{ record.departure }} → {{ record.destination }}</span>
            </div>
            <div class="info-item">
              <span class="label">座位号</span>
              <span class="value" [class.missing]="!record.seatNo">{{ record.seatNo || '缺项' }}</span>
            </div>
            <div class="info-item">
              <span class="label">登机口</span>
              <span class="value" [class.missing]="!record.gate">{{ record.gate || '缺项' }}</span>
            </div>
            <div class="info-item">
              <span class="label">登机时间</span>
              <span class="value" [class.missing]="!record.boardingTime">{{ record.boardingTime || '缺项' }}</span>
            </div>
          </div>
          <div class="section-footer" *ngIf="canCorrectCheckin">
            <button class="btn btn-warning btn-sm" (click)="openCorrectionModal('checkin')">补正值机信息</button>
          </div>
        </div>

        <div class="section-card" [class.can-correct]="canCorrectBaggage">
          <div class="section-header">
            <h3>🧳 行李托运</h3>
            <span 
              class="status-dot"
              [class.completed]="record.baggageStatus === 'verified'"
              [class.warning]="record.baggageStatus === 'missing'"
            ></span>
          </div>
          <div class="baggage-list" *ngIf="baggage.length > 0">
            <div class="baggage-item" *ngFor="let item of baggage">
              <div class="baggage-icon">🧳</div>
              <div class="baggage-info">
                <div class="baggage-tag">{{ item.baggageTag }}</div>
                <div class="baggage-detail">
                  {{ item.weight }}kg · {{ item.type === 'checked' ? '托运行李' : '随身行李' }}
                </div>
                <div class="baggage-status">
                  <span class="verify-badge" [class.verified]="item.isVerified">
                    {{ item.isVerified ? '已核对' : '待核对' }}
                  </span>
                  <span *ngIf="item.verifiedBy" class="verified-by">· {{ item.verifiedBy }}</span>
                </div>
              </div>
            </div>
          </div>
          <div class="empty-state" *ngIf="baggage.length === 0">
            暂无行李记录
          </div>
          <div class="section-footer" *ngIf="canCorrectBaggage">
            <button class="btn btn-warning btn-sm" (click)="openCorrectionModal('baggage')">补正行李信息</button>
          </div>
        </div>

        <div class="section-card">
          <div class="section-header">
            <h3>📋 值机记录登记</h3>
          </div>
          <div class="info-grid">
            <div class="info-item">
              <span class="label">创建时间</span>
              <span class="value small">{{ record.createdAt }}</span>
            </div>
            <div class="info-item">
              <span class="label">更新时间</span>
              <span class="value small">{{ record.updatedAt }}</span>
            </div>
            <div class="info-item full">
              <span class="label">上一处理人</span>
              <span class="value">{{ record.lastHandler || '-' }}</span>
            </div>
            <div class="info-item full">
              <span class="label">上一处理意见</span>
              <span class="value opinion">{{ record.lastOpinion || '无' }}</span>
            </div>
            <div class="info-item full" *ngIf="lastExceptionReason">
              <span class="label">上一异常原因</span>
              <span class="value exception-box">{{ lastExceptionReason }}</span>
            </div>
            <div class="info-item full">
              <span class="label">数据版本</span>
              <span class="value mono">v{{ record.version }}</span>
            </div>
          </div>
        </div>
      </div>

      <div class="action-card" *ngIf="canTakeAction">
        <h3>操作区</h3>
        <div class="action-actions">
          <ng-container *ngIf="currentAction === 'correction'">
            <p class="action-desc">补正值机记录信息，完成后按信息完整度流转至对应角色</p>
          </ng-container>
          <ng-container *ngIf="currentAction === 'process'">
            <p class="action-desc">行李主管办理：核对行李托运信息。如核对不通过或值机/行李有缺项，将按缺项类型退回对应角色补正</p>
          </ng-container>
          <ng-container *ngIf="currentAction === 'review'">
            <p class="action-desc">站点经理复核：可选择通过办结或退回补正。退回时请选择异常类型，系统将按类型分派给值机员或行李主管</p>
          </ng-container>

          <div class="form-row" *ngIf="currentAction">
            <div class="form-group">
              <label>处理意见</label>
              <textarea 
                class="form-control" 
                rows="3" 
                [(ngModel)]="actionForm.opinion"
                placeholder="请输入处理意见..."
              ></textarea>
            </div>
          </div>

          <div class="form-row" *ngIf="currentAction">
            <div class="form-group">
              <label>证据材料</label>
              <input 
                type="text" 
                class="form-control" 
                [(ngModel)]="actionForm.evidence"
                placeholder="请输入证据说明或上传附件..."
              >
            </div>
          </div>

          <div class="form-row" *ngIf="currentAction">
            <div class="form-group">
              <label>异常原因</label>
              <input 
                type="text" 
                class="form-control" 
                [(ngModel)]="actionForm.exceptionReason"
                placeholder="如有异常请说明原因..."
              >
            </div>
          </div>

          <div class="form-row" *ngIf="currentAction">
            <div class="form-group">
              <label>审计备注</label>
              <input 
                type="text" 
                class="form-control" 
                [(ngModel)]="actionForm.auditNote"
                placeholder="审计备注（可选）..."
              >
            </div>
          </div>

          <div class="form-row" *ngIf="currentAction">
            <div class="form-group">
              <label>附件（JSON 数组格式，可选）</label>
              <textarea 
                class="form-control" 
                rows="2" 
                [(ngModel)]="actionForm.attachmentsText"
                placeholder='如：[{"fileName":"扫描件.jpg","fileUrl":"/uploads/xxx.jpg","fileType":"image","size":204800}]'
              ></textarea>
              <small class="form-hint">输入 JSON 数组格式的附件列表，提交后自动写入 attachments 表并关联当前处理记录</small>
            </div>
          </div>

          <div class="form-row" *ngIf="currentAction === 'process'">
            <div class="form-group">
              <label>行李核对结果</label>
              <select class="form-control" [(ngModel)]="actionForm.baggageVerify">
                <option [ngValue]="true">核对通过</option>
                <option [ngValue]="false">核对不通过</option>
              </select>
            </div>
          </div>

          <div class="form-row" *ngIf="currentAction === 'review' && reviewAction === 'return'">
            <div class="form-group">
              <label>退回异常类型</label>
              <select class="form-control" [(ngModel)]="actionForm.returnType">
                <option value="checkin_issue">值机信息异常 → 退回值机员</option>
                <option value="baggage_issue">行李信息异常 → 退回行李主管</option>
              </select>
            </div>
          </div>

          <div class="action-buttons" *ngIf="currentAction">
            <button 
              class="btn btn-success" 
              *ngIf="currentAction === 'correction'"
              (click)="doCorrection()"
              [disabled]="submitting"
            >
              提交补正
            </button>
            <button 
              class="btn btn-success" 
              *ngIf="currentAction === 'process'"
              (click)="doProcess()"
              [disabled]="submitting"
            >
              办理完成
            </button>
            <ng-container *ngIf="currentAction === 'review'">
              <button 
                class="btn btn-success" 
                (click)="doReview('approve')"
                [disabled]="submitting"
              >
                同意办结
              </button>
              <button 
                class="btn btn-danger" 
                (click)="reviewAction = 'return'"
                *ngIf="reviewAction !== 'return'"
                [disabled]="submitting"
              >
                退回补正
              </button>
              <ng-container *ngIf="reviewAction === 'return'">
                <button 
                  class="btn btn-danger" 
                  (click)="doReview('return')"
                  [disabled]="submitting"
                >
                  确认退回
                </button>
                <button 
                  class="btn btn-secondary" 
                  (click)="reviewAction = ''"
                >
                  取消退回
                </button>
              </ng-container>
            </ng-container>
          </div>
        </div>
      </div>

      <div class="detail-tabs">
        <button 
          class="tab-btn" 
          [class.active]="activeDetailTab === 'history'"
          (click)="activeDetailTab = 'history'"
        >
          📜 处理历史
        </button>
        <button 
          class="tab-btn" 
          [class.active]="activeDetailTab === 'attachments'"
          (click)="activeDetailTab = 'attachments'"
        >
          📎 附件 ({{ attachments.length }})
        </button>
        <button 
          class="tab-btn" 
          [class.active]="activeDetailTab === 'audit'"
          (click)="activeDetailTab = 'audit'"
        >
          📝 审计备注
        </button>
      </div>

      <div class="tab-content" *ngIf="activeDetailTab === 'history'">
        <div class="timeline" *ngIf="timelineGroups.length > 0">
          <div class="timeline-item" *ngFor="let group of timelineGroups">
            <div class="timeline-dot" [class]="group.action"></div>
            <div class="timeline-content">
              <div class="timeline-header">
                <span class="action-label">{{ getActionLabel(group.action) }}</span>
                <span class="timeline-time" *ngIf="group.createdAt">{{ group.createdAt }}</span>
              </div>
              <div class="timeline-meta" *ngIf="group.handler">
                <span class="handler">{{ group.handler }}</span>
                <span class="role">({{ getRoleLabel(group.handlerRole) }})</span>
              </div>
              <div class="status-change" *ngIf="(group.fromStatus || group.toStatus) && group.type !== 'orphan_attachments'">
                {{ group.fromStatus ? getStatusLabel(group.fromStatus) : '初始' }}
                →
                {{ group.toStatus ? getStatusLabel(group.toStatus) : '' }}
              </div>
              <div class="opinion" *ngIf="group.opinion">
                <span class="opinion-label">意见：</span>{{ group.opinion }}
              </div>
              <div class="evidence" *ngIf="group.evidence">
                <span class="evidence-label">证据：</span>{{ group.evidence }}
              </div>
              <div class="exception" *ngIf="group.exceptionReason">
                <span class="exception-label">异常：</span>{{ group.exceptionReason }}
              </div>

              <div class="group-section" *ngIf="group.attachments && group.attachments.length > 0">
                <div class="group-title">📎 关联附件 ({{ group.attachments.length }})</div>
                <div class="attachment-row" *ngFor="let att of group.attachments">
                  <span class="att-icon-inline">📄</span>
                  <span class="att-name-inline">{{ att.fileName }}</span>
                  <span class="att-info-inline">{{ att.fileType }}</span>
                  <span class="att-size-inline">{{ formatFileSize(att.fileSize) }}</span>
                </div>
              </div>

              <div class="group-section" *ngIf="group.audits && group.audits.length > 0">
                <div class="group-title">📝 关联审计备注 ({{ group.audits.length }})</div>
                <div class="audit-inline" *ngFor="let n of group.audits">
                  <span class="audit-label">📝 {{ n.note }}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div class="tab-content" *ngIf="activeDetailTab === 'attachments'">
        <div class="attachments-grid" *ngIf="attachments.length > 0">
          <div class="attachment-card" *ngFor="let att of attachments">
            <div class="att-icon">📄</div>
            <div class="att-info">
              <div class="att-name">{{ att.fileName }}</div>
              <div class="att-meta">
                {{ formatFileSize(att.fileSize) }} · {{ att.uploadedBy }} · {{ att.uploadedAt }}
              </div>
            </div>
          </div>
        </div>
        <div class="empty-state" *ngIf="attachments.length === 0">
          暂无附件
        </div>
      </div>

      <div class="tab-content" *ngIf="activeDetailTab === 'audit'">
        <div class="audit-list" *ngIf="auditNotes.length > 0">
          <div class="audit-item" *ngFor="let note of auditNotes">
            <div class="audit-header">
              <span class="audit-operator">{{ note.operator }}</span>
              <span class="audit-role">({{ getRoleLabel(note.operatorRole) }})</span>
              <span class="audit-time">{{ note.createdAt }}</span>
            </div>
            <div class="audit-note">{{ note.note }}</div>
          </div>
        </div>
        <div class="empty-state" *ngIf="auditNotes.length === 0">
          暂无审计备注
        </div>
      </div>

      <div class="modal-overlay" *ngIf="showCorrectionModal" (click)="closeCorrectionModal()">
        <div class="modal modal-lg" (click)="$event.stopPropagation()">
          <h2>{{ correctionType === 'checkin' ? '补正值机信息' : '补正行李信息' }}</h2>
          
          <div class="correction-section" *ngIf="correctionType === 'checkin'">
            <div class="form-grid">
              <div class="form-group">
                <label>旅客姓名</label>
                <input type="text" class="form-control" [(ngModel)]="correctionForm.passengerName">
              </div>
              <div class="form-group">
                <label>身份证号</label>
                <input type="text" class="form-control" [(ngModel)]="correctionForm.idCardNo">
              </div>
              <div class="form-group">
                <label>航班号</label>
                <input type="text" class="form-control" [(ngModel)]="correctionForm.flightNo">
              </div>
              <div class="form-group">
                <label>出发日期</label>
                <input type="date" class="form-control" [(ngModel)]="correctionForm.departureDate">
              </div>
              <div class="form-group">
                <label>出发地</label>
                <input type="text" class="form-control" [(ngModel)]="correctionForm.departure">
              </div>
              <div class="form-group">
                <label>目的地</label>
                <input type="text" class="form-control" [(ngModel)]="correctionForm.destination">
              </div>
              <div class="form-group">
                <label>座位号</label>
                <input type="text" class="form-control" [(ngModel)]="correctionForm.seatNo" placeholder="如：12A">
              </div>
              <div class="form-group">
                <label>登机口</label>
                <input type="text" class="form-control" [(ngModel)]="correctionForm.gate" placeholder="如：B05">
              </div>
              <div class="form-group">
                <label>登机时间</label>
                <input type="text" class="form-control" [(ngModel)]="correctionForm.boardingTime" placeholder="YYYY-MM-DD HH:mm:ss">
              </div>
            </div>
          </div>

          <div class="correction-section" *ngIf="correctionType === 'baggage'">
            <div class="baggage-form-list">
              <div class="baggage-form-item" *ngFor="let bag of correctionForm.baggageItems; let i = index">
                <div class="bf-row">
                  <div class="form-group">
                    <label>行李标签号</label>
                    <input type="text" class="form-control" [(ngModel)]="bag.baggageTag">
                  </div>
                  <div class="form-group">
                    <label>重量(kg)</label>
                    <input type="number" class="form-control" [(ngModel)]="bag.weight">
                  </div>
                  <div class="form-group">
                    <label>类型</label>
                    <select class="form-control" [(ngModel)]="bag.type">
                      <option value="checked">托运行李</option>
                      <option value="carry_on">随身行李</option>
                    </select>
                  </div>
                  <div class="form-group">
                    <label>备注</label>
                    <input type="text" class="form-control" [(ngModel)]="bag.remark">
                  </div>
                  <button class="btn btn-danger btn-sm remove-btn" (click)="removeBaggageItem(i)">删除</button>
                </div>
              </div>
            </div>
            <button class="btn btn-secondary btn-sm add-btn" (click)="addBaggageItem()">+ 添加行李</button>
          </div>

          <div class="form-group" style="margin-top: 16px;">
            <label>补正说明</label>
            <textarea class="form-control" rows="2" [(ngModel)]="correctionForm.opinion" placeholder="请输入补正说明..."></textarea>
          </div>

          <div class="form-group" style="margin-top: 12px;">
            <label>证据材料</label>
            <input type="text" class="form-control" [(ngModel)]="correctionForm.evidence" placeholder="请输入证据说明...">
          </div>

          <div class="form-group" style="margin-top: 12px;">
            <label>异常原因</label>
            <input type="text" class="form-control" [(ngModel)]="correctionForm.exceptionReason" placeholder="如有异常请说明原因...">
          </div>

          <div class="form-group" style="margin-top: 12px;">
            <label>审计备注</label>
            <input type="text" class="form-control" [(ngModel)]="correctionForm.auditNote" placeholder="审计备注（可选）...">
          </div>

          <div class="form-group" style="margin-top: 12px;">
            <label>附件（JSON 数组格式，可选）</label>
            <textarea 
              class="form-control" 
              rows="2" 
              [(ngModel)]="correctionForm.attachmentsText"
              placeholder='如：[{"fileName":"扫描件.jpg","fileUrl":"/uploads/xxx.jpg","fileType":"image","size":204800}]'
            ></textarea>
            <small class="form-hint">输入 JSON 数组格式的附件列表，提交后自动写入 attachments 表</small>
          </div>

          <div class="modal-actions">
            <button class="btn btn-secondary" (click)="closeCorrectionModal()">取消</button>
            <button class="btn btn-primary" (click)="submitCorrection()" [disabled]="submitting">提交补正</button>
          </div>

          <div class="error-banner" *ngIf="correctionError">
            ⚠️ {{ correctionError }}
          </div>
        </div>
      </div>
    </div>
  `,
  styles: [`
    .page-container {
      display: flex;
      flex-direction: column;
      gap: 20px;
    }
    .page-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    .header-left {
      display: flex;
      align-items: center;
      gap: 12px;
    }
    .header-left h2 {
      margin: 0;
      font-size: 20px;
      color: #1e293b;
    }
    .back-btn {
      background: none;
      border: none;
      color: #64748b;
      cursor: pointer;
      font-size: 14px;
      padding: 6px 0;
    }
    .back-btn:hover {
      color: #3b82f6;
    }
    .record-no {
      font-family: monospace;
      font-size: 13px;
      color: #64748b;
      background: #f1f5f9;
      padding: 4px 10px;
      border-radius: 4px;
    }
    .status-badge {
      display: inline-block;
      padding: 4px 12px;
      border-radius: 20px;
      font-size: 13px;
      font-weight: 500;
      border: 1px solid;
    }
    .role-badge {
      background: #f0f9ff;
      color: #0369a1;
      padding: 6px 14px;
      border-radius: 6px;
      font-size: 13px;
      font-weight: 500;
    }
    .grid-3 {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 20px;
    }
    .section-card {
      background: white;
      border-radius: 12px;
      padding: 20px;
      box-shadow: 0 1px 3px rgba(0,0,0,0.08);
      display: flex;
      flex-direction: column;
    }
    .section-card.can-correct {
      border: 2px dashed #f59e0b;
    }
    .section-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 16px;
      padding-bottom: 12px;
      border-bottom: 1px solid #f1f5f9;
    }
    .section-header h3 {
      margin: 0;
      font-size: 16px;
      color: #1e293b;
    }
    .status-dot {
      width: 10px;
      height: 10px;
      border-radius: 50%;
      background: #e2e8f0;
    }
    .status-dot.completed {
      background: #10b981;
      box-shadow: 0 0 8px rgba(16,185,129,0.4);
    }
    .status-dot.warning {
      background: #f59e0b;
      box-shadow: 0 0 8px rgba(245,158,11,0.4);
    }
    .info-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 12px;
      flex: 1;
    }
    .info-item {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .info-item.full {
      grid-column: 1 / -1;
    }
    .label {
      font-size: 12px;
      color: #94a3b8;
    }
    .value {
      font-size: 14px;
      color: #334155;
      font-weight: 500;
    }
    .value.missing {
      color: #f59e0b;
    }
    .value.mono {
      font-family: monospace;
    }
    .value.small {
      font-size: 12px;
    }
    .value.opinion {
      background: #f8fafc;
      padding: 8px 10px;
      border-radius: 6px;
      font-size: 13px;
      color: #475569;
      font-weight: 400;
    }
    .baggage-list {
      display: flex;
      flex-direction: column;
      gap: 12px;
      flex: 1;
    }
    .baggage-item {
      display: flex;
      gap: 12px;
      padding: 12px;
      background: #f8fafc;
      border-radius: 8px;
    }
    .baggage-icon {
      font-size: 28px;
    }
    .baggage-info {
      flex: 1;
    }
    .baggage-tag {
      font-weight: 600;
      color: #1e293b;
      font-size: 14px;
    }
    .baggage-detail {
      font-size: 12px;
      color: #64748b;
      margin-top: 2px;
    }
    .baggage-status {
      margin-top: 6px;
      font-size: 12px;
    }
    .verify-badge {
      display: inline-block;
      padding: 2px 8px;
      border-radius: 10px;
      font-size: 11px;
      background: #f1f5f9;
      color: #64748b;
    }
    .verify-badge.verified {
      background: #dcfce7;
      color: #166534;
    }
    .verified-by {
      color: #94a3b8;
      margin-left: 4px;
    }
    .section-footer {
      margin-top: 16px;
      padding-top: 12px;
      border-top: 1px solid #f1f5f9;
      text-align: right;
    }
    .btn {
      padding: 8px 16px;
      border-radius: 6px;
      font-size: 14px;
      cursor: pointer;
      border: 1px solid transparent;
      transition: all 0.2s;
    }
    .btn-sm {
      padding: 6px 12px;
      font-size: 12px;
    }
    .btn-primary {
      background: #3b82f6;
      color: white;
      border-color: #3b82f6;
    }
    .btn-primary:hover {
      background: #2563eb;
    }
    .btn-secondary {
      background: white;
      color: #475569;
      border-color: #cbd5e1;
    }
    .btn-secondary:hover {
      background: #f8fafc;
    }
    .btn-success {
      background: #10b981;
      color: white;
      border-color: #10b981;
    }
    .btn-success:hover {
      background: #059669;
    }
    .btn-danger {
      background: #ef4444;
      color: white;
      border-color: #ef4444;
    }
    .btn-danger:hover {
      background: #dc2626;
    }
    .btn-warning {
      background: #f59e0b;
      color: white;
      border-color: #f59e0b;
    }
    .btn-warning:hover {
      background: #d97706;
    }
    .btn:disabled {
      opacity: 0.5;
      cursor: not-allowed;
    }
    .action-card {
      background: white;
      border-radius: 12px;
      padding: 20px;
      box-shadow: 0 1px 3px rgba(0,0,0,0.08);
      border-left: 4px solid #3b82f6;
    }
    .action-card h3 {
      margin: 0 0 16px 0;
      font-size: 16px;
      color: #1e293b;
    }
    .action-desc {
      color: #64748b;
      font-size: 14px;
      margin: 0 0 16px 0;
    }
    .form-row {
      margin-bottom: 16px;
    }
    .form-group {
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    .form-group label {
      font-size: 13px;
      color: #475569;
      font-weight: 500;
    }
    .form-control {
      padding: 10px 12px;
      border: 1px solid #cbd5e1;
      border-radius: 6px;
      font-size: 14px;
      font-family: inherit;
    }
    .form-control:focus {
      outline: none;
      border-color: #3b82f6;
      box-shadow: 0 0 0 3px rgba(59,130,246,0.1);
    }
    textarea.form-control {
      resize: vertical;
    }
    .action-buttons {
      display: flex;
      gap: 12px;
      justify-content: flex-end;
    }
    .detail-tabs {
      display: flex;
      gap: 4px;
      background: white;
      border-radius: 10px 10px 0 0;
      padding: 6px 6px 0 6px;
      border-bottom: 1px solid #e2e8f0;
    }
    .tab-btn {
      padding: 10px 20px;
      border: none;
      background: transparent;
      border-radius: 8px 8px 0 0;
      font-size: 14px;
      cursor: pointer;
      color: #64748b;
    }
    .tab-btn.active {
      background: #f0f9ff;
      color: #2563eb;
      font-weight: 500;
    }
    .tab-content {
      background: white;
      border-radius: 0 0 10px 10px;
      padding: 24px;
      box-shadow: 0 1px 3px rgba(0,0,0,0.08);
    }
    .timeline {
      position: relative;
      padding-left: 24px;
    }
    .timeline::before {
      content: '';
      position: absolute;
      left: 7px;
      top: 4px;
      bottom: 4px;
      width: 2px;
      background: #e2e8f0;
    }
    .timeline-item {
      position: relative;
      margin-bottom: 20px;
    }
    .timeline-dot {
      position: absolute;
      left: -24px;
      top: 4px;
      width: 16px;
      height: 16px;
      border-radius: 50%;
      background: #94a3b8;
      border: 3px solid white;
      box-shadow: 0 0 0 1px #e2e8f0;
    }
    .timeline-dot.create { background: #3b82f6; }
    .timeline-dot.correction { background: #f59e0b; }
    .timeline-dot.process { background: #8b5cf6; }
    .timeline-dot.review { background: #06b6d4; }
    .timeline-dot.complete { background: #10b981; }
    .timeline-dot.return { background: #ef4444; }
    .timeline-dot.processing { background: #8b5cf6; }
    .timeline-dot.attachment { background: #0ea5e9; }
    .timeline-dot.audit { background: #64748b; }
    .timeline-dot.attachment_group { background: #0ea5e9; }
    .group-section {
      margin-top: 10px;
      padding-top: 10px;
      border-top: 1px dashed #e2e8f0;
    }
    .group-title {
      font-size: 12px;
      font-weight: 600;
      color: #64748b;
      margin-bottom: 6px;
    }
    .att-info-inline {
      font-size: 11px;
      color: #94a3b8;
      padding: 1px 6px;
      background: #f1f5f9;
      border-radius: 4px;
    }
    .audit-inline {
      margin-top: 4px;
    }
    .timeline-content {
      background: #f8fafc;
      padding: 14px 16px;
      border-radius: 8px;
    }
    .timeline-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 6px;
    }
    .action-label {
      font-weight: 600;
      color: #1e293b;
      font-size: 14px;
    }
    .timeline-time {
      font-size: 12px;
      color: #94a3b8;
    }
    .timeline-meta {
      font-size: 12px;
      color: #64748b;
      margin-bottom: 8px;
    }
    .handler {
      font-weight: 500;
      color: #475569;
    }
    .role {
      color: #94a3b8;
    }
    .status-change {
      font-size: 13px;
      color: #64748b;
      margin-bottom: 6px;
    }
    .opinion, .evidence, .exception {
      font-size: 13px;
      margin-top: 4px;
    }
    .opinion-label, .evidence-label, .exception-label {
      color: #94a3b8;
      font-size: 12px;
    }
    .exception {
      color: #dc2626;
    }
    .timeline-content.att-content {
      border-left: 3px solid #0ea5e9;
      background: #f0f9ff;
    }
    .timeline-content.audit-content {
      border-left: 3px solid #64748b;
      background: #f8fafc;
    }
    .attachment-row {
      display: flex;
      gap: 8px;
      align-items: center;
      font-size: 13px;
      margin-top: 4px;
    }
    .att-icon-inline { font-size: 18px; }
    .att-name-inline { font-weight: 500; color: #334155; }
    .att-size-inline { color: #94a3b8; margin-left: auto; }
    .audit-label {
      color: #475569;
      font-size: 13px;
    }
    .exception-box {
      background: #fef2f2;
      color: #dc2626;
      padding: 8px 10px;
      border-radius: 6px;
      font-size: 13px;
      border: 1px solid #fecaca;
    }
    .form-hint {
      color: #94a3b8;
      font-size: 11px;
      margin-top: 4px;
      display: block;
    }
    .attachments-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
      gap: 12px;
    }
    .attachment-card {
      display: flex;
      gap: 12px;
      padding: 14px;
      background: #f8fafc;
      border-radius: 8px;
    }
    .att-icon {
      font-size: 32px;
    }
    .att-info {
      flex: 1;
    }
    .att-name {
      font-weight: 500;
      color: #334155;
      font-size: 14px;
    }
    .att-meta {
      font-size: 12px;
      color: #94a3b8;
      margin-top: 4px;
    }
    .audit-list {
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    .audit-item {
      padding: 14px 16px;
      background: #f8fafc;
      border-radius: 8px;
      border-left: 3px solid #e2e8f0;
    }
    .audit-header {
      display: flex;
      gap: 8px;
      align-items: center;
      margin-bottom: 8px;
      font-size: 13px;
    }
    .audit-operator {
      font-weight: 500;
      color: #334155;
    }
    .audit-role {
      color: #94a3b8;
    }
    .audit-time {
      margin-left: auto;
      color: #94a3b8;
      font-size: 12px;
    }
    .audit-note {
      color: #475569;
      font-size: 14px;
    }
    .empty-state {
      text-align: center;
      color: #94a3b8;
      padding: 40px;
      font-size: 14px;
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
      background: white;
      border-radius: 12px;
      padding: 24px;
      width: 480px;
      max-width: 90vw;
      max-height: 85vh;
      overflow-y: auto;
      box-shadow: 0 20px 60px rgba(0,0,0,0.3);
    }
    .modal-lg {
      width: 640px;
    }
    .modal h2 {
      margin: 0 0 20px 0;
      font-size: 18px;
      color: #1e293b;
    }
    .form-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 12px;
    }
    .modal-actions {
      display: flex;
      justify-content: flex-end;
      gap: 12px;
      margin-top: 20px;
    }
    .error-banner {
      margin-top: 16px;
      padding: 12px;
      background: #fef2f2;
      color: #dc2626;
      border-radius: 6px;
      font-size: 13px;
    }
    .correction-section {
      margin-bottom: 16px;
    }
    .baggage-form-list {
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    .baggage-form-item {
      padding: 12px;
      background: #f8fafc;
      border-radius: 8px;
    }
    .bf-row {
      display: grid;
      grid-template-columns: 2fr 1fr 1fr 2fr auto;
      gap: 10px;
      align-items: end;
    }
    .remove-btn {
      margin-bottom: 0;
    }
    .add-btn {
      margin-top: 12px;
    }
  `]
})
export class DetailComponent implements OnInit {
  recordId!: number;
  record!: CheckinRecord;
  baggage: BaggageItem[] = [];
  processingHistory: ProcessingRecord[] = [];
  attachments: Attachment[] = [];
  auditNotes: AuditNote[] = [];
  timelineGroups: any[] = [];
  lastExceptionReason = '';
  activeDetailTab = 'history';
  currentAction: string = '';
  canTakeAction = false;
  canCorrectCheckin = false;
  canCorrectBaggage = false;
  submitting = false;

  actionForm: any = {
    opinion: '',
    evidence: '',
    exceptionReason: '',
    auditNote: '',
    baggageVerify: true,
    returnType: 'checkin_issue',
    attachmentsText: '',
  };
  reviewAction = '';

  showCorrectionModal = false;
  correctionType = 'checkin';
  correctionForm: any = {
    passengerName: '',
    idCardNo: '',
    flightNo: '',
    departure: '',
    destination: '',
    departureDate: '',
    seatNo: '',
    gate: '',
    boardingTime: '',
    opinion: '',
    evidence: '',
    exceptionReason: '',
    auditNote: '',
    attachmentsText: '',
    baggageItems: [],
  };
  correctionError = '';

  currentUser: any = null;

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private service: CheckinService,
  ) {}

  ngOnInit() {
    this.currentUser = this.service.getCurrentUser();
    this.recordId = Number(this.route.snapshot.params['id']);
    this.loadDetail();
  }

  loadDetail() {
    this.service.getRecordDetail(this.recordId).subscribe(data => {
      this.record = data.record;
      this.baggage = data.baggage;
      this.processingHistory = data.processingHistory;
      this.attachments = data.attachments;
      this.auditNotes = data.auditNotes;
      this.buildTimelineGroups();
      this.calcLastExceptionReason();
      this.calculatePermissions();
    });
  }

  calcLastExceptionReason() {
    const latestWithException = [...this.processingHistory].reverse().find(p => p.exceptionReason);
    this.lastExceptionReason = latestWithException?.exceptionReason || '';
  }

  buildTimelineGroups() {
    const usedAttachmentIds = new Set<number>();
    const groups: any[] = [];

    this.processingHistory.forEach((proc) => {
      const procAtts = this.attachments.filter(a => {
        if (a.processingRecordId && proc.id && a.processingRecordId === proc.id) return true;
        if (!a.processingRecordId && a.uploadedBy === proc.handler && !usedAttachmentIds.has(a.id)) {
          usedAttachmentIds.add(a.id);
          return true;
        }
        return false;
      });
      procAtts.forEach(a => usedAttachmentIds.add(a.id));

      const procAudits = this.auditNotes.filter(n => n.operator === proc.handler && !groups.some((g: any) => g.auditIds.includes(n.id))
      );
      const auditIds = procAudits.map(n => n.id);

      groups.push({
        ...proc,
        type: 'processing',
        attachments: procAtts,
        audits: procAudits,
        auditIds,
      });
    });

    // dangling attachments (无 processingRecordId)
    const remainingAtts = this.attachments.filter(a => !usedAttachmentIds.has(a.id));
    if (remainingAtts.length > 0) {
      groups.push({
        id: -1,
        type: 'orphan_attachments',
        action: 'attachment_group',
        attachments: remainingAtts,
        audits: [],
        auditIds: [],
        handler: '系统',
        handlerRole: 'station_manager' as any,
        opinion: '历史遗留附件（未关联处理记录）',
        createdAt: '',
      });
    }

    this.timelineGroups = groups;
  }

  calculatePermissions() {
    const role = this.currentUser?.role;
    const status = this.record.overallStatus;
    const handlerRole = this.record.currentHandlerRole;
    const isMyTurn = role === handlerRole;
    const isFinished = status === 'completed' || status === 'timeout';

    this.canTakeAction = isMyTurn && !isFinished;

    if (isMyTurn && (status === 'pending_correction' || status === 'returned_correction')) {
      this.currentAction = 'correction';
    } else if (isMyTurn && status === 'pending_baggage_verify') {
      this.currentAction = 'process';
    } else if (isMyTurn && (status === 'pending_review' || status === 'reviewing')) {
      this.currentAction = 'review';
    } else {
      this.currentAction = '';
    }

    this.canCorrectCheckin = 
      isMyTurn &&
      (status === 'pending_correction' || status === 'returned_correction') &&
      role === 'checkin_staff';

    this.canCorrectBaggage = 
      isMyTurn &&
      (status === 'pending_correction' || status === 'returned_correction') &&
      role === 'baggage_supervisor';
  }

  getStatusLabel(status: string) {
    return getStatusLabel(status).label;
  }

  getStatusColor(status: string) {
    return getStatusLabel(status).color;
  }

  getRoleLabel(role: string) {
    return getRoleLabel(role);
  }

  getActionLabel(action: string): string {
    const map: Record<string, string> = {
      create: '创建记录',
      correction: '补正信息',
      process: '办理（行李核对）',
      review: '开始复核',
      complete: '办结通过',
      return: '退回补正',
      attachment_group: '历史遗留附件',
    };
    return map[action] || action;
  }

  formatFileSize(size?: number): string {
    if (!size) return '未知';
    if (size < 1024) return size + ' B';
    if (size < 1024 * 1024) return (size / 1024).toFixed(1) + ' KB';
    return (size / 1024 / 1024).toFixed(2) + ' MB';
  }

  goBack() {
    this.router.navigate(['/list']);
  }

  openCorrectionModal(type: string) {
    this.correctionType = type;
    this.correctionError = '';
    
    if (type === 'checkin') {
      this.correctionForm = {
        passengerName: this.record.passengerName,
        idCardNo: this.record.idCardNo,
        flightNo: this.record.flightNo,
        departure: this.record.departure,
        destination: this.record.destination,
        departureDate: this.record.departureDate,
        seatNo: this.record.seatNo || '',
        gate: this.record.gate || '',
        boardingTime: this.record.boardingTime || '',
        opinion: '',
        evidence: '',
        exceptionReason: '',
        auditNote: '',
        attachmentsText: '',
      };
    } else {
      this.correctionForm = {
        opinion: '',
        evidence: '',
        exceptionReason: '',
        auditNote: '',
        attachmentsText: '',
        baggageItems: this.baggage.map(b => ({
          baggageTag: b.baggageTag,
          weight: b.weight,
          type: b.type,
          remark: b.remark || '',
        })),
      };
      if (this.correctionForm.baggageItems.length === 0) {
        this.addBaggageItem();
      }
    }
    
    this.showCorrectionModal = true;
  }

  closeCorrectionModal() {
    this.showCorrectionModal = false;
    this.correctionError = '';
  }

  addBaggageItem() {
    this.correctionForm.baggageItems.push({
      baggageTag: '',
      weight: 0,
      type: 'checked',
      remark: '',
    });
  }

  removeBaggageItem(index: number) {
    this.correctionForm.baggageItems.splice(index, 1);
  }

  submitCorrection() {
    this.submitting = true;
    this.correctionError = '';

    let attachments: any[] = [];
    if (this.correctionForm.attachmentsText) {
      try {
        attachments = JSON.parse(this.correctionForm.attachmentsText);
        if (!Array.isArray(attachments)) {
          attachments = [];
        }
      } catch (e) {
        this.submitting = false;
        this.correctionError = '附件 JSON 格式错误，请检查输入';
        return;
      }
    }

    const payload: any = {
      handler: this.currentUser?.realName,
      handlerRole: this.currentUser?.role,
      opinion: this.correctionForm.opinion,
      evidence: this.correctionForm.evidence,
      exceptionReason: this.correctionForm.exceptionReason,
      auditNote: this.correctionForm.auditNote,
      attachments: attachments,
      version: this.record.version,
    };

    if (this.correctionType === 'checkin') {
      payload.passengerName = this.correctionForm.passengerName;
      payload.idCardNo = this.correctionForm.idCardNo;
      payload.flightNo = this.correctionForm.flightNo;
      payload.departure = this.correctionForm.departure;
      payload.destination = this.correctionForm.destination;
      payload.departureDate = this.correctionForm.departureDate;
      payload.seatNo = this.correctionForm.seatNo;
      payload.gate = this.correctionForm.gate;
      payload.boardingTime = this.correctionForm.boardingTime;
      payload.baggageItems = this.baggage.length > 0 ? this.baggage : this.correctionForm.baggageItems;
    } else {
      payload.passengerName = this.record.passengerName;
      payload.idCardNo = this.record.idCardNo;
      payload.flightNo = this.record.flightNo;
      payload.departure = this.record.departure;
      payload.destination = this.record.destination;
      payload.departureDate = this.record.departureDate;
      payload.seatNo = this.record.seatNo;
      payload.gate = this.record.gate;
      payload.boardingTime = this.record.boardingTime;
      payload.baggageItems = this.correctionForm.baggageItems;
    }

    this.service.correction(this.recordId, payload).subscribe({
      next: () => {
        this.submitting = false;
        this.showCorrectionModal = false;
        this.actionForm = { opinion: '', evidence: '', exceptionReason: '', auditNote: '', baggageVerify: true, returnType: 'checkin_issue', attachmentsText: '' };
        this.loadDetail();
      },
      error: (err: any) => {
        this.submitting = false;
        this.correctionError = err.error?.reason || err.error?.error || '补正失败，请重试';
      }
    });
  }

  doCorrection() {
    this.openCorrectionModal('checkin');
  }

  doProcess() {
    this.submitting = true;

    let attachments: any[] = [];
    if (this.actionForm.attachmentsText) {
      try {
        attachments = JSON.parse(this.actionForm.attachmentsText);
        if (!Array.isArray(attachments)) attachments = [];
      } catch (e) {
        this.submitting = false;
        alert('附件 JSON 格式错误，请检查输入');
        return;
      }
    }

    const payload = {
      handler: this.currentUser?.realName,
      handlerRole: this.currentUser?.role,
      opinion: this.actionForm.opinion,
      evidence: this.actionForm.evidence,
      baggageVerify: this.actionForm.baggageVerify,
      exceptionReason: this.actionForm.exceptionReason,
      auditNote: this.actionForm.auditNote,
      attachments: attachments,
      version: this.record.version,
    };

    this.service.process(this.recordId, payload).subscribe({
      next: () => {
        this.submitting = false;
        this.actionForm = { opinion: '', evidence: '', exceptionReason: '', auditNote: '', baggageVerify: true, returnType: 'checkin_issue', attachmentsText: '' };
        this.loadDetail();
      },
      error: (err: any) => {
        this.submitting = false;
        alert(err.error?.reason || err.error?.error || '操作失败');
      }
    });
  }

  doReview(action: string) {
    this.submitting = true;
    this.reviewAction = action;

    let attachments: any[] = [];
    if (this.actionForm.attachmentsText) {
      try {
        attachments = JSON.parse(this.actionForm.attachmentsText);
        if (!Array.isArray(attachments)) attachments = [];
      } catch (e) {
        this.submitting = false;
        this.reviewAction = '';
        alert('附件 JSON 格式错误，请检查输入');
        return;
      }
    }

    const payload: any = {
      handler: this.currentUser?.realName,
      handlerRole: this.currentUser?.role,
      opinion: this.actionForm.opinion,
      evidence: this.actionForm.evidence,
      exceptionReason: this.actionForm.exceptionReason,
      auditNote: this.actionForm.auditNote,
      attachments: attachments,
      action: action === 'approve' ? 'approve' : 'return',
      version: this.record.version,
    };
    if (action === 'return') {
      payload.returnType = this.actionForm.returnType;
    }

    this.service.review(this.recordId, payload).subscribe({
      next: () => {
        this.submitting = false;
        this.reviewAction = '';
        this.actionForm = { opinion: '', evidence: '', exceptionReason: '', auditNote: '', baggageVerify: true, returnType: 'checkin_issue', attachmentsText: '' };
        this.loadDetail();
      },
      error: (err: any) => {
        this.submitting = false;
        this.reviewAction = '';
        alert(err.error?.reason || err.error?.error || '操作失败');
      }
    });
  }
}
