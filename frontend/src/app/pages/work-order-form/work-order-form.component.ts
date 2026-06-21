import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { ApiService } from '../../core/api.service';
import {
  WorkOrderCreate, Priority, AbnormalType,
  Role, User
} from '../../core/models';

@Component({
  selector: 'app-work-order-form',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="work-order-form">
      <div class="page-header">
        <h2 class="page-title">➕ 新建维修工单</h2>
        <button class="btn btn-outline" (click)="goBack()">← 返回列表</button>
      </div>

      <div class="form-container">
        <div class="form-section">
          <h3 class="section-title">📋 基本信息</h3>
          <div class="form-grid">
            <div class="form-group">
              <label>车牌号 <span class="required">*</span></label>
              <input
                type="text"
                [(ngModel)]="formData.plate_number"
                placeholder="请输入车牌号"
                class="form-input"
              />
            </div>
            <div class="form-group">
              <label>车型 <span class="required">*</span></label>
              <input
                type="text"
                [(ngModel)]="formData.vehicle_model"
                placeholder="请输入车型"
                class="form-input"
              />
            </div>
            <div class="form-group">
              <label>客户姓名 <span class="required">*</span></label>
              <input
                type="text"
                [(ngModel)]="formData.customer_name"
                placeholder="请输入客户姓名"
                class="form-input"
              />
            </div>
            <div class="form-group">
              <label>联系电话 <span class="required">*</span></label>
              <input
                type="tel"
                [(ngModel)]="formData.customer_phone"
                placeholder="请输入联系电话"
                class="form-input"
              />
            </div>
            <div class="form-group">
              <label>行驶里程</label>
              <input
                type="number"
                [(ngModel)]="formData.mileage"
                placeholder="请输入行驶里程"
                class="form-input"
              />
            </div>
            <div class="form-group">
              <label>优先级</label>
              <select [(ngModel)]="formData.priority" class="form-select">
                <option [value]="Priority.LOW">低</option>
                <option [value]="Priority.MEDIUM">中</option>
                <option [value]="Priority.HIGH">高</option>
                <option [value]="Priority.URGENT">紧急</option>
              </select>
            </div>
          </div>
        </div>

        <div class="form-section">
          <h3 class="section-title">📅 预约进厂</h3>
          <div class="form-grid">
            <div class="form-group">
              <label>预约时间</label>
              <input
                type="datetime-local"
                [(ngModel)]="appointmentTime"
                (change)="updateAppointmentTime()"
                class="form-input"
              />
            </div>
            <div class="form-group">
              <label>实际到店时间</label>
              <input
                type="datetime-local"
                [(ngModel)]="actualArrivalTime"
                (change)="updateActualArrivalTime()"
                class="form-input"
              />
            </div>
            <div class="form-group">
              <label>截止时间 <span class="required">*</span></label>
              <input
                type="datetime-local"
                [(ngModel)]="deadlineTime"
                (change)="updateDeadline()"
                class="form-input"
              />
            </div>
            <div class="form-group">
              <label>指派技师</label>
              <select [(ngModel)]="formData.assigned_to_id" class="form-select">
                <option [value]="undefined">请选择技师</option>
                <option *ngFor="let tech of technicians" [value]="tech.id">
                  {{ tech.full_name }}
                </option>
              </select>
            </div>
          </div>
        </div>

        <div class="form-section">
          <h3 class="section-title">🔧 故障信息</h3>
          <div class="form-grid">
            <div class="form-group full-width">
              <label>故障描述</label>
              <textarea
                [(ngModel)]="formData.fault_description"
                rows="3"
                placeholder="请详细描述故障现象"
                class="form-textarea"
              ></textarea>
            </div>
            <div class="form-group">
              <label>异常类型</label>
              <select [(ngModel)]="formData.abnormal_type" class="form-select">
                <option [value]="AbnormalType.NORMAL">顺利办结</option>
                <option [value]="AbnormalType.MATERIAL_SHORTAGE">缺料</option>
                <option [value]="AbnormalType.OVERTIME">超时</option>
                <option [value]="AbnormalType.RETURN_FOR_CORRECTION">退回补正</option>
                <option [value]="AbnormalType.STATUS_CONFLICT">状态冲突</option>
              </select>
            </div>
            <div class="form-group" *ngIf="formData.abnormal_type !== AbnormalType.NORMAL">
              <label>异常原因</label>
              <input
                type="text"
                [(ngModel)]="formData.abnormal_reason"
                placeholder="请描述异常原因"
                class="form-input"
              />
            </div>
          </div>
        </div>

        <div class="form-section">
          <h3 class="section-title">📝 维修内容</h3>
          <div class="form-grid">
            <div class="form-group full-width">
              <label>维修内容</label>
              <textarea
                [(ngModel)]="formData.repair_content"
                rows="3"
                placeholder="请填写维修内容（技师填写）"
                class="form-textarea"
              ></textarea>
            </div>
            <div class="form-group full-width">
              <label>使用配件</label>
              <textarea
                [(ngModel)]="formData.parts_used"
                rows="2"
                placeholder="请填写使用的配件"
                class="form-textarea"
              ></textarea>
            </div>
            <div class="form-group">
              <label>工时（小时）</label>
              <input
                type="number"
                [(ngModel)]="formData.labor_hours"
                min="0"
                class="form-input"
              />
            </div>
            <div class="form-group full-width">
              <label>维修证据</label>
              <textarea
                [(ngModel)]="formData.evidence"
                rows="2"
                placeholder="请填写维修证据链接或描述（技师填写）"
                class="form-textarea"
              ></textarea>
            </div>
          </div>
        </div>

        <div class="form-actions">
          <button class="btn btn-outline" (click)="goBack()">取消</button>
          <button class="btn btn-primary" (click)="onSubmit()" [disabled]="loading || !isValid()">
            {{ loading ? '提交中...' : '创建工单' }}
          </button>
        </div>

        <div *ngIf="errorMessage" class="error-message">{{ errorMessage }}</div>
        <div *ngIf="successMessage" class="success-message">{{ successMessage }}</div>
      </div>
    </div>
  `,
  styles: [`
    .work-order-form { max-width: 1000px; margin: 0 auto; }
    .page-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 20px; }
    .page-title { font-size: 24px; color: #1e293b; margin: 0; }
    .btn { padding: 10px 20px; border-radius: 8px; font-size: 14px; font-weight: 500; cursor: pointer; border: none; transition: all 0.2s; }
    .btn-primary { background: linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%); color: white; }
    .btn-primary:hover:not(:disabled) { transform: translateY(-1px); box-shadow: 0 4px 12px rgba(37,99,235,0.4); }
    .btn-primary:disabled { opacity: 0.6; cursor: not-allowed; }
    .btn-outline { background: white; color: #64748b; border: 1px solid #cbd5e1; }
    .btn-outline:hover { border-color: #3b82f6; color: #3b82f6; }
    .form-container { background: white; border-radius: 12px; box-shadow: 0 1px 3px rgba(0,0,0,0.1); overflow: hidden; }
    .form-section { padding: 24px; border-bottom: 1px solid #e2e8f0; }
    .form-section:last-of-type { border-bottom: none; }
    .section-title { font-size: 16px; color: #1e293b; margin: 0 0 20px 0; font-weight: 600; }
    .form-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 20px; }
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
    .form-actions { display: flex; justify-content: flex-end; gap: 12px; padding: 24px; background: #f8fafc; }
    .error-message { background: #fef2f2; color: #dc2626; padding: 12px 16px; border-radius: 6px; margin: 0 24px 24px 24px; font-size: 13px; }
    .success-message { background: #f0fdf4; color: #15803d; padding: 12px 16px; border-radius: 6px; margin: 0 24px 24px 24px; font-size: 13px; }
  `]
})
export class WorkOrderFormComponent implements OnInit {
  Priority = Priority;
  AbnormalType = AbnormalType;

  technicians: User[] = [];
  loading = false;
  errorMessage = '';
  successMessage = '';

  appointmentTime = '';
  actualArrivalTime = '';
  deadlineTime = '';

  formData: WorkOrderCreate = {
    plate_number: '',
    vehicle_model: '',
    customer_name: '',
    customer_phone: '',
    priority: Priority.MEDIUM,
    abnormal_type: AbnormalType.NORMAL,
    deadline: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000),
    labor_hours: 0
  };

  constructor(
    private apiService: ApiService,
    private router: Router
  ) {}

  ngOnInit() {
    this.loadTechnicians();
    const defaultDeadline = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000);
    this.deadlineTime = this.formatDateTimeLocal(defaultDeadline);
  }

  loadTechnicians() {
    this.apiService.getUsers(Role.TECHNICIAN).subscribe({
      next: (users) => {
        this.technicians = users;
      }
    });
  }

  formatDateTimeLocal(date: Date): string {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    const hours = String(date.getHours()).padStart(2, '0');
    const minutes = String(date.getMinutes()).padStart(2, '0');
    return `${year}-${month}-${day}T${hours}:${minutes}`;
  }

  updateAppointmentTime() {
    if (this.appointmentTime) {
      this.formData.appointment_time = new Date(this.appointmentTime);
    }
  }

  updateActualArrivalTime() {
    if (this.actualArrivalTime) {
      this.formData.actual_arrival_time = new Date(this.actualArrivalTime);
    }
  }

  updateDeadline() {
    if (this.deadlineTime) {
      this.formData.deadline = new Date(this.deadlineTime);
    }
  }

  isValid(): boolean {
    return !!(
      this.formData.plate_number &&
      this.formData.vehicle_model &&
      this.formData.customer_name &&
      this.formData.customer_phone &&
      this.formData.deadline
    );
  }

  onSubmit() {
    if (!this.isValid()) {
      this.errorMessage = '请填写所有必填项';
      return;
    }

    this.loading = true;
    this.errorMessage = '';
    this.successMessage = '';

    this.apiService.createWorkOrder(this.formData).subscribe({
      next: (order) => {
        this.successMessage = '工单创建成功！正在跳转...';
        setTimeout(() => {
          this.router.navigate(['/work-orders', order.id]);
        }, 1000);
      },
      error: (err) => {
        this.errorMessage = err.message || '创建失败，请重试';
        this.loading = false;
      }
    });
  }

  goBack() {
    this.router.navigate(['/work-orders']);
  }
}
