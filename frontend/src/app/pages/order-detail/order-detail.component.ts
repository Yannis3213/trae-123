import { Component, OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AfterSaleService } from '../../services/after-sale.service';
import { AuthService } from '../../services/auth.service';
import { AfterSaleOrder, AuditTrail, UserRole } from '../../models/order';

@Component({
  selector: 'app-order-detail',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="page">
      <div class="page-header">
        <button class="btn-back" (click)="goBack()">&larr; 返回列表</button>
        <div class="header-info">
          <h2>售后工单详情</h2>
          <span class="order-no">{{ order?.order_no }}</span>
          <span class="status-tag" [class]="'status-' + order?.status">{{ order?.status }}</span>
        </div>
        <div class="header-actions">
          <button *ngIf="canEdit" class="btn btn-default" (click)="toggleEdit()">
            {{ isEditing ? '取消编辑' : '编辑信息' }}
          </button>
          <button *ngIf="canSubmit" class="btn btn-primary" (click)="submitOrder()">提交审核</button>
          <button *ngIf="canVerifyFulfillment" class="btn btn-primary" (click)="verifyFulfillment()">履约核验</button>
          <button *ngIf="canCityConfirm" class="btn btn-primary" (click)="cityConfirm()">城市确认</button>
          <button *ngIf="canProcess" class="btn btn-primary" (click)="showProcessDialog = true">办理完成</button>
          <button *ngIf="canReturn" class="btn btn-warning" (click)="showReturnDialog = true">退回</button>
          <button *ngIf="canArchive" class="btn btn-success" (click)="archiveOrder()">归档</button>
        </div>
      </div>

      <div class="alerts">
        <div *ngIf="order?.is_overdue" class="alert alert-danger">
          <strong>逾期警告：</strong>该工单已超过截止时间！
        </div>
        <div *ngIf="order?.is_near_deadline && !order?.is_overdue" class="alert alert-warning">
          <strong>临期提醒：</strong>该工单即将到达截止时间，请尽快处理。
        </div>
        <div *ngIf="showMissingMaterialAlert" class="alert alert-warning">
          <strong>缺材料：</strong>{{ order?.missing_materials_reason || '缺少客服回访证据，请补充后再办理。' }}
        </div>
      </div>

      <div class="content">
        <div class="main-col">
          <div class="card">
            <div class="card-title">基本信息</div>
            <div class="card-body">
              <div class="form-grid" *ngIf="!isEditing">
                <div class="form-item">
                  <label>工单标题</label>
                  <div class="value">{{ order?.title }}</div>
                </div>
                <div class="form-item">
                  <label>售后类型</label>
                  <div class="value"><span class="tag type-tag">{{ order?.type }}</span></div>
                </div>
                <div class="form-item">
                  <label>所属小区</label>
                  <div class="value">{{ order?.community_name }}</div>
                </div>
                <div class="form-item">
                  <label>团长</label>
                  <div class="value">{{ order?.group_leader }}</div>
                </div>
                <div class="form-item">
                  <label>客户姓名</label>
                  <div class="value">{{ order?.customer_name }}</div>
                </div>
                <div class="form-item">
                  <label>联系电话</label>
                  <div class="value">{{ order?.customer_phone }}</div>
                </div>
                <div class="form-item">
                  <label>申请金额</label>
                  <div class="value amount">¥{{ order?.amount }}</div>
                </div>
                <div class="form-item">
                  <label>当前处理人</label>
                  <div class="value">{{ order?.current_handler || '-' }}</div>
                </div>
                <div class="form-item full">
                  <label>问题描述</label>
                  <div class="value">{{ order?.description }}</div>
                </div>
              </div>

              <div class="form-grid" *ngIf="isEditing">
                <div class="form-item full">
                  <label>工单标题 *</label>
                  <input type="text" [(ngModel)]="formData.title" />
                </div>
                <div class="form-item">
                  <label>售后类型 *</label>
                  <select [(ngModel)]="formData.type">
                    <option value="缺货替换">缺货替换</option>
                    <option value="退款申请">退款申请</option>
                    <option value="客服回访">客服回访</option>
                  </select>
                </div>
                <div class="form-item">
                  <label>所属小区 *</label>
                  <input type="text" [(ngModel)]="formData.community_name" />
                </div>
                <div class="form-item">
                  <label>团长 *</label>
                  <input type="text" [(ngModel)]="formData.group_leader" />
                </div>
                <div class="form-item">
                  <label>客户姓名 *</label>
                  <input type="text" [(ngModel)]="formData.customer_name" />
                </div>
                <div class="form-item">
                  <label>联系电话 *</label>
                  <input type="text" [(ngModel)]="formData.customer_phone" />
                </div>
                <div class="form-item">
                  <label>申请金额</label>
                  <input type="text" [(ngModel)]="formData.amount" />
                </div>
                <div class="form-item">
                  <label>截止时间</label>
                  <input type="datetime-local" [(ngModel)]="formData.deadline_at" />
                </div>
                <div class="form-item full">
                  <label>问题描述</label>
                  <textarea [(ngModel)]="formData.description" rows="3"></textarea>
                </div>
                <div class="form-item full">
                  <label style="display: flex; align-items: center; gap: 8px;">
                    <input type="checkbox" [(ngModel)]="formData.has_customer_service_evidence" />
                    有客服回访证据
                  </label>
                </div>
                <div class="form-item full" *ngIf="formData.has_customer_service_evidence">
                  <label>客服回访记录</label>
                  <textarea [(ngModel)]="formData.customer_service_note" rows="3" placeholder="请输入客服回访内容..."></textarea>
                </div>
                <div class="form-actions full">
                  <button class="btn btn-default" (click)="toggleEdit()">取消</button>
                  <button class="btn btn-primary" (click)="saveEdit()">保存</button>
                </div>
              </div>
            </div>
          </div>

          <div class="card">
            <div class="card-title">审核进度</div>
            <div class="card-body">
              <div class="progress-bar">
                <div class="step" [class.active]="order">
                  <div class="circle done">1</div>
                  <div class="label">提交申请</div>
                </div>
                <div class="line" [class.done]="order && order.status !== '草稿'"></div>
                <div class="step" [class.active]="order && ['待补正','待办理'].includes(order.status)">
                  <div class="circle" [class.done]="order && order.status !== '草稿' && order.status !== '待补正' && order.fulfillment_verified">2</div>
                  <div class="label">履约+城市确认</div>
                </div>
                <div class="line" [class.done]="order && order.city_manager_confirmed"></div>
                <div class="step" [class.active]="order && order.status === '待办理' && order.city_manager_confirmed">
                  <div class="circle" [class.done]="order && ['待复核','已归档'].includes(order.status)">3</div>
                  <div class="label">审核办理</div>
                </div>
                <div class="line" [class.done]="order && ['待复核','已归档'].includes(order.status)"></div>
                <div class="step" [class.active]="order && order.status === '待复核'">
                  <div class="circle" [class.done]="order && order.status === '已归档'">4</div>
                  <div class="label">复核归档</div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div class="side-col">
          <div class="card">
            <div class="card-title">审计轨迹</div>
            <div class="card-body audit-list">
              <div class="audit-item" *ngFor="let trail of auditTrails">
                <div class="audit-dot"></div>
                <div class="audit-content">
                  <div class="audit-header">
                    <span class="audit-action">{{ trail.action }}</span>
                    <span class="audit-time">{{ formatDate(trail.created_at) }}</span>
                  </div>
                  <div class="audit-meta">
                    <span class="audit-operator">{{ trail.operator }}</span>
                    <span class="audit-role">{{ trail.operator_role }}</span>
                  </div>
                  <div class="audit-remark" *ngIf="trail.remark">{{ trail.remark }}</div>
                  <div class="audit-status" *ngIf="trail.from_status && trail.to_status">
                    {{ trail.from_status }} &rarr; {{ trail.to_status }}
                  </div>
                </div>
              </div>
              <div *ngIf="auditTrails.length === 0" class="empty">暂无审计记录</div>
            </div>
          </div>
        </div>
      </div>

      <div class="dialog-mask" *ngIf="showReturnDialog" (click)="showReturnDialog = false">
        <div class="dialog" (click)="$event.stopPropagation()">
          <h3>退回补正</h3>
          <div class="dialog-body">
            <label>退回原因</label>
            <textarea [(ngModel)]="returnReason" rows="4" placeholder="请输入退回原因，如：缺少客服回访证据..."></textarea>
            <label>备注说明</label>
            <textarea [(ngModel)]="returnRemark" rows="3" placeholder="补充说明（可选）"></textarea>
          </div>
          <div class="dialog-footer">
            <button class="btn btn-default" (click)="showReturnDialog = false">取消</button>
            <button class="btn btn-warning" (click)="confirmReturn()">确认退回</button>
          </div>
        </div>
      </div>

      <div class="dialog-mask" *ngIf="showProcessDialog" (click)="showProcessDialog = false">
        <div class="dialog" (click)="$event.stopPropagation()">
          <h3>办理确认</h3>
          <div class="dialog-body">
            <div *ngIf="order && !order.has_customer_service_evidence" class="alert alert-warning" style="margin-bottom: 16px;">
              <strong>注意：</strong>该工单缺少客服回访证据，办理前请确认已补充材料。
            </div>
            <label>办理备注</label>
            <textarea [(ngModel)]="processRemark" rows="3" placeholder="请输入办理备注（可选）"></textarea>
          </div>
          <div class="dialog-footer">
            <button class="btn btn-default" (click)="showProcessDialog = false">取消</button>
            <button class="btn btn-primary" (click)="confirmProcess()">确认办理</button>
          </div>
        </div>
      </div>
    </div>
  `,
  styles: [
    `
    .page { background: white; border-radius: 8px; padding: 20px; }
    .page-header {
      display: flex;
      align-items: center;
      gap: 16px;
      margin-bottom: 20px;
      padding-bottom: 16px;
      border-bottom: 1px solid #ebeef5;
    }
    .btn-back {
      background: none;
      border: none;
      color: #409eff;
      cursor: pointer;
      font-size: 14px;
      padding: 6px 0;
    }
    .header-info {
      display: flex;
      align-items: center;
      gap: 12px;
      flex: 1;
    }
    .header-info h2 { margin: 0; font-size: 18px; color: #303133; }
    .order-no { color: #909399; font-size: 13px; font-family: monospace; }
    .status-tag {
      display: inline-block;
      padding: 4px 10px;
      border-radius: 4px;
      font-size: 12px;
      background: #f4f4f5;
      color: #909399;
    }
    .status-草稿 { background: #f4f4f5; color: #909399; }
    .status-待补正 { background: #fdf6ec; color: #e6a23c; }
    .status-待办理 { background: #ecf5ff; color: #409eff; }
    .status-待复核 { background: #f0f9eb; color: #67c23a; }
    .status-已归档 { background: #f4f4f5; color: #909399; }
    .status-已退回 { background: #fef0f0; color: #f56c6c; }

    .header-actions { display: flex; gap: 10px; flex-wrap: wrap; justify-content: flex-end; }

    .alerts { margin-bottom: 16px; display: flex; flex-direction: column; gap: 8px; }
    .alert {
      padding: 12px 16px;
      border-radius: 4px;
      font-size: 13px;
    }
    .alert-danger { background: #fef0f0; color: #f56c6c; border: 1px solid #fbc4c4; }
    .alert-warning { background: #fdf6ec; color: #e6a23c; border: 1px solid #f5dab1; }

    .content { display: flex; gap: 20px; }
    .main-col { flex: 1; display: flex; flex-direction: column; gap: 16px; }
    .side-col { width: 380px; }

    .card {
      background: white;
      border: 1px solid #ebeef5;
      border-radius: 6px;
    }
    .card-title {
      padding: 12px 16px;
      font-size: 14px;
      font-weight: 500;
      color: #303133;
      border-bottom: 1px solid #ebeef5;
      background: #fafafa;
    }
    .card-body { padding: 16px; }

    .form-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 16px;
    }
    .form-item.full { grid-column: 1 / -1; }
    .form-item label {
      display: block;
      font-size: 13px;
      color: #606266;
      margin-bottom: 6px;
    }
    .form-item .value {
      font-size: 14px;
      color: #303133;
    }
    .form-item .amount { color: #f56c6c; font-weight: 500; font-size: 16px; }
    .form-item input,
    .form-item select,
    .form-item textarea {
      width: 100%;
      padding: 8px 10px;
      border: 1px solid #dcdfe6;
      border-radius: 4px;
      font-size: 13px;
      box-sizing: border-box;
    }
    .form-actions {
      display: flex;
      justify-content: flex-end;
      gap: 10px;
      padding-top: 8px;
    }

    .tag { display: inline-block; padding: 2px 8px; border-radius: 4px; font-size: 12px; }
    .type-tag { background: #f0f9eb; color: #67c23a; }

    .progress-bar {
      display: flex;
      align-items: flex-start;
      padding: 20px 0;
    }
    .step {
      flex: 1;
      display: flex;
      flex-direction: column;
      align-items: center;
      text-align: center;
      position: relative;
    }
    .circle {
      width: 32px;
      height: 32px;
      border-radius: 50%;
      background: #f0f0f0;
      color: #c0c4cc;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 14px;
      margin-bottom: 8px;
    }
    .circle.done { background: #67c23a; color: white; }
    .step.active .circle { background: #409eff; color: white; }
    .label { font-size: 12px; color: #909399; }
    .step.active .label { color: #409eff; font-weight: 500; }
    .line {
      position: absolute;
      top: 16px;
      left: 50%;
      right: -50%;
      height: 2px;
      background: #f0f0f0;
      z-index: 0;
    }
    .line.done { background: #67c23a; }
    .step:last-child .line { display: none; }

    .audit-list { max-height: 500px; overflow-y: auto; }
    .audit-item {
      display: flex;
      gap: 12px;
      padding-bottom: 16px;
      margin-bottom: 16px;
      border-bottom: 1px solid #f0f0f0;
      position: relative;
    }
    .audit-item:last-child { border-bottom: none; margin-bottom: 0; }
    .audit-dot {
      width: 10px;
      height: 10px;
      border-radius: 50%;
      background: #409eff;
      margin-top: 4px;
      flex-shrink: 0;
    }
    .audit-content { flex: 1; }
    .audit-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 4px;
    }
    .audit-action { font-size: 14px; font-weight: 500; color: #303133; }
    .audit-time { font-size: 12px; color: #c0c4cc; }
    .audit-meta {
      font-size: 12px;
      color: #909399;
      margin-bottom: 6px;
    }
    .audit-operator { margin-right: 8px; }
    .audit-role {
      background: #ecf5ff;
      color: #409eff;
      padding: 1px 6px;
      border-radius: 3px;
      font-size: 11px;
    }
    .audit-remark {
      font-size: 13px;
      color: #606266;
      margin-bottom: 4px;
    }
    .audit-status {
      font-size: 12px;
      color: #909399;
    }

    .empty { text-align: center; color: #c0c4cc; padding: 20px 0; }

    .btn {
      padding: 8px 16px;
      border-radius: 4px;
      cursor: pointer;
      font-size: 13px;
      border: 1px solid transparent;
    }
    .btn-primary { background: #409eff; color: white; border-color: #409eff; }
    .btn-primary:hover { background: #66b1ff; }
    .btn-warning { background: #e6a23c; color: white; border-color: #e6a23c; }
    .btn-warning:hover { background: #ebb563; }
    .btn-success { background: #67c23a; color: white; border-color: #67c23a; }
    .btn-success:hover { background: #85ce61; }
    .btn-default { background: white; color: #606266; border-color: #dcdfe6; }
    .btn-default:hover { color: #409eff; border-color: #c6e2ff; background: #ecf5ff; }

    .dialog-mask {
      position: fixed;
      top: 0; left: 0; right: 0; bottom: 0;
      background: rgba(0,0,0,0.5);
      display: flex;
      align-items: center;
      justify-content: center;
      z-index: 1000;
    }
    .dialog {
      background: white;
      border-radius: 8px;
      width: 440px;
      padding: 20px;
    }
    .dialog h3 { margin: 0 0 16px; font-size: 16px; color: #303133; }
    .dialog-body label { display: block; font-size: 13px; color: #606266; margin-bottom: 6px; margin-top: 12px; }
    .dialog-body label:first-child { margin-top: 0; }
    .dialog-body textarea {
      width: 100%;
      padding: 8px 10px;
      border: 1px solid #dcdfe6;
      border-radius: 4px;
      font-size: 13px;
      box-sizing: border-box;
      resize: vertical;
    }
    .dialog-footer {
      margin-top: 20px;
      display: flex;
      justify-content: flex-end;
      gap: 10px;
    }
    `,
  ],
})
export class OrderDetailComponent implements OnInit {
  orderId = 0;
  order: AfterSaleOrder | null = null;
  auditTrails: AuditTrail[] = [];

  isEditing = false;
  formData: any = {};

  showReturnDialog = false;
  returnReason = '';
  returnRemark = '';

  showProcessDialog = false;
  processRemark = '';

  userRole: UserRole | null = null;

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private afterSaleService: AfterSaleService,
    private authService: AuthService
  ) {}

  ngOnInit(): void {
    const user = this.authService.getCurrentUser();
    this.userRole = user?.role || null;

    this.route.params.subscribe((params) => {
      this.orderId = Number(params['id']);
      this.loadDetail();
    });
  }

  get showMissingMaterialAlert(): boolean {
    if (!this.order) return false;
    if (this.order.status === '草稿' || this.order.status === '已归档') return false;
    return !this.order.has_customer_service_evidence;
  }

  get canEdit(): boolean {
    if (!this.order) return false;
    if (this.userRole === '团长运营') {
      return ['草稿', '已退回', '待补正'].includes(this.order.status);
    }
    if (this.userRole === '售后登记员') {
      return this.order.status === '待补正';
    }
    return false;
  }

  get canSubmit(): boolean {
    if (!this.order) return false;
    return (
      this.userRole === '团长运营' &&
      ['草稿', '已退回', '待补正'].includes(this.order.status)
    );
  }

  get canVerifyFulfillment(): boolean {
    if (!this.order) return false;
    return (
      this.userRole === '履约专员' &&
      this.order.status === '待办理' &&
      !this.order.fulfillment_verified
    );
  }

  get canCityConfirm(): boolean {
    if (!this.order) return false;
    return (
      this.userRole === '城市经理' &&
      this.order.status === '待办理' &&
      this.order.fulfillment_verified &&
      !this.order.city_manager_confirmed
    );
  }

  get canProcess(): boolean {
    if (!this.order) return false;
    if (this.userRole === '售后审核主管') {
      return (
        this.order.status === '待办理' &&
        this.order.fulfillment_verified &&
        this.order.city_manager_confirmed
      );
    }
    if (this.userRole === '售后登记员') {
      return this.order.status === '待补正';
    }
    return false;
  }

  get canReturn(): boolean {
    if (!this.order) return false;
    if (this.userRole === '售后审核主管') {
      return (
        this.order.status === '待办理' &&
        this.order.fulfillment_verified &&
        this.order.city_manager_confirmed
      );
    }
    if (this.userRole === '社区团购平台复核负责人') {
      return this.order.status === '待复核';
    }
    return false;
  }

  get canArchive(): boolean {
    if (!this.order) return false;
    return this.userRole === '社区团购平台复核负责人' && this.order.status === '待复核';
  }

  loadDetail(): void {
    this.afterSaleService.getOrderDetail(this.orderId).subscribe({
      next: (res) => {
        this.order = res.order;
        this.auditTrails = res.audit_trails;
        this.formData = { ...res.order };
      },
      error: (err) => {
        console.error('加载详情失败', err);
        alert('加载详情失败');
      },
    });
  }

  toggleEdit(): void {
    if (this.isEditing) {
      this.isEditing = false;
      this.formData = { ...this.order };
    } else {
      this.isEditing = true;
    }
  }

  saveEdit(): void {
    this.afterSaleService
      .updateOrder(this.orderId, { ...this.formData, version: this.order?.version })
      .subscribe({
        next: () => {
          this.isEditing = false;
          this.loadDetail();
        },
        error: (err) => {
          if (err.status === 409) {
            alert('并发冲突：该工单已被其他人修改，请刷新后重试。');
          } else {
            alert('保存失败：' + (err.error?.detail || err.message));
          }
        },
      });
  }

  submitOrder(): void {
    if (!confirm('确定提交该工单吗？')) return;
    this.afterSaleService.submitOrder(this.orderId, this.order?.version || 1).subscribe({
      next: () => {
        this.loadDetail();
      },
      error: (err) => {
        if (err.status === 409) {
          alert('并发冲突：该工单已被其他人修改，请刷新后重试。');
        } else {
          alert('提交失败：' + (err.error?.detail || err.message));
        }
      },
    });
  }

  verifyFulfillment(): void {
    if (!confirm('确认核验通过吗？')) return;
    this.afterSaleService.verifyFulfillment(this.orderId, this.order?.version || 1).subscribe({
      next: () => {
        this.loadDetail();
      },
      error: (err) => {
        if (err.status === 409) {
          alert('并发冲突：该工单已被其他人修改，请刷新后重试。');
        } else {
          alert('核验失败：' + (err.error?.detail || err.message));
        }
      },
    });
  }

  cityConfirm(): void {
    if (!confirm('确认城市经理确认通过吗？')) return;
    this.afterSaleService.cityManagerConfirm(this.orderId, this.order?.version || 1).subscribe({
      next: () => {
        this.loadDetail();
      },
      error: (err) => {
        if (err.status === 409) {
          alert('并发冲突：该工单已被其他人修改，请刷新后重试。');
        } else {
          alert('确认失败：' + (err.error?.detail || err.message));
        }
      },
    });
  }

  confirmProcess(): void {
    this.afterSaleService.processOrder(this.orderId, this.order?.version || 1, this.processRemark).subscribe({
      next: () => {
        this.showProcessDialog = false;
        this.processRemark = '';
        this.loadDetail();
      },
      error: (err) => {
        if (err.status === 409) {
          alert('并发冲突：该工单已被其他人修改，请刷新后重试。');
        } else {
          alert('办理失败：' + (err.error?.detail || err.message));
        }
      },
    });
  }

  confirmReturn(): void {
    if (!this.returnReason) {
      alert('请填写退回原因');
      return;
    }
    this.afterSaleService
      .returnOrder(this.orderId, this.order?.version || 1, {
        missing_reason: this.returnReason,
        remark: this.returnRemark,
      })
      .subscribe({
        next: () => {
          this.showReturnDialog = false;
          this.returnReason = '';
          this.returnRemark = '';
          this.loadDetail();
        },
        error: (err) => {
          if (err.status === 409) {
            alert('并发冲突：该工单已被其他人修改，请刷新后重试。');
          } else {
            alert('退回失败：' + (err.error?.detail || err.message));
          }
        },
      });
  }

  archiveOrder(): void {
    if (!confirm('确认归档该工单吗？')) return;
    this.afterSaleService.archiveOrder(this.orderId, this.order?.version || 1).subscribe({
      next: () => {
        this.loadDetail();
      },
      error: (err) => {
        if (err.status === 409) {
          alert('并发冲突：该工单已被其他人修改，请刷新后重试。');
        } else {
          alert('归档失败：' + (err.error?.detail || err.message));
        }
      },
    });
  }

  goBack(): void {
    this.router.navigate(['/orders']);
  }

  formatDate(dateStr: string): string {
    const d = new Date(dateStr);
    return d.toLocaleString('zh-CN', {
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  }
}
