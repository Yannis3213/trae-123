import { Component } from '@angular/core';
import { Router } from '@angular/router';
import { OrderService, CreateOrderReq } from '../../services/order.service';
import { AuthService } from '../../services/auth.service';

@Component({
  selector: 'app-order-create',
  template: `
    <div class="page" style="max-width:1080px; margin:0 auto;">
      <div class="card">
        <div class="card-header">
          <h2 class="card-title">📝 新建运输委托（客服专员录入）</h2>
          <button class="btn btn-default btn-sm" routerLink="/orders">← 返回列表</button>
        </div>
        <div class="card-body">
          <div *ngIf="formErr" class="alert alert-error">{{ formErr }}</div>
          <div *ngIf="successMsg" class="alert alert-success">{{ successMsg }}</div>

          <h3 class="section-title">客户/货物信息</h3>
          <div class="form-row">
            <div class="form-group"><label>下单日期 *</label><input type="date" [(ngModel)]="form.orderDate"/></div>
            <div class="form-group"><label>客户名称 *</label><input [(ngModel)]="form.customerName" placeholder="如：上海鑫源电子科技有限公司"/></div>
            <div class="form-group"><label>客户联系人 *</label><input [(ngModel)]="form.customerContact" placeholder="如：赵经理"/></div>
            <div class="form-group"><label>客户电话 *</label><input [(ngModel)]="form.customerPhone" placeholder="如：13912345678"/></div>
          </div>
          <div class="form-row form-row-4">
            <div class="form-group"><label>货物名称 *</label><input [(ngModel)]="form.goodsName"/></div>
            <div class="form-group"><label>重量</label><input [(ngModel)]="form.goodsWeight" placeholder="如：500kg"/></div>
            <div class="form-group"><label>体积</label><input [(ngModel)]="form.goodsVolume" placeholder="如：2.5m³"/></div>
            <div class="form-group"><label>件数</label><input type="number" [(ngModel)]="form.goodsQuantity" placeholder="0"/></div>
          </div>

          <h3 class="section-title" style="margin-top:18px;">运输地址</h3>
          <div class="form-row form-row-2">
            <div class="form-group"><label>发货地址 *</label><textarea rows="2" [(ngModel)]="form.shipFrom"></textarea></div>
            <div class="form-group"><label>收货地址 *</label><textarea rows="2" [(ngModel)]="form.shipTo"></textarea></div>
          </div>

          <h3 class="section-title" style="margin-top:18px;">运输计划与费用</h3>
          <div class="form-row">
            <div class="form-group"><label>计划发运日期</label><input type="date" [(ngModel)]="form.planShipDate"/></div>
            <div class="form-group"><label>计划到达日期</label><input type="date" [(ngModel)]="form.planArriveDate"/></div>
            <div class="form-group"><label>运费</label><input [(ngModel)]="form.freightFee" placeholder="如：￥5,000.00"/></div>
            <div class="form-group"><label>结算方式</label>
              <select [(ngModel)]="form.paymentMethod">
                <option value="">请选择</option>
                <option>月结</option><option>货到付款</option><option>现付</option><option>回单付</option>
              </select>
            </div>
          </div>

          <div class="form-group" style="margin-top:14px;">
            <label>运输委托备注</label>
            <textarea rows="3" [(ngModel)]="form.delegateRemark"
              placeholder="如：贵重货物需恒温运输，客户要求送货上门并签收等"></textarea>
          </div>

          <div style="margin-top:24px; display:flex; gap:10px; justify-content:flex-end;">
            <button class="btn btn-default" routerLink="/orders">取消</button>
            <button class="btn btn-default" (click)="reset()">重置</button>
            <button class="btn btn-primary btn-lg" (click)="submit()" [disabled]="saving">
              {{ saving ? '保存中...' : '💾 保存为草稿' }}
            </button>
          </div>
        </div>
      </div>
    </div>
  `,
})
export class OrderCreateComponent {
  form: CreateOrderReq = {
    orderDate: new Date().toISOString().slice(0, 10),
    customerName: '', customerContact: '', customerPhone: '',
    goodsName: '', goodsWeight: '', goodsVolume: '', goodsQuantity: 0,
    shipFrom: '', shipTo: '',
    planShipDate: '', planArriveDate: '',
    freightFee: '', paymentMethod: '', delegateRemark: '',
  };
  saving = false;
  formErr = '';
  successMsg = '';

  constructor(private orderSvc: OrderService, private router: Router, private auth: AuthService) {}

  reset() {
    this.form = {
      orderDate: new Date().toISOString().slice(0, 10),
      customerName: '', customerContact: '', customerPhone: '',
      goodsName: '', goodsWeight: '', goodsVolume: '', goodsQuantity: 0,
      shipFrom: '', shipTo: '',
      planShipDate: '', planArriveDate: '',
      freightFee: '', paymentMethod: '', delegateRemark: '',
    };
    this.formErr = ''; this.successMsg = '';
  }

  submit() {
    const f = this.form;
    if (!f.orderDate || !f.customerName || !f.customerContact || !f.customerPhone ||
        !f.goodsName || !f.shipFrom || !f.shipTo) {
      this.formErr = '请填写所有必填项（带 * 标记）';
      this.successMsg = '';
      return;
    }
    this.saving = true; this.formErr = ''; this.successMsg = '';
    this.orderSvc.createOrder(this.form).subscribe({
      next: (o) => {
        this.saving = false;
        this.successMsg = `运输委托已创建，单号：${o.orderNo}，即将跳转到详情...`;
        setTimeout(() => this.router.navigate(['/orders', o.id]), 1200);
      },
      error: (e) => {
        this.saving = false;
        this.formErr = e.error?.error || '保存失败';
      }
    });
  }
}
