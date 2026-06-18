import { Component, OnInit, inject, signal, computed, ViewChild, ElementRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { OrderService } from '../../services/order.service';
import { AttachmentService } from '../../services/attachment.service';
import { AuthService } from '../../services/auth.service';
import { ToastService } from '../../services/toast.service';
import {
  InspectionOrder, STATUS_TAG_CLASS,
  BUSINESS_LABEL, STATUS_LABEL, ROLE_LABEL, RESULT_LABEL, DEFECT_LABEL
} from '../../models';

type ActionMode = 'correct' | 'process' | 'review' | 'return' | 'upload' | null;

@Component({
  selector: 'app-detail',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  template: `
    <div style="display:">
      <div class="mb-12" style="display:flex;gap:12px;align-items:center;">
        <a routerLink="/orders" class="text-blue">← 返回列表</a>
        <h2 style="font-size:18px;">
          📄 {{ order()?.order_no }} - {{ order()?.business_line_name }}
        </h2>
        <span *ngIf="order()" class="tag" [ngClass]="STATUS_TAG_CLASS[order()!.status]">
          {{ order()!.status_name }}
        </span>
        <span *ngIf="order()?.is_overdue" class="tag tag-red">已逾期</span>
        <span *ngIf="order()?.is_concurrent_conflict" class="tag tag-purple">有并发冲突版本 v{{ order()?.conflict_version }}</span>
      </div>

      <div *ngIf="!order() && !loading()" style="padding:60px;text-align:center;color:#909399;">加载中...</div>

      <ng-container *ngIf="order()">
        <div *ngIf="relatedBatch()" class="card mb-16"
             style="border-left:4px solid {{ batchItemStatus() === 'success' ? '#67c23a' : '#f56c6c' }};background:{{ batchItemStatus() === 'success' ? '#f0f9eb' : '#fef0f0' }};">
          <h3 style="font-size:16px;margin-bottom:12px;">
            📦 本次批量处理结果
            <span class="tag tag-blue" style="margin-left:8px;">{{ relatedBatch()!.batch_no }}</span>
          </h3>

          <div style="display:flex;align-items:center;gap:24px;margin-bottom:16px;">
            <div style="font-size:18px;font-weight:600;">
              <ng-container *ngIf="batchItemStatus() === 'success'">
                <span class="text-green">✅ 本单据：批量处理成功</span>
              </ng-container>
              <ng-container *ngIf="batchItemStatus() === 'failed'">
                <span class="text-red">❌ 本单据：批量处理失败</span>
              </ng-container>
            </div>
          </div>

          <div *ngIf="batchItemStatus() === 'failed' && batchItemReason()"
               style="background:#fff;padding:10px 14px;border-radius:6px;border-left:3px solid #f56c6c;margin-bottom:14px;">
            <div class="text-red" style="font-weight:500;margin-bottom:4px;">失败原因（来自批次明细）</div>
            <div class="text-red">{{ batchItemReason() }}</div>
          </div>

          <div style="display:flex;gap:28px;flex-wrap:wrap;margin-bottom:12px;">
            <div><span class="text-muted">批次总数：</span>{{ relatedBatch()!.order_count }} 张</div>
            <div><span class="text-muted">成功：</span><span class="text-green" style="font-weight:500;">{{ relatedBatch()!.success_count }} 张</span></div>
            <div><span class="text-muted">失败：</span><span class="text-red" style="font-weight:500;">{{ relatedBatch()!.fail_count }} 张</span></div>
            <div><span class="text-muted">操作人：</span>{{ relatedBatch()!.operator_name }}</div>
            <div><span class="text-muted">批次规则：</span>{{ relatedBatch()!.rule_type_label || relatedBatch()!.rule_type }}</div>
          </div>

          <div *ngIf="relatedBatch()?.overdue_block_note" class="text-orange"
               style="background:#fdf6ec;padding:10px 14px;border-radius:6px;border-left:3px solid #e6a23c;margin-bottom:12px;">
            ⚠️ {{ relatedBatch()!.overdue_block_note }}
          </div>

          <div class="text-sm text-muted">
            处理时间：{{ relatedBatch()!.created_at | slice:0:16 }}
            &nbsp;|&nbsp;
            数据来源：batch_records 批量记录明细
          </div>
        </div>

        <div class="card mb-16">
          <h3 style="font-size:15px;margin-bottom:12px;">🔁 处理顺序与三段状态</h3>
          <div class="progress-step">
            <div class="step-item"
                 [class.done]="order()!.status !== 'pending'"
                 [class.active]="order()!.status === 'pending'">
              <div class="step-circle">{{ order()!.status !== 'pending' ? '✓' : '1' }}</div>
              <div class="step-title">创建单据</div>
              <div class="step-role">生产计划员</div>
              <div class="text-sm text-muted mt-8">{{ order()!.created_by_name }}</div>
              <div class="text-sm text-muted">{{ order()!.created_at | slice:0:16 }}</div>
            </div>
            <div class="step-item"
                 [class.done]="['approved','synced'].includes(order()!.status)"
                 [class.active]="order()!.status === 'pending' || order()!.status === 'returned'">
              <div class="step-circle">{{ ['approved','synced'].includes(order()!.status) ? '✓' : '2' }}</div>
              <div class="step-title">检验/判定处理</div>
              <div class="step-role">车间主任</div>
              <div class="text-sm text-muted mt-8">
                {{ order()!.status === 'pending' ? (order()!.current_handler_name || '待分配') :
                   order()!.previous_handler_name }}
              </div>
              <div class="text-sm text-muted" *ngIf="order()!.status !== 'pending' && (latestProcessedAt())">
                {{ latestProcessedAt() }}
              </div>
            </div>
            <div class="step-item"
                 [class.done]="order()!.status === 'synced'"
                 [class.active]="order()!.status === 'approved'">
              <div class="step-circle">{{ order()!.status === 'synced' ? '✓' : '3' }}</div>
              <div class="step-title">复核同步 (闭环)</div>
              <div class="step-role">厂务经理</div>
              <div class="text-sm text-muted mt-8">
                {{ order()!.status === 'approved' ? (order()!.current_handler_name || '待分配') :
                   (order()!.status === 'synced' ? order()!.previous_handler_name : '等待上一步') }}
              </div>
              <div class="text-sm text-muted" *ngIf="order()!.status === 'synced' && latestReviewedAt()">
                {{ latestReviewedAt() }}
              </div>
            </div>
          </div>

          <div style="display:flex;gap:12px;justify-content:center;margin-top:12px;flex-wrap:wrap;">
            <button *ngIf="canCorrect()" class="btn-warning" (click)="openAction('correct')">✏️ 补正 (计划员)</button>
            <button *ngIf="canProcess()" class="btn-primary" (click)="openAction('process')">📝 处理检验/判定 (车间主任)</button>
            <button *ngIf="canReview()" class="btn-success" (click)="openAction('review')">✅ 复核通过并同步 (厂务经理)</button>
            <button *ngIf="canReturn()" class="btn-danger" (click)="openAction('return')">↩️ 退回重新处理</button>
            <button class="btn-default" (click)="openAction('upload')">📎 上传附件</button>
          </div>
        </div>

        <div style="display:grid;grid-template-columns:2fr 1fr;gap:16px;">
          <div class="card mb-16">
            <h3 style="font-size:15px;margin-bottom:12px;">📋 单据信息</h3>
            <table>
              <tbody>
                <tr>
                  <th style="width:140px;">业务线</th>
                  <td><span class="tag tag-blue">{{ order()!.business_line_name }}</span></td>
                  <th style="width:140px;">生产单号</th>
                  <td>{{ order()!.production_order || '-' }}</td>
                </tr>
                <tr>
                  <th>物料名称</th>
                  <td>{{ order()!.material_name }}</td>
                  <th>物料编码</th>
                  <td>{{ order()!.material_code || '-' }}</td>
                </tr>
                <tr>
                  <th>数量 / 单位</th>
                  <td>{{ order()!.quantity }} {{ order()!.unit }}</td>
                  <th>供应商</th>
                  <td>{{ order()!.supplier || '-' }}</td>
                </tr>
                <tr>
                  <th>计划日期</th>
                  <td>{{ order()!.plan_date || '-' }}</td>
                  <th>截止日期</th>
                  <td [ngClass]="{'text-red':order()!.is_overdue}">
                    {{ order()!.deadline || '-' }}
                    <span *ngIf="order()!.is_overdue" class="text-red">(已逾期)</span>
                  </td>
                </tr>
                <tr>
                  <th>检验结果</th>
                  <td>
                    <ng-container *ngIf="order()!.inspection_result_name">{{ order()!.inspection_result_name }}</ng-container>
                    <span class="text-red" *ngIf="!order()!.inspection_result && (canCorrect() || canProcess())">⚠️ 缺项 - 可补正</span>
                    <span class="text-muted" *ngIf="!order()!.inspection_result && !(canCorrect() || canProcess())">未填写</span>
                  </td>
                  <th>不良判定</th>
                  <td>
                    <ng-container *ngIf="order()!.defect_judgment_name">{{ order()!.defect_judgment_name }}</ng-container>
                    <span class="text-red" *ngIf="!order()!.defect_judgment && (canCorrect() || canProcess())">⚠️ 缺项 - 可补正</span>
                    <span class="text-muted" *ngIf="!order()!.defect_judgment && !(canCorrect() || canProcess())">未填写</span>
                  </td>
                </tr>
                <tr>
                  <th>是否缺材料</th>
                  <td [ngClass]="order()!.lack_material ? 'text-red':'text-green'">
                    {{ order()!.lack_material ? '是' : '否' }}
                  </td>
                  <th>批次号</th>
                  <td>{{ order()!.batch_no || '-' }}</td>
                </tr>
                <tr>
                  <th>异常原因</th>
                  <td colspan="3">
                    <span class="text-red" *ngIf="order()!.abnormal_reason">{{ order()!.abnormal_reason }}</span>
                    <span class="text-muted" *ngIf="!order()!.abnormal_reason">- 无 -</span>
                  </td>
                </tr>
                <tr>
                  <th>证据说明</th>
                  <td colspan="3">{{ order()!.evidence || '（未填写）' }}</td>
                </tr>
                <tr>
                  <th>备注</th>
                  <td colspan="3">{{ order()!.remark || '-' }}</td>
                </tr>
              </tbody>
            </table>

            <div *ngIf="order()!.previous_comment || order()!.previous_handler_name"
                 style="margin-top:14px;padding:12px;background:#fdf6ec;border-left:3px solid #e6a23c;border-radius:4px;">
              <div class="text-sm" style="color:#b88230;">
                <strong>💬 上一处理人意见</strong>
                <span class="text-muted" *ngIf="order()!.previous_handler_name">
                  — {{ order()!.previous_handler_name }}
                  <span class="tag tag-gray">{{ order()!.previous_handler_role }}</span>
                </span>
              </div>
              <div style="margin-top:6px;">{{ order()!.previous_comment || '（无意见）' }}</div>
              <div class="text-sm" *ngIf="order()!.audit_remark" style="margin-top:6px;color:#b88230;">
                📝 审计备注：{{ order()!.audit_remark }}
              </div>
            </div>
          </div>

          <div class="card mb-16">
            <h3 style="font-size:15px;margin-bottom:12px;">📎 附件 ({{ order()!.attachments?.length || 0 }})</h3>
            <div *ngIf="!order()!.attachments?.length" class="text-muted text-sm">暂无附件</div>
            <div *ngFor="let a of order()!.attachments || []"
                 style="padding:10px 12px;border-bottom:1px dashed #ebeef5;border-radius:4px;margin-bottom:4px;"
                 [style.background]="fileExists(a) ? '#f7faff' : '#fff7e6'">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
                <div style="display:flex;align-items:center;gap:6px;">
                  <span [class]="fileIconClass(a.file_name)">{{ fileIcon(a.file_name) }}</span>
                  <a [href]="attachSvc.downloadUrl(a.id)"
                     target="_blank"
                     download
                     style="font-size:13px;font-weight:500;color:#409eff;">
                    {{ a.file_name }}
                  </a>
                  <span class="tag" [class.tag-green]="fileExists(a)" [class.tag-orange]="!fileExists(a)" style="font-size:11px;">
                    {{ fileExists(a) ? '可下载' : '文件缺失' }}
                  </span>
                </div>
                <div style="display:flex;gap:4px;align-items:center;">
                  <a [href]="attachSvc.downloadUrl(a.id)"
                     target="_blank"
                     download
                     class="btn-default btn-sm" style="background:#ecf5ff;color:#409eff;border-color:#b3d8ff;">⬇ 下载</a>
                  <button class="btn-default btn-sm"
                          *ngIf="auth.user()?.id === a.upload_user_id || auth.hasRole('manager')"
                          (click)="deleteAttach(a.id)">删除</button>
                </div>
              </div>
              <div class="text-sm text-muted" style="margin-top:4px;">
                {{ formatSize(a.file_size) }} · {{ a.upload_user_name }} ·
                <span class="tag tag-gray">{{ stageLabel(a.stage) }}</span>
                · {{ a.created_at | slice:0:16 }}
                <span *ngIf="a.file_type" style="margin-left:6px;">({{ a.file_type }})</span>
              </div>
            </div>
          </div>
        </div>

        <div class="card">
          <h3 style="font-size:15px;margin-bottom:12px;">📜 处理轨迹 / 审计留痕</h3>
          <div class="timeline">
            <div *ngFor="let t of order()!.audit_trails || []" class="timeline-item"
                 [class.done]="true"
                 [style.border-left-color]="isBatchAction(t.action_type) ? (isBatchFailed(t.action_type) ? '#f56c6c' : '#67c23a') : '#409eff'"
                 [style.background]="isBatchAction(t.action_type) ? (isBatchFailed(t.action_type) ? '#fef0f0' : '#f0f9eb') : 'transparent'">
              <div class="flex-between" style="margin-bottom:4px;">
                <div>
                  <span class="tag"
                        [ngClass]="{
                          'tag-red': isBatchFailed(t.action_type),
                          'tag-green': isBatchAction(t.action_type) && !isBatchFailed(t.action_type),
                          'tag-blue': !isBatchAction(t.action_type)
                        }">
                    {{ isBatchAction(t.action_type) ? '📦 ' : '' }}{{ t.action_type }}
                  </span>
                  <span *ngIf="t.old_status || t.new_status" class="text-sm text-muted" style="margin-left:6px;">
                    <ng-container *ngIf="t.old_status">{{ getStatusLabel(t.old_status) }} →</ng-container>
                    {{ getStatusLabel(t.new_status) }}
                  </span>
                  <span *ngIf="isBatchFailed(t.action_type) && t.abnormal_reason"
                        class="tag tag-red" style="margin-left:6px;">
                    ❌ {{ t.abnormal_reason | slice:0:40 }}
                  </span>
                  <span class="text-sm" style="margin-left:8px;">
                    <strong>{{ t.action_user_name || t.user_name }}</strong>
                    <span class="tag tag-gray">
                      {{ getRoleLabel(t.action_user_role || t.user_role) }}
                    </span>
                  </span>
                </div>
                <span class="text-sm text-muted">{{ t.created_at | slice:0:19 }}</span>
              </div>
              <div *ngIf="t.comment"
                   style="font-size:13px;"
                   [ngClass]="isBatchFailed(t.action_type) ? 'text-red' : 'color:#606266;'">
                💬 {{ t.comment }}
              </div>
              <div *ngIf="t.abnormal_reason && !isBatchFailed(t.action_type)" style="font-size:13px;color:#f56c6c;">
                ⚠️ 异常原因：{{ t.abnormal_reason }}
              </div>
              <div *ngIf="t.correction_detail" style="font-size:13px;color:#e6a23c;">
                ✏️ 补正内容：{{ t.correction_detail }}
              </div>
            </div>
          </div>
        </div>
      </ng-container>
    </div>

    <div *ngIf="actionMode()" class="modal-mask" (click.self)="closeAction()">
      <div class="modal">
        <div class="modal-header">
          <span>{{ actionTitle() }}</span>
          <span style="cursor:pointer;color:#909399;" (click)="closeAction()">✕</span>
        </div>
        <div class="modal-body">
          <ng-container [ngSwitch]="actionMode()">
            <ng-container *ngSwitchCase="'correct'">
              <p class="text-sm text-orange mb-12">
                ⚠️ 补正操作会留痕，修改内容会出现在处理轨迹中。来料检验或不良判定缺项时请在此补正。
              </p>
              <div class="form-row">
                <label>物料名称</label>
                <input [(ngModel)]="actionForm.material_name" [value]="order()!.material_name" />
              </div>
              <div class="form-row">
                <label>物料编码</label>
                <input [(ngModel)]="actionForm.material_code" [value]="order()!.material_code" />
              </div>
              <div class="form-row">
                <label>供应商</label>
                <input [(ngModel)]="actionForm.supplier" [value]="order()!.supplier" />
              </div>
              <div class="form-row">
                <label>数量</label>
                <input type="number" [(ngModel)]="actionForm.quantity" [value]="order()!.quantity" />
              </div>
              <div class="form-row">
                <label>检验结果</label>
                <select [(ngModel)]="actionForm.inspection_result">
                  <option [ngValue]="order()!.inspection_result || null">不修改</option>
                  <option *ngFor="let r of results" [value]="r.key">{{ r.label }}</option>
                </select>
              </div>
              <div class="form-row">
                <label>不良判定</label>
                <select [(ngModel)]="actionForm.defect_judgment">
                  <option [ngValue]="order()!.defect_judgment || null">不修改</option>
                  <option *ngFor="let d of defects" [value]="d.key">{{ d.label }}</option>
                </select>
              </div>
              <div class="form-row">
                <label>缺材料</label>
                <select [(ngModel)]="actionForm.lack_material">
                  <option [ngValue]="0">否</option>
                  <option [ngValue]="1">是</option>
                </select>
              </div>
              <div class="form-row">
                <label>异常原因</label>
                <textarea [(ngModel)]="actionForm.abnormal_reason"
                          [value]="order()!.abnormal_reason || ''"></textarea>
              </div>
              <div class="form-row">
                <label>证据说明</label>
                <textarea [(ngModel)]="actionForm.evidence" [value]="order()!.evidence || ''"></textarea>
              </div>
              <div class="form-row">
                <label class="required">补正说明</label>
                <textarea [(ngModel)]="actionForm.comment" placeholder="请说明补正原因（必填，将在审计轨迹中展示）"></textarea>
              </div>
            </ng-container>

            <ng-container *ngSwitchCase="'process'">
              <p class="text-sm text-blue mb-12">
                ℹ️ 车间主任处理来料检验、不良判定或登记，提交后进入厂务经理复核阶段。
                来料检验单登记前必须完成检验和不良判定两项都需齐全。
              </p>
              <div *ngIf="order()!.business_line === 'inspection'" class="form-row">
                <label class="required">检验结果</label>
                <select [(ngModel)]="actionForm.inspection_result">
                  <option value="">请选择</option>
                  <option *ngFor="let r of results" [value]="r.key">{{ r.label }}</option>
                </select>
              </div>
              <div *ngIf="order()!.business_line === 'defect'" class="form-row">
                <label class="required">不良判定</label>
                <select [(ngModel)]="actionForm.defect_judgment">
                  <option value="">请选择</option>
                  <option *ngFor="let d of defects" [value]="d.key">{{ d.label }}</option>
                </select>
              </div>
              <div *ngIf="order()!.business_line === 'registration'">
                <div class="form-row">
                  <label class="required">检验结果</label>
                  <select [(ngModel)]="actionForm.inspection_result">
                    <option value="">请选择（登记前必须完成检验）</option>
                    <option *ngFor="let r of results" [value]="r.key">{{ r.label }}</option>
                  </select>
                </div>
                <div class="form-row">
                  <label class="required">不良判定</label>
                  <select [(ngModel)]="actionForm.defect_judgment">
                    <option value="">请选择（登记前必须完成判定核对）</option>
                    <option *ngFor="let d of defects" [value]="d.key">{{ d.label }}</option>
                  </select>
                </div>
              </div>
              <div class="form-row">
                <label>异常原因</label>
                <textarea [(ngModel)]="actionForm.abnormal_reason"></textarea>
              </div>
              <div class="form-row">
                <label>证据说明</label>
                <textarea [(ngModel)]="actionForm.evidence"></textarea>
              </div>
              <div class="form-row">
                <label class="required">处理意见</label>
                <textarea [(ngModel)]="actionForm.comment" placeholder="请填写处理意见（必填）"></textarea>
              </div>
              <div class="form-row" *ngIf="order()!.is_concurrent_conflict" style="background:#fff3cd;padding:10px 14px;border-radius:4px;">
                <div style="color:#856404;">
                  ⚠️ 该单据有并发冲突记录，当前版本 v{{ order()!.conflict_version }}，请确认无他人未更新
                </div>
              </div>
            </ng-container>

            <ng-container *ngSwitchCase="'review'">
              <p class="text-sm text-green mb-12">
                ✅ 厂务经理复核通过后同步 ERP，单据状态变为“已同步”，完成闭环。
              </p>
              <div class="form-row">
                <label>审计备注</label>
                <textarea [(ngModel)]="actionForm.audit_remark" placeholder="可填写审计备注（选填）"></textarea>
              </div>
              <div class="form-row">
                <label class="required">复核意见</label>
                <textarea [(ngModel)]="actionForm.comment" placeholder="请填写复核同步意见（必填）"></textarea>
              </div>
            </ng-container>

            <ng-container *ngSwitchCase="'return'">
              <p class="text-sm text-red mb-12">↩️ 退回后状态变回“待审核”，由车间主任重新处理。</p>
              <div class="form-row">
                <label class="required">退回原因</label>
                <textarea [(ngModel)]="actionForm.audit_remark" placeholder="请填写退回原因（必填）"></textarea>
              </div>
              <div class="form-row">
                <label class="required">意见</label>
                <textarea [(ngModel)]="actionForm.comment" placeholder="请填写详细意见"></textarea>
              </div>
            </ng-container>

            <ng-container *ngSwitchCase="'upload'">
              <div class="form-row">
                <label class="required">文件</label>
                <input type="file" #fileInput (change)="onFileChange($event)"
                       accept=".jpg,.jpeg,.png,.pdf,.xlsx,.xls,.doc,.docx" />
              </div>
              <div class="form-row">
                <label>阶段</label>
                <select [(ngModel)]="uploadStage">
                  <option value="attachment">一般附件</option>
                  <option value="create">创建阶段</option>
                  <option value="process">处理阶段</option>
                  <option value="correction">补正阶段</option>
                  <option value="review">复核阶段</option>
                </select>
              </div>
              <div *ngIf="uploadFile()" class="text-sm" style="margin-left:116px;">
                已选：{{ uploadFile()!.name }} ({{ (uploadFile()!.size/1024).toFixed(1) }} KB)
              </div>
            </ng-container>
          </ng-container>
        </div>
        <div class="modal-footer">
          <button class="btn-default" (click)="closeAction()">取消</button>
          <button [ngClass]="actionBtnClass()"
                  [disabled]="submitting()"
                  (click)="submitAction()">
            {{ submitting() ? '提交中...' : actionBtnText() }}
          </button>
        </div>
      </div>
    </div>
  `
})
export class DetailComponent implements OnInit {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private orderSvc = inject(OrderService);
  attachSvc = inject(AttachmentService);
  auth = inject(AuthService);
  private toast = inject(ToastService);

  STATUS_LABEL = STATUS_LABEL;
  ROLE_LABEL = ROLE_LABEL;
  STATUS_TAG_CLASS = STATUS_TAG_CLASS;

  orderId = 0;
  loading = signal(false);
  submitting = signal(false);
  order = signal<InspectionOrder | null>(null);
  relatedBatch = signal<any>(null);
  batchItemStatus = signal<'success' | 'failed' | null>(null);
  batchItemReason = signal<string>('');

  actionMode = signal<ActionMode>(null);
  actionForm: any = {};
  uploadFile = signal<File | null>(null);
  uploadStage = 'attachment';
  @ViewChild('fileInput') fileInput!: ElementRef;

  results = Object.entries(RESULT_LABEL).map(([key, label]) => ({ key, label }));
  defects = Object.entries(DEFECT_LABEL).map(([key, label]) => ({ key, label }));

  getStatusLabel(key: string) { return (STATUS_LABEL as any)[key] || key; }
  getRoleLabel(key: string) { return (ROLE_LABEL as any)[key] || key; }

  ngOnInit() {
    this.orderId = Number(this.route.snapshot.params['id']);
    this.fetchDetail();
    this.route.queryParams.subscribe(p => {
      if (p['refresh']) {
        setTimeout(() => this.fetchDetail(), 100);
      }
      if (p['batch_no']) {
        this.fetchRelatedBatch(p['batch_no']);
      } else {
        this.relatedBatch.set(null);
        this.batchItemStatus.set(null);
        this.batchItemReason.set('');
      }
    });
  }

  fetchRelatedBatch(batchNo: string) {
    this.orderSvc.listBatchRecords({ batch_no: batchNo, page: 1, page_size: 1 }).subscribe({
      next: (res: any) => {
        if (res.code === 0 && res.data && res.data.length > 0) {
          const rec = res.data[0];
          this.relatedBatch.set(rec);
          const failed = (rec.fail_details_parsed || []).find((f: any) => f.id === this.orderId);
          const success = (rec.success_details_parsed || []).find((s: any) => s.id === this.orderId);
          if (failed) {
            this.batchItemStatus.set('failed');
            this.batchItemReason.set(failed.reason || '');
          } else if (success) {
            this.batchItemStatus.set('success');
            this.batchItemReason.set('');
          }
        }
      }
    });
  }

  fetchDetail() {
    this.loading.set(true);
    this.orderSvc.get(this.orderId).subscribe({
      next: res => {
        this.loading.set(false);
        if (res.code === 0) this.order.set(res.data);
      },
      error: () => this.loading.set(false)
    });
  }

  canCorrect() {
    if (!this.order()) return false;
    return this.auth.hasRole('planner') &&
      ['pending', 'returned'].includes(this.order()!.status);
  }
  canProcess() {
    if (!this.order()) return false;
    return this.auth.hasRole('director') && this.order()!.status === 'pending';
  }
  canReview() {
    if (!this.order()) return false;
    return this.auth.hasRole('manager') && this.order()!.status === 'approved';
  }
  canReturn() {
    if (!this.order()) return false;
    return this.auth.hasRole('manager') && this.order()!.status === 'approved';
  }

  latestProcessedAt() {
    const audits = this.order()?.audit_trails || [];
    const a = audits.find(x => x.action_type?.includes('处理') || x.action_type?.includes('判定')) ||
               audits[1];
    return a ? a.created_at.slice(0, 16) : '';
  }
  latestReviewedAt() {
    const audits = this.order()?.audit_trails || [];
    const a = audits.find(x => x.action_type === '复核同步');
    return a ? a.created_at.slice(0, 16) : '';
  }

  openAction(mode: ActionMode) {
    this.actionMode.set(mode);
    this.actionForm = {};
    this.uploadFile.set(null);
  }
  closeAction() {
    this.actionMode.set(null);
    this.actionForm = {};
  }

  actionTitle() {
    switch (this.actionMode()) {
      case 'correct': return '✏️ 补正单据';
      case 'process': return '📝 处理检验 / 不良判定';
      case 'review': return '✅ 厂务复核并同步';
      case 'return': return '↩️ 退回重新处理';
      case 'upload': return '📎 上传附件';
      default: return '';
    }
  }
  actionBtnClass() {
    switch (this.actionMode()) {
      case 'correct': return 'btn-warning';
      case 'process': return 'btn-primary';
      case 'review': return 'btn-success';
      case 'return': return 'btn-danger';
      case 'upload': return 'btn-primary';
      default: return 'btn-default';
    }
  }
  actionBtnText() {
    switch (this.actionMode()) {
      case 'correct': return '确认补正';
      case 'process': return '提交处理';
      case 'review': return '复核通过并同步';
      case 'return': return '确认退回';
      case 'upload': return '上传';
      default: return '提交';
    }
  }

  onFileChange(e: any) {
    const f = e.target.files?.[0];
    if (f) this.uploadFile.set(f);
  }

  submitAction() {
    if (!this.order()) return;
    const mode = this.actionMode();
    if (!mode) return;

    if (mode === 'upload') {
      if (!this.uploadFile()) {
        this.toast.warning('请选择文件');
        return;
      }
      this.submitting.set(true);
      this.attachSvc.upload(this.orderId, this.uploadFile()!, this.uploadStage).subscribe({
        next: res => {
          this.submitting.set(false);
          if (res.code === 0) {
            this.toast.success('上传成功');
            this.closeAction();
            this.fetchDetail();
          }
        },
        error: () => this.submitting.set(false)
      });
      return;
    }

    this.submitting.set(true);
    const form = this.actionForm;

    const done = () => {
      this.submitting.set(false);
      this.closeAction();
      this.fetchDetail();
    };

    switch (mode) {
      case 'correct':
        if (!form.comment) { this.toast.warning('请填写补正说明'); this.submitting.set(false); return; }
        this.orderSvc.correct(this.orderId, form).subscribe({
          next: res => {
            if (res.code === 0) {
              this.toast.success(res.message || '补正成功');
              done();
            }
          },
          error: () => this.submitting.set(false)
        });
        break;
      case 'process':
        if (!form.comment) { this.toast.warning('请填写处理意见'); this.submitting.set(false); return; }
        if (this.order()!.is_concurrent_conflict) form.conflict_version = this.order()!.conflict_version;
        this.orderSvc.process(this.orderId, form).subscribe({
          next: res => {
            if (res.code === 0) {
              this.toast.success(res.message || '处理成功');
              done();
            }
          },
          error: err => {
            this.submitting.set(false);
            if (err.status === 409) {
              this.toast.error('并发冲突：请刷新页面后重试');
            }
          }
        });
        break;
      case 'review':
        if (!form.comment) { this.toast.warning('请填写复核意见'); this.submitting.set(false); return; }
        this.orderSvc.review(this.orderId, form).subscribe({
          next: res => {
            if (res.code === 0) {
              this.toast.success(res.message || '复核通过并同步成功');
              done();
            }
          },
          error: () => this.submitting.set(false)
        });
        break;
      case 'return':
        if (!form.audit_remark || !form.comment) { this.toast.warning('请填写退回原因和意见'); this.submitting.set(false); return; }
        this.orderSvc.returnOrder(this.orderId, form).subscribe({
          next: res => {
            if (res.code === 0) {
              this.toast.success(res.message || '已退回');
              done();
            }
          },
          error: () => this.submitting.set(false)
        });
        break;
    }
  }

  deleteAttach(id: number) {
    if (!confirm('确认删除该附件？')) return;
    this.attachSvc.remove(id).subscribe(res => {
      if (res.code === 0) {
        this.toast.success('已删除');
        this.fetchDetail();
      }
    });
  }

  fileExists(a: any): boolean {
    return a && a.file_size && a.file_size > 0;
  }
  fileIcon(fn: string): string {
    const ext = (fn || '').split('.').pop()?.toLowerCase() || '';
    if (['pdf'].includes(ext)) return '📕';
    if (['jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp'].includes(ext)) return '🖼️';
    if (['xlsx', 'xls', 'csv'].includes(ext)) return '📊';
    if (['zip', 'rar', '7z', 'tar', 'gz'].includes(ext)) return '🗜️';
    if (['doc', 'docx', 'txt', 'md'].includes(ext)) return '📝';
    if (['mp4', 'mov', 'avi'].includes(ext)) return '🎬';
    return '📄';
  }
  fileIconClass(fn: string): string {
    const ext = (fn || '').split('.').pop()?.toLowerCase() || '';
    if (['pdf'].includes(ext)) return 'tag-red';
    if (['jpg', 'jpeg', 'png', 'gif', 'webp'].includes(ext)) return 'tag-purple';
    if (['xlsx', 'xls', 'csv'].includes(ext)) return 'tag-green';
    if (['zip', 'rar', '7z'].includes(ext)) return 'tag-orange';
    return 'tag-blue';
  }
  stageLabel(stage: string): string {
    const map: Record<string, string> = {
      create: '创建阶段', correction: '补正阶段', process: '处理阶段',
      review: '复核阶段', attachment: '通用附件', upload: '上传'
    };
    return map[stage || ''] || stage || '附件';
  }
  formatSize(bytes: number): string {
    if (!bytes) return '0 B';
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(2) + ' MB';
  }
  isBatchAction(action: string): boolean {
    return typeof action === 'string' && action.includes('批量');
  }
  isBatchFailed(action: string): boolean {
    return this.isBatchAction(action) && action.includes('失败');
  }
}
