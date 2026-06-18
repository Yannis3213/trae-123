import { Component, OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { DeliveryOrder, DeliveryStatus, Attachment, AuditTrail, User } from '../../models';
import { DeliveryService, DeliveryDetailResponse, ValidateResponse } from '../../services/delivery.service';
import { AuthService } from '../../services/auth.service';
import { HttpErrorResponse } from '@angular/common/http';

@Component({
  selector: 'app-delivery-detail',
  template: `
    <div *ngIf="loading">
      <div class="empty-state">加载中...</div>
    </div>

    <ng-container *ngIf="!loading && order">
      <div class="page-header">
        <div class="flex" style="align-items: center; gap: 16px;">
          <button class="btn-secondary" (click)="goBack()" style="padding: 6px 12px;">&larr; 返回列表</button>
          <h2 class="page-title" style="margin: 0;">
            配送出库单：{{ order.orderNo }}
            <span class="badge" [ngClass]="getStatusClass(order.status)" style="margin-left: 12px; font-size: 14px;">
              {{ order.status }}
            </span>
            <span class="text-muted" style="font-size: 14px; font-weight: normal; margin-left: 12px;">v{{ order.version }}</span>
          </h2>
        </div>
        <div class="flex gap-2">
          <button *ngIf="order.status === '待核验' && canMarkFailed" class="btn-warning" (click)="openTransition('核验失败')">标记核验失败</button>
          <button *ngIf="order.status === '核验失败' && canReset" class="btn-secondary" (click)="openTransition('待核验')">重新提交待核验</button>
          <button *ngIf="order.status === '待核验' && canArchive" class="btn-success" (click)="validateAndArchive()">核验完成并归档</button>
        </div>
      </div>

      <div *ngIf="message" class="alert" [ngClass]="messageType">{{ message }}</div>

      <div style="display: grid; grid-template-columns: 2fr 1fr; gap: 24px;">
        <div>
          <div class="card">
            <h3 class="section-title">配送装车信息</h3>
            <div class="form-group" *ngIf="isEditing">
              <label class="form-label">配送装车详情</label>
              <textarea [(ngModel)]="editForm.loadingDetail" style="width: 100%;" placeholder="请输入配送装车详情"></textarea>
            </div>
            <div *ngIf="!isEditing">
              <div *ngIf="order.loadingDetail" style="white-space: pre-wrap; line-height: 1.8;">{{ order.loadingDetail }}</div>
              <div *ngIf="!order.loadingDetail" class="text-muted">暂未填写配送装车信息</div>
            </div>
          </div>

          <div class="card">
            <h3 class="section-title">门店签收信息</h3>
            <div class="form-group" *ngIf="isEditing">
              <label class="form-label">门店签收详情</label>
              <textarea [(ngModel)]="editForm.signDetail" style="width: 100%;" placeholder="请输入门店签收详情"></textarea>
            </div>
            <div *ngIf="!isEditing">
              <div *ngIf="order.signDetail" style="white-space: pre-wrap; line-height: 1.8;">{{ order.signDetail }}</div>
              <div *ngIf="!order.signDetail" class="text-muted">暂未填写门店签收信息</div>
            </div>
          </div>

          <div class="card">
            <h3 class="section-title">差异反馈</h3>
            <div class="form-group" *ngIf="isEditing">
              <label class="form-label">差异说明</label>
              <textarea [(ngModel)]="editForm.differenceNote" style="width: 100%;" placeholder="如有差异请填写说明"></textarea>
            </div>
            <div *ngIf="!isEditing">
              <div *ngIf="order.differenceNote" style="white-space: pre-wrap; line-height: 1.8;">{{ order.differenceNote }}</div>
              <div *ngIf="!order.differenceNote" class="text-muted">无差异反馈</div>
            </div>
          </div>

          <div class="card">
            <h3 class="section-title">核验结果</h3>
            <div *ngIf="order.result">
              <div style="white-space: pre-wrap; line-height: 1.8;">{{ order.result }}</div>
            </div>
            <div *ngIf="!order.result" class="text-muted">暂无核验结果</div>

            <div *ngIf="order.returnReason" style="margin-top: 16px;">
              <h4 style="font-size: 14px; font-weight: 600; margin-bottom: 8px; color: #dc2626;">退回原因</h4>
              <div style="white-space: pre-wrap; line-height: 1.8; color: #dc2626;">{{ order.returnReason }}</div>
            </div>

            <div *ngIf="order.auditRemark" style="margin-top: 16px;">
              <h4 style="font-size: 14px; font-weight: 600; margin-bottom: 8px;">审计备注</h4>
              <div style="white-space: pre-wrap; line-height: 1.8;">{{ order.auditRemark }}</div>
            </div>
          </div>

          <div class="card">
            <h3 class="section-title">附件资料</h3>
            <div *ngIf="attachments.length === 0" class="text-muted mb-4">暂无附件</div>
            <table *ngIf="attachments.length > 0">
              <thead>
                <tr>
                  <th>文件名</th>
                  <th>分类</th>
                  <th>上传人</th>
                  <th>上传时间</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                <tr *ngFor="let att of attachments">
                  <td>{{ att.fileName }}</td>
                  <td>{{ att.category }}</td>
                  <td>{{ att.uploadedBy }}</td>
                  <td>{{ formatDateTime(att.uploadedAt) }}</td>
                  <td>
                    <button class="btn-danger" style="padding: 4px 10px; font-size: 12px;"
                            (click)="deleteAttachment(att.id)" *ngIf="order.status !== '核验完成'">删除</button>
                  </td>
                </tr>
              </tbody>
            </table>
            <div *ngIf="order.status !== '核验完成'" class="mt-4">
              <button class="btn-secondary" (click)="showAttachmentModal = true">+ 上传附件</button>
            </div>
          </div>
        </div>

        <div>
          <div class="card">
            <h3 class="section-title">基本信息</h3>
            <div class="detail-grid">
              <div class="detail-item">
                <div class="detail-label">门店</div>
                <div class="detail-value">{{ order.storeName }}</div>
              </div>
              <div class="detail-item">
                <div class="detail-label">配送日期</div>
                <div class="detail-value">{{ formatDate(order.deliveryDate) }}</div>
              </div>
              <div class="detail-item">
                <div class="detail-label">配送金额</div>
                <div class="detail-value">¥{{ order.totalAmount.toFixed(2) }}</div>
              </div>
              <div class="detail-item">
                <div class="detail-label">责任人</div>
                <div class="detail-value" *ngIf="!isEditing">{{ order.responsiblePerson }}</div>
                <select *ngIf="isEditing" [(ngModel)]="editForm.responsiblePerson" style="width: 100%;">
                  <option *ngFor="let u of users" [value]="u.realName">{{ u.realName }}</option>
                </select>
              </div>
              <div class="detail-item">
                <div class="detail-label">优先级</div>
                <div class="detail-value" *ngIf="!isEditing">
                  <span class="badge" [ngClass]="getPriorityClass(order.priority)">{{ order.priority }}</span>
                </div>
                <select *ngIf="isEditing" [(ngModel)]="editForm.priority" style="width: 100%;">
                  <option value="高">高</option>
                  <option value="中">中</option>
                  <option value="低">低</option>
                </select>
              </div>
              <div class="detail-item">
                <div class="detail-label">截止时间</div>
                <div class="detail-value" *ngIf="!isEditing">{{ formatDate(order.deadline) }}</div>
                <input *ngIf="isEditing" type="date" [(ngModel)]="editForm.deadline" style="width: 100%;">
              </div>
              <div class="detail-item">
                <div class="detail-label">当前处理人</div>
                <div class="detail-value" *ngIf="!isEditing">{{ order.currentHandler || '-' }}</div>
                <select *ngIf="isEditing" [(ngModel)]="editForm.currentHandler" style="width: 100%;">
                  <option value="">未指定</option>
                  <option *ngFor="let u of users" [value]="u.realName">{{ u.realName }}</option>
                </select>
              </div>
              <div class="detail-item">
                <div class="detail-label">异常标签</div>
                <div *ngIf="!isEditing">
                  <span *ngFor="let tag of order.exceptionTags" class="badge badge-tag">{{ tag }}</span>
                  <span *ngIf="order.exceptionTags.length === 0" class="text-muted">-</span>
                </div>
                <input *ngIf="isEditing" [(ngModel)]="editTagsStr" style="width: 100%;"
                       placeholder="多个标签用逗号分隔">
              </div>
            </div>

            <div style="margin-top: 20px;" *ngIf="order.status !== '核验完成'">
              <button *ngIf="!isEditing" class="btn-primary" style="width: 100%;" (click)="startEdit()">编辑信息</button>
              <div *ngIf="isEditing" class="flex gap-2">
                <button class="btn-secondary" style="flex: 1;" (click)="cancelEdit()">取消</button>
                <button class="btn-primary" style="flex: 1;" (click)="saveEdit()" [disabled]="saving">
                  {{ saving ? '保存中...' : '保存' }}
                </button>
              </div>
            </div>
          </div>

          <div class="card">
            <div class="flex-between">
              <h3 class="section-title" style="margin-bottom: 0; border: none; padding: 0;">审计轨迹</h3>
              <button class="btn-secondary" style="padding: 4px 10px; font-size: 12px;"
                      (click)="showRemarkModal = true">+ 追加备注</button>
            </div>
            <div class="timeline mt-4">
              <div *ngFor="let trail of auditTrails" class="timeline-item">
                <div class="timeline-time">{{ formatDateTime(trail.createdAt) }}</div>
                <div class="timeline-action">
                  {{ trail.action }}
                  <span *ngIf="trail.oldStatus && trail.newStatus && trail.oldStatus !== trail.newStatus">
                    （{{ trail.oldStatus }} → {{ trail.newStatus }}）
                  </span>
                </div>
                <div class="timeline-operator">
                  {{ trail.operatorName }}
                  <span class="text-sm text-muted" style="margin-left: 8px;">({{ getRoleLabel(trail.operatorRole) }})</span>
                </div>
                <div *ngIf="trail.remark" class="timeline-remark">{{ trail.remark }}</div>
              </div>
              <div *ngIf="auditTrails.length === 0" class="text-muted">暂无审计记录</div>
            </div>
          </div>
        </div>
      </div>
    </ng-container>

    <div *ngIf="showTransitionModal" class="modal-overlay" (click.self)="showTransitionModal = false">
      <div class="modal">
        <div class="modal-header">
          <h3 class="modal-title">
            {{ transitionTarget === '核验失败' ? '标记核验失败' : transitionTarget === '核验完成' ? '核验完成并归档' : '重新提交待核验' }}
          </h3>
          <button class="close-btn" (click)="showTransitionModal = false">&times;</button>
        </div>

        <div *ngIf="transitionError" class="alert alert-error">{{ transitionError }}</div>

        <div *ngIf="validateIssues && validateIssues.length > 0" class="alert alert-warning">
          <p style="font-weight: 600; margin-bottom: 8px;">归档前检查发现以下问题：</p>
          <ul style="padding-left: 20px;">
            <li *ngFor="let issue of validateIssues">{{ issue }}</li>
          </ul>
          <p style="margin-top: 8px; font-size: 13px;">请先补正后再归档，或点击下方「忽略继续归档」强制归档。</p>
        </div>

        <div class="form-group">
          <label class="form-label">备注</label>
          <textarea [(ngModel)]="transitionRemark" style="width: 100%;" placeholder="请输入备注（可选）"></textarea>
        </div>

        <div *ngIf="transitionTarget === '核验失败'" class="form-group">
          <label class="form-label">退回原因</label>
          <textarea [(ngModel)]="transitionReturnReason" style="width: 100%;" placeholder="请输入退回原因"></textarea>
        </div>

        <div *ngIf="transitionTarget === '核验完成'" class="form-group">
          <label class="form-label">核验结果说明</label>
          <textarea [(ngModel)]="transitionResult" style="width: 100%;" placeholder="请输入核验结果说明"></textarea>
        </div>

        <div class="modal-footer">
          <button class="btn-secondary" (click)="showTransitionModal = false">取消</button>
          <button *ngIf="validateIssues && validateIssues.length > 0" class="btn-warning"
                  (click)="executeTransition(true)" [disabled]="transitionProcessing">忽略继续归档</button>
          <button class="btn-primary" (click)="executeTransition(false)" [disabled]="transitionProcessing">
            {{ transitionProcessing ? '处理中...' : '确认' }}
          </button>
        </div>
      </div>
    </div>

    <div *ngIf="showAttachmentModal" class="modal-overlay" (click.self)="showAttachmentModal = false">
      <div class="modal" style="max-width: 400px;">
        <div class="modal-header">
          <h3 class="modal-title">上传附件</h3>
          <button class="close-btn" (click)="showAttachmentModal = false">&times;</button>
        </div>
        <div class="form-group">
          <label class="form-label">文件名</label>
          <input [(ngModel)]="newAttachment.fileName" style="width: 100%;" placeholder="请输入文件名">
        </div>
        <div class="form-group">
          <label class="form-label">分类</label>
          <select [(ngModel)]="newAttachment.category" style="width: 100%;">
            <option value="装车凭证">装车凭证</option>
            <option value="签收凭证">签收凭证</option>
            <option value="差异说明">差异说明</option>
            <option value="其他">其他</option>
          </select>
        </div>
        <div class="form-group">
          <label class="form-label">文件URL</label>
          <input [(ngModel)]="newAttachment.fileUrl" style="width: 100%;" placeholder="模拟：/uploads/xxx.pdf">
        </div>
        <div class="modal-footer">
          <button class="btn-secondary" (click)="showAttachmentModal = false">取消</button>
          <button class="btn-primary" (click)="uploadAttachment()">上传</button>
        </div>
      </div>
    </div>

    <div *ngIf="showRemarkModal" class="modal-overlay" (click.self)="showRemarkModal = false">
      <div class="modal" style="max-width: 400px;">
        <div class="modal-header">
          <h3 class="modal-title">追加审计备注</h3>
          <button class="close-btn" (click)="showRemarkModal = false">&times;</button>
        </div>
        <div class="form-group">
          <label class="form-label">备注内容</label>
          <textarea [(ngModel)]="newRemark" style="width: 100%; min-height: 120px;" placeholder="请输入备注内容"></textarea>
        </div>
        <div class="modal-footer">
          <button class="btn-secondary" (click)="showRemarkModal = false">取消</button>
          <button class="btn-primary" (click)="addRemark()">提交</button>
        </div>
      </div>
    </div>
  `
})
export class DeliveryDetailComponent implements OnInit {
  orderId = '';
  order: DeliveryOrder | null = null;
  attachments: Attachment[] = [];
  auditTrails: AuditTrail[] = [];
  users: User[] = [];
  loading = true;
  message = '';
  messageType = '';

  isEditing = false;
  saving = false;
  editForm: any = {};
  editTagsStr = '';

  showTransitionModal = false;
  transitionTarget: DeliveryStatus = '待核验';
  transitionRemark = '';
  transitionReturnReason = '';
  transitionResult = '';
  transitionError = '';
  transitionProcessing = false;
  validateIssues: string[] | null = null;

  showAttachmentModal = false;
  newAttachment = { fileName: '', fileType: 'pdf', fileUrl: '', category: '其他' };

  showRemarkModal = false;
  newRemark = '';

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private deliveryService: DeliveryService,
    public authService: AuthService
  ) {}

  ngOnInit(): void {
    this.orderId = this.route.snapshot.params['id'];
    this.loadDetail();
    this.loadUsers();
  }

  loadDetail(): void {
    this.loading = true;
    this.deliveryService.getDeliveryOrder(this.orderId).subscribe({
      next: (res: DeliveryDetailResponse) => {
        this.order = res.order;
        this.attachments = res.attachments;
        this.auditTrails = res.auditTrails;
        this.loading = false;
      },
      error: () => {
        this.showMessage('加载详情失败', 'alert-error');
        this.loading = false;
      }
    });
  }

  loadUsers(): void {
    this.deliveryService.getUsers().subscribe({
      next: (users) => this.users = users
    });
  }

  get canMarkFailed(): boolean {
    return this.authService.isProductionManager() || this.authService.isQualitySupervisor();
  }

  get canArchive(): boolean {
    return this.authService.isProductionManager();
  }

  get canReset(): boolean {
    return true;
  }

  startEdit(): void {
    if (!this.order) return;
    if (this.authService.isSchedulerClerk() && this.order.status === '核验失败') {
      this.showMessage('排产文员不能跳过处理环节，请先处理核验失败的问题', 'alert-error');
      return;
    }
    this.isEditing = true;
    this.editForm = {
      responsiblePerson: this.order.responsiblePerson,
      priority: this.order.priority,
      deadline: this.order.deadline.substring(0, 10),
      currentHandler: this.order.currentHandler,
      loadingDetail: this.order.loadingDetail,
      signDetail: this.order.signDetail,
      differenceNote: this.order.differenceNote
    };
    this.editTagsStr = this.order.exceptionTags.join(',');
  }

  cancelEdit(): void {
    this.isEditing = false;
    this.editForm = {};
    this.editTagsStr = '';
  }

  saveEdit(): void {
    if (!this.order) return;
    this.saving = true;
    const tags = this.editTagsStr.split(',').map((t: string) => t.trim()).filter(Boolean);
    const data: any = {
      ...this.editForm,
      exceptionTags: tags
    };
    this.deliveryService.updateDeliveryOrder(this.order.id, data).subscribe({
      next: () => {
        this.saving = false;
        this.isEditing = false;
        this.showMessage('保存成功', 'alert-success');
        this.loadDetail();
      },
      error: (err: HttpErrorResponse) => {
        this.saving = false;
        this.showMessage(err.error?.error || '保存失败', 'alert-error');
      }
    });
  }

  validateAndArchive(): void {
    this.transitionTarget = '核验完成';
    this.transitionRemark = '';
    this.transitionReturnReason = '';
    this.transitionResult = '';
    this.transitionError = '';
    this.validateIssues = null;

    this.deliveryService.validateBeforeArchive(this.orderId).subscribe({
      next: (res: ValidateResponse) => {
        if (!res.canArchive) {
          this.validateIssues = res.issues;
        }
        this.showTransitionModal = true;
      }
    });
  }

  openTransition(target: DeliveryStatus): void {
    this.transitionTarget = target;
    this.transitionRemark = '';
    this.transitionReturnReason = '';
    this.transitionResult = '';
    this.transitionError = '';
    this.validateIssues = null;
    this.showTransitionModal = true;
  }

  executeTransition(_forceIgnore: boolean): void {
    if (!this.order) return;
    this.transitionProcessing = true;
    this.transitionError = '';

    const data: any = {
      targetStatus: this.transitionTarget,
      remark: this.transitionRemark
    };
    if (this.transitionReturnReason) data.returnReason = this.transitionReturnReason;
    if (this.transitionResult) {
      data.result = this.transitionResult;
      data.auditRemark = this.transitionResult;
    }

    this.deliveryService.transitionStatus(this.order.id, data).subscribe({
      next: () => {
        this.transitionProcessing = false;
        this.showTransitionModal = false;
        this.showMessage('状态更新成功', 'alert-success');
        this.loadDetail();
      },
      error: (err: HttpErrorResponse) => {
        this.transitionProcessing = false;
        this.transitionError = err.error?.error || '操作失败';
      }
    });
  }

  uploadAttachment(): void {
    if (!this.order || !this.newAttachment.fileName) return;
    this.deliveryService.uploadAttachment(this.order.id, this.newAttachment).subscribe({
      next: () => {
        this.showAttachmentModal = false;
        this.newAttachment = { fileName: '', fileType: 'pdf', fileUrl: '', category: '其他' };
        this.showMessage('附件上传成功', 'alert-success');
        this.loadDetail();
      },
      error: (err: HttpErrorResponse) => {
        this.showMessage(err.error?.error || '上传失败', 'alert-error');
      }
    });
  }

  deleteAttachment(id: string): void {
    if (!this.order) return;
    if (!confirm('确定删除该附件？')) return;
    this.deliveryService.deleteAttachment(this.order.id, id).subscribe({
      next: () => {
        this.showMessage('附件已删除', 'alert-success');
        this.loadDetail();
      }
    });
  }

  addRemark(): void {
    if (!this.order || !this.newRemark.trim()) return;
    this.deliveryService.addAuditRemark(this.order.id, this.newRemark.trim()).subscribe({
      next: () => {
        this.showRemarkModal = false;
        this.newRemark = '';
        this.showMessage('备注已添加', 'alert-success');
        this.loadDetail();
      }
    });
  }

  goBack(): void {
    this.router.navigate(['/']);
  }

  formatDate(dateStr: string): string {
    return new Date(dateStr).toLocaleDateString('zh-CN');
  }

  formatDateTime(dateStr: string): string {
    return new Date(dateStr).toLocaleString('zh-CN');
  }

  getStatusClass(status: string): string {
    const map: Record<string, string> = {
      '待核验': 'badge-pending',
      '核验失败': 'badge-failed',
      '核验完成': 'badge-completed'
    };
    return map[status] || '';
  }

  getPriorityClass(priority: string): string {
    const map: Record<string, string> = {
      '高': 'badge-priority-high',
      '中': 'badge-priority-medium',
      '低': 'badge-priority-low'
    };
    return map[priority] || '';
  }

  getRoleLabel(role: string): string {
    const map: Record<string, string> = {
      'production_manager': '生产经理',
      'quality_supervisor': '品控主管',
      'scheduler_clerk': '排产文员'
    };
    return map[role] || '';
  }

  showMessage(msg: string, type: string): void {
    this.message = msg;
    this.messageType = type;
    setTimeout(() => {
      this.message = '';
    }, 3000);
  }
}
