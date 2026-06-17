import { Component } from '@angular/core';
import { Router } from '@angular/router';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AfterSaleService } from '../../services/after-sale.service';
import { AuthService } from '../../services/auth.service';

@Component({
  selector: 'app-order-create',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="page">
      <div class="page-header">
        <button class="btn-back" (click)="goBack()">&larr; 返回列表</button>
        <h2>新建售后工单</h2>
      </div>

      <div class="form-container">
        <div class="form-section">
          <h3>基本信息</h3>
          <div class="form-grid">
            <div class="form-item full">
              <label>工单标题 *</label>
              <input type="text" [(ngModel)]="formData.title" placeholder="请输入工单标题" />
            </div>
            <div class="form-item">
              <label>售后类型 *</label>
              <select [(ngModel)]="formData.type">
                <option value="">请选择</option>
                <option value="缺货替换">缺货替换</option>
                <option value="退款申请">退款申请</option>
                <option value="客服回访">客服回访</option>
              </select>
            </div>
            <div class="form-item">
              <label>申请金额</label>
              <input type="text" [(ngModel)]="formData.amount" placeholder="0.00" />
            </div>
            <div class="form-item">
              <label>所属小区 *</label>
              <input type="text" [(ngModel)]="formData.community_name" placeholder="请输入小区名称" />
            </div>
            <div class="form-item">
              <label>团长 *</label>
              <input type="text" [(ngModel)]="formData.group_leader" placeholder="请输入团长姓名" />
            </div>
            <div class="form-item">
              <label>客户姓名 *</label>
              <input type="text" [(ngModel)]="formData.customer_name" placeholder="请输入客户姓名" />
            </div>
            <div class="form-item">
              <label>联系电话 *</label>
              <input type="text" [(ngModel)]="formData.customer_phone" placeholder="请输入联系电话" />
            </div>
            <div class="form-item full">
              <label>问题描述</label>
              <textarea [(ngModel)]="formData.description" rows="4" placeholder="请详细描述售后问题..."></textarea>
            </div>
          </div>
        </div>

        <div class="form-section">
          <h3>客服回访</h3>
          <div class="form-grid">
            <div class="form-item full">
              <label style="display: flex; align-items: center; gap: 8px; cursor: pointer;">
                <input type="checkbox" [(ngModel)]="formData.has_customer_service_evidence" />
                已有客服回访证据
              </label>
            </div>
            <div class="form-item full" *ngIf="formData.has_customer_service_evidence">
              <label>客服回访记录</label>
              <textarea [(ngModel)]="formData.customer_service_note" rows="3" placeholder="请输入客服回访内容..."></textarea>
            </div>
          </div>
        </div>

        <div class="form-actions">
          <button class="btn btn-default" (click)="goBack()">取消</button>
          <button class="btn btn-default" (click)="saveDraft()">保存草稿</button>
          <button class="btn btn-primary" (click)="saveAndSubmit()">保存并提交</button>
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
    .page-header h2 { margin: 0; font-size: 18px; color: #303133; }

    .form-container { max-width: 720px; margin: 0 auto; }
    .form-section { margin-bottom: 24px; }
    .form-section h3 {
      font-size: 15px;
      color: #303133;
      margin: 0 0 16px;
      padding-left: 10px;
      border-left: 3px solid #409eff;
    }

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
    .form-item input:focus,
    .form-item select:focus,
    .form-item textarea:focus {
      outline: none;
      border-color: #409eff;
    }

    .form-actions {
      display: flex;
      justify-content: flex-end;
      gap: 10px;
      padding-top: 20px;
      border-top: 1px solid #ebeef5;
    }

    .btn {
      padding: 8px 20px;
      border-radius: 4px;
      cursor: pointer;
      font-size: 14px;
      border: 1px solid transparent;
    }
    .btn-primary { background: #409eff; color: white; border-color: #409eff; }
    .btn-primary:hover { background: #66b1ff; }
    .btn-default { background: white; color: #606266; border-color: #dcdfe6; }
    .btn-default:hover { color: #409eff; border-color: #c6e2ff; background: #ecf5ff; }
    `,
  ],
})
export class OrderCreateComponent {
  formData: any = {
    title: '',
    type: '',
    community_name: '',
    group_leader: '',
    customer_name: '',
    customer_phone: '',
    amount: '0',
    description: '',
    has_customer_service_evidence: false,
    customer_service_note: '',
    deadline_at: null,
  };

  constructor(
    private router: Router,
    private afterSaleService: AfterSaleService,
    private authService: AuthService
  ) {
    const user = this.authService.getCurrentUser();
    if (user) {
      this.formData.group_leader = user.name;
    }
  }

  validate(): boolean {
    if (!this.formData.title) { alert('请输入工单标题'); return false; }
    if (!this.formData.type) { alert('请选择售后类型'); return false; }
    if (!this.formData.community_name) { alert('请输入所属小区'); return false; }
    if (!this.formData.group_leader) { alert('请输入团长姓名'); return false; }
    if (!this.formData.customer_name) { alert('请输入客户姓名'); return false; }
    if (!this.formData.customer_phone) { alert('请输入联系电话'); return false; }
    return true;
  }

  saveDraft(): void {
    if (!this.validate()) return;
    this.afterSaleService.createOrder(this.formData).subscribe({
      next: () => {
        alert('草稿保存成功');
        this.router.navigate(['/orders']);
      },
      error: (err) => {
        alert('保存失败：' + (err.error?.detail || err.message));
      },
    });
  }

  saveAndSubmit(): void {
    if (!this.validate()) return;
    if (!this.formData.has_customer_service_evidence) {
      if (!confirm('当前没有客服回访证据，提交后可能会被退回补正，确定提交吗？')) {
        return;
      }
    }
    this.afterSaleService.createOrder(this.formData).subscribe({
      next: (order) => {
        this.afterSaleService.submitOrder(order.id, order.version).subscribe({
          next: () => {
            alert('提交成功');
            this.router.navigate(['/orders']);
          },
          error: (err) => {
            alert('提交失败：' + (err.error?.detail || err.message));
            this.router.navigate(['/orders', order.id]);
          },
        });
      },
      error: (err) => {
        alert('保存失败：' + (err.error?.detail || err.message));
      },
    });
  }

  goBack(): void {
    this.router.navigate(['/orders']);
  }
}
