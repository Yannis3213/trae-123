import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { CheckinService } from '../../services/checkin.service';

@Component({
  selector: 'app-create',
  standalone: true,
  imports: [CommonModule, FormsModule],
  providers: [CheckinService],
  template: `
    <div class="page-container">
      <div class="page-header">
        <h2>新增值机记录</h2>
      </div>

      <div class="form-card">
        <div class="card-title">基本信息</div>
        
        <div class="form-grid">
          <div class="form-group">
            <label>旅客姓名 *</label>
            <input type="text" class="form-control" [(ngModel)]="form.passengerName" placeholder="请输入旅客姓名">
          </div>
          <div class="form-group">
            <label>身份证号 *</label>
            <input type="text" class="form-control" [(ngModel)]="form.idCardNo" placeholder="请输入身份证号">
          </div>
          <div class="form-group">
            <label>航班号 *</label>
            <input type="text" class="form-control" [(ngModel)]="form.flightNo" placeholder="如：CA1234">
          </div>
          <div class="form-group">
            <label>出发日期 *</label>
            <input type="date" class="form-control" [(ngModel)]="form.departureDate">
          </div>
          <div class="form-group">
            <label>出发地 *</label>
            <input type="text" class="form-control" [(ngModel)]="form.departure" placeholder="如：北京首都">
          </div>
          <div class="form-group">
            <label>目的地 *</label>
            <input type="text" class="form-control" [(ngModel)]="form.destination" placeholder="如：上海虹桥">
          </div>
        </div>
      </div>

      <div class="form-card">
        <div class="card-title">值机信息</div>
        
        <div class="form-grid">
          <div class="form-group">
            <label>座位号</label>
            <input type="text" class="form-control" [(ngModel)]="form.seatNo" placeholder="如：12A">
          </div>
          <div class="form-group">
            <label>登机口</label>
            <input type="text" class="form-control" [(ngModel)]="form.gate" placeholder="如：B05">
          </div>
          <div class="form-group">
            <label>登机时间</label>
            <input type="text" class="form-control" [(ngModel)]="form.boardingTime" placeholder="YYYY-MM-DD HH:mm:ss">
          </div>
        </div>

        <div class="tip">
          💡 座位号和登机口缺项时，记录将进入「待补正」状态
        </div>
      </div>

      <div class="form-card">
        <div class="card-title">
          行李信息
          <button class="btn btn-secondary btn-sm add-btn" (click)="addBaggage()">+ 添加行李</button>
        </div>

        <div class="baggage-list" *ngIf="form.baggageItems.length > 0">
          <div class="baggage-row" *ngFor="let bag of form.baggageItems; let i = index">
            <div class="form-group">
              <label>行李标签号</label>
              <input type="text" class="form-control" [(ngModel)]="bag.baggageTag" placeholder="如：CA1234001">
            </div>
            <div class="form-group">
              <label>重量(kg)</label>
              <input type="number" class="form-control" [(ngModel)]="bag.weight" step="0.5">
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
              <input type="text" class="form-control" [(ngModel)]="bag.remark" placeholder="备注说明">
            </div>
            <button class="btn btn-danger btn-sm remove-btn" (click)="removeBaggage(i)">删除</button>
          </div>
        </div>

        <div class="empty-tip" *ngIf="form.baggageItems.length === 0">
          暂无行李信息，可点击上方按钮添加
        </div>
      </div>

      <div class="form-actions">
        <button class="btn btn-secondary" (click)="goBack()">取消</button>
        <button class="btn btn-primary" (click)="submit()" [disabled]="submitting || !canSubmit">
          {{ submitting ? '提交中...' : '提交登记' }}
        </button>
      </div>

      <div class="error-banner" *ngIf="errorMsg">
        ⚠️ {{ errorMsg }}
      </div>
    </div>
  `,
  styles: [`
    .page-container {
      display: flex;
      flex-direction: column;
      gap: 20px;
      max-width: 900px;
    }
    .page-header h2 {
      margin: 0;
      font-size: 20px;
      color: #1e293b;
    }
    .form-card {
      background: white;
      border-radius: 12px;
      padding: 24px;
      box-shadow: 0 1px 3px rgba(0,0,0,0.08);
    }
    .card-title {
      font-size: 16px;
      font-weight: 600;
      color: #1e293b;
      margin-bottom: 20px;
      padding-bottom: 12px;
      border-bottom: 1px solid #f1f5f9;
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    .add-btn {
      margin: 0;
    }
    .form-grid {
      display: grid;
      grid-template-columns: 1fr 1fr 1fr;
      gap: 16px;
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
    .tip {
      margin-top: 16px;
      padding: 10px 14px;
      background: #fef3c7;
      color: #92400e;
      border-radius: 6px;
      font-size: 13px;
    }
    .baggage-list {
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    .baggage-row {
      display: grid;
      grid-template-columns: 2fr 1fr 1fr 2fr auto;
      gap: 12px;
      padding: 14px;
      background: #f8fafc;
      border-radius: 8px;
      align-items: end;
    }
    .remove-btn {
      margin-bottom: 0;
    }
    .empty-tip {
      text-align: center;
      color: #94a3b8;
      padding: 30px;
      font-size: 14px;
    }
    .form-actions {
      display: flex;
      justify-content: flex-end;
      gap: 12px;
    }
    .btn {
      padding: 10px 20px;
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
    .btn-danger {
      background: #ef4444;
      color: white;
      border-color: #ef4444;
    }
    .btn-danger:hover {
      background: #dc2626;
    }
    .btn:disabled {
      opacity: 0.5;
      cursor: not-allowed;
    }
    .error-banner {
      padding: 14px;
      background: #fef2f2;
      color: #dc2626;
      border-radius: 8px;
      font-size: 14px;
      border: 1px solid #fecaca;
    }
  `]
})
export class CreateComponent {
  form: any = {
    passengerName: '',
    idCardNo: '',
    flightNo: '',
    departure: '',
    destination: '',
    departureDate: '',
    seatNo: '',
    gate: '',
    boardingTime: '',
    baggageItems: [],
  };
  submitting = false;
  errorMsg = '';

  constructor(
    private router: Router,
    private service: CheckinService,
  ) {}

  get canSubmit(): boolean {
    return !!(
      this.form.passengerName &&
      this.form.idCardNo &&
      this.form.flightNo &&
      this.form.departure &&
      this.form.destination &&
      this.form.departureDate
    );
  }

  addBaggage() {
    this.form.baggageItems.push({
      baggageTag: '',
      weight: 20,
      type: 'checked',
      remark: '',
    });
  }

  removeBaggage(index: number) {
    this.form.baggageItems.splice(index, 1);
  }

  goBack() {
    this.router.navigate(['/list']);
  }

  submit() {
    if (!this.canSubmit) return;
    
    this.submitting = true;
    this.errorMsg = '';

    const currentUser = this.service.getCurrentUser();

    const payload = {
      ...this.form,
      handler: currentUser?.realName || '系统',
      handlerRole: currentUser?.role || 'checkin_staff',
    };

    this.service.createRecord(payload).subscribe({
      next: (res: any) => {
        this.submitting = false;
        if (res.id) {
          this.router.navigate(['/detail', res.id]);
        }
      },
      error: (err: any) => {
        this.submitting = false;
        if (err.status === 409) {
          this.errorMsg = `${err.error.error}：${err.error.reason}`;
        } else {
          this.errorMsg = err.error?.error || '提交失败，请重试';
        }
      }
    });
  }
}
