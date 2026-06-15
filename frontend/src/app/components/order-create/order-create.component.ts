import { Component } from '@angular/core';
import { Router } from '@angular/router';
import { OrderService } from '../../services/order.service';

@Component({
  selector: 'app-order-create',
  template: `
    <div class="create-container">
      <div class="page-header">
        <button class="back-btn" (click)="goBack()">← 返回</button>
        <h2>新建器材借用单</h2>
      </div>

      <div class="form-card">
        <div class="card-section">
          <h3>基本信息</h3>
          <div class="form-grid">
            <div class="form-item">
              <label>标题 <span class="required">*</span></label>
              <input type="text" [(ngModel)]="formData.title" placeholder="请输入单据标题">
            </div>
            <div class="form-item">
              <label>申请人 <span class="required">*</span></label>
              <input type="text" [(ngModel)]="formData.applicant" placeholder="请输入申请人姓名">
            </div>
            <div class="form-item">
              <label>申请部门</label>
              <input type="text" [(ngModel)]="formData.applicant_dept" placeholder="请输入申请部门">
            </div>
            <div class="form-item">
              <label>联系电话</label>
              <input type="text" [(ngModel)]="formData.applicant_phone" placeholder="请输入联系电话">
            </div>
            <div class="form-item">
              <label>使用场馆 <span class="required">*</span></label>
              <select [(ngModel)]="formData.venue">
                <option value="">请选择场馆</option>
                <option value="篮球馆">篮球馆</option>
                <option value="游泳馆">游泳馆</option>
                <option value="羽毛球馆">羽毛球馆</option>
                <option value="乒乓球馆">乒乓球馆</option>
                <option value="健身房">健身房</option>
                <option value="足球场">足球场</option>
                <option value="网球场">网球场</option>
              </select>
            </div>
            <div class="form-item">
              <label>借用日期 <span class="required">*</span></label>
              <input type="date" [(ngModel)]="formData.borrow_date">
            </div>
            <div class="form-item">
              <label>预计归还日期</label>
              <input type="date" [(ngModel)]="formData.return_date">
            </div>
            <div class="form-item">
              <label>截止时间</label>
              <input type="datetime-local" [(ngModel)]="formData.deadline">
            </div>
            <div class="form-item">
              <label>优先级</label>
              <select [(ngModel)]="formData.priority">
                <option value="low">低</option>
                <option value="normal">普通</option>
                <option value="high">高</option>
                <option value="urgent">紧急</option>
              </select>
            </div>
            <div class="form-item full-width">
              <label>借用用途</label>
              <textarea [(ngModel)]="formData.borrow_purpose" rows="2" placeholder="请输入借用用途"></textarea>
            </div>
          </div>
        </div>

        <div class="card-section">
          <div class="section-header">
            <h3>器材明细</h3>
            <button class="btn btn-primary btn-small" (click)="addItem()">+ 添加器材</button>
          </div>
          <table class="items-table">
            <thead>
              <tr>
                <th>器材名称 <span class="required">*</span></th>
                <th>器材编码</th>
                <th>规格型号</th>
                <th>数量</th>
                <th>单位</th>
                <th>单价(元)</th>
                <th>总价(元)</th>
                <th>借用时状态</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              <tr *ngFor="let item of items; let i = index">
                <td>
                  <input type="text" [(ngModel)]="item.equipment_name" placeholder="器材名称">
                </td>
                <td>
                  <input type="text" [(ngModel)]="item.equipment_code" placeholder="编码">
                </td>
                <td>
                  <input type="text" [(ngModel)]="item.specification" placeholder="规格">
                </td>
                <td>
                  <input type="number" [(ngModel)]="item.quantity" (change)="calcTotal(item)" min="1">
                </td>
                <td>
                  <input type="text" [(ngModel)]="item.unit" placeholder="个/副/支">
                </td>
                <td>
                  <input type="number" [(ngModel)]="item.unit_price" (change)="calcTotal(item)" min="0" step="0.01">
                </td>
                <td>{{ (item.quantity || 0) * (item.unit_price || 0) | number:'1.2-2' }}</td>
                <td>
                  <select [(ngModel)]="item.borrow_condition">
                    <option value="">请选择</option>
                    <option value="完好">完好</option>
                    <option value="轻微磨损">轻微磨损</option>
                    <option value="损坏">损坏</option>
                  </select>
                </td>
                <td>
                  <button class="link-btn danger" (click)="removeItem(i)">删除</button>
                </td>
              </tr>
              <tr *ngIf="items.length === 0">
                <td colspan="9" class="empty-cell">暂无器材，请点击「添加器材」</td>
              </tr>
            </tbody>
            <tfoot>
              <tr>
                <td colspan="3">合计</td>
                <td>{{ totalQuantity }}</td>
                <td></td>
                <td></td>
                <td>{{ totalValue | number:'1.2-2' }}</td>
                <td colspan="2"></td>
              </tr>
            </tfoot>
          </table>
        </div>

        <div class="form-actions">
          <button class="btn" (click)="goBack()">取消</button>
          <button class="btn" (click)="saveDraft()">保存草稿</button>
          <button class="btn btn-primary" (click)="submitOrder()">提交审核</button>
        </div>
      </div>
    </div>
  `,
  styles: [`
    .create-container {
      max-width: 1000px;
      margin: 0 auto;
    }
    .page-header {
      display: flex;
      align-items: center;
      gap: 16px;
      margin-bottom: 16px;
    }
    .page-header h2 {
      margin: 0;
      font-size: 18px;
    }
    .back-btn {
      background: none;
      border: none;
      color: #1890ff;
      cursor: pointer;
      font-size: 14px;
    }
    .form-card {
      background: #fff;
      border-radius: 8px;
      padding: 24px;
      box-shadow: 0 1px 2px rgba(0,0,0,0.06);
    }
    .card-section {
      margin-bottom: 24px;
      padding-bottom: 24px;
      border-bottom: 1px solid #f0f0f0;
    }
    .card-section:last-child {
      border-bottom: none;
      margin-bottom: 0;
      padding-bottom: 0;
    }
    .card-section h3 {
      margin: 0 0 16px 0;
      font-size: 15px;
      color: #1a1a1a;
    }
    .section-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 16px;
    }
    .section-header h3 {
      margin: 0;
    }
    .form-grid {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 16px;
    }
    .form-item {
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    .form-item.full-width {
      grid-column: span 2;
    }
    .form-item label {
      font-size: 13px;
      color: #666;
    }
    .form-item input,
    .form-item select,
    .form-item textarea {
      padding: 8px 12px;
      border: 1px solid #d9d9d9;
      border-radius: 4px;
      font-size: 13px;
    }
    .form-item input:focus,
    .form-item select:focus,
    .form-item textarea:focus {
      outline: none;
      border-color: #1890ff;
    }
    .required {
      color: #ff4d4f;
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
      font-weight: 500;
    }
    .items-table td {
      padding: 8px;
      border-bottom: 1px solid #f0f0f0;
    }
    .items-table input,
    .items-table select {
      width: 100%;
      padding: 6px 8px;
      border: 1px solid #d9d9d9;
      border-radius: 4px;
      font-size: 12px;
      box-sizing: border-box;
    }
    .items-table input:focus,
    .items-table select:focus {
      outline: none;
      border-color: #1890ff;
    }
    .empty-cell {
      text-align: center;
      color: #999;
      padding: 30px !important;
    }
    .items-table tfoot td {
      font-weight: 500;
      background: #fafafa;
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
    .form-actions {
      display: flex;
      justify-content: flex-end;
      gap: 12px;
      padding-top: 24px;
      border-top: 1px solid #f0f0f0;
      margin-top: 24px;
    }
    .btn {
      padding: 8px 20px;
      border-radius: 4px;
      border: 1px solid #d9d9d9;
      cursor: pointer;
      font-size: 14px;
      background: #fff;
      color: #333;
    }
    .btn:hover {
      border-color: #1890ff;
      color: #1890ff;
    }
    .btn-primary {
      background: #1890ff;
      border-color: #1890ff;
      color: #fff;
    }
    .btn-primary:hover {
      background: #40a9ff;
      border-color: #40a9ff;
      color: #fff;
    }
    .btn-small {
      padding: 4px 12px;
      font-size: 12px;
    }
  `]
})
export class OrderCreateComponent {
  formData: any = {
    title: '',
    applicant: '',
    applicant_dept: '',
    applicant_phone: '',
    venue: '',
    borrow_date: '',
    return_date: '',
    deadline: '',
    priority: 'normal',
    borrow_purpose: ''
  };

  items: any[] = [];

  constructor(
    private orderService: OrderService,
    private router: Router
  ) {}

  get totalQuantity(): number {
    return this.items.reduce((sum, item) => sum + (item.quantity || 0), 0);
  }

  get totalValue(): number {
    return this.items.reduce((sum, item) => sum + (item.unit_price || 0) * (item.quantity || 0), 0);
  }

  addItem() {
    this.items.push({
      equipment_name: '',
      equipment_code: '',
      specification: '',
      quantity: 1,
      unit: '',
      unit_price: 0,
      borrow_condition: '完好',
      remark: ''
    });
  }

  removeItem(index: number) {
    this.items.splice(index, 1);
  }

  calcTotal(item: any) {
    item.total_price = (item.unit_price || 0) * (item.quantity || 0);
  }

  validateForm(): boolean {
    if (!this.formData.title || !this.formData.title.trim()) {
      alert('请输入标题');
      return false;
    }
    if (!this.formData.applicant || !this.formData.applicant.trim()) {
      alert('请输入申请人');
      return false;
    }
    if (!this.formData.venue) {
      alert('请选择场馆');
      return false;
    }
    if (!this.formData.borrow_date) {
      alert('请选择借用日期');
      return false;
    }
    if (this.items.length === 0) {
      alert('请至少添加一条器材明细');
      return false;
    }
    for (let i = 0; i < this.items.length; i++) {
      if (!this.items[i].equipment_name?.trim()) {
        alert(`第 ${i + 1} 条器材请填写器材名称`);
        return false;
      }
      if (!this.items[i].quantity || this.items[i].quantity <= 0) {
        alert(`第 ${i + 1} 条器材数量必须大于0`);
        return false;
      }
    }
    return true;
  }

  goBack() {
    history.back();
  }

  saveDraft() {
    if (!this.formData.title) {
      alert('请输入标题');
      return;
    }

    const orderData = {
      ...this.formData,
      items: this.items
    };

    this.orderService.createOrder(orderData).subscribe({
      next: (res) => {
        if (res.code === 200) {
          alert('草稿保存成功');
          this.router.navigate(['/orders', res.data.id]);
        }
      },
      error: (err) => {
        alert(err.error?.message || '保存失败');
      }
    });
  }

  submitOrder() {
    if (!this.validateForm()) return;

    const orderData = {
      ...this.formData,
      items: this.items
    };

    this.orderService.createOrder(orderData).subscribe({
      next: (res) => {
        if (res.code === 200) {
          const orderId = res.data.id;
          this.orderService.performAction(orderId, 'submit').subscribe({
            next: (submitRes) => {
              if (submitRes.code === 200) {
                alert('提交成功');
                this.router.navigate(['/orders', orderId]);
              }
            },
            error: (err) => {
              alert('创建成功但提交失败：' + (err.error?.message || ''));
              this.router.navigate(['/orders', orderId]);
            }
          });
        }
      },
      error: (err) => {
        alert(err.error?.message || '创建失败');
      }
    });
  }
}
