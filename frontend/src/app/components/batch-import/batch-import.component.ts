import { Component } from '@angular/core';
import { Router } from '@angular/router';
import { DeliveryService, ImportDetailResponse } from '../../services/delivery.service';
import { AuthService } from '../../services/auth.service';
import { HttpErrorResponse } from '@angular/common/http';

interface ImportRow {
  orderNo: string;
  storeName: string;
  deliveryDate: string;
  totalAmount: number;
  responsiblePerson: string;
  priority: string;
  deadline: string;
  currentHandler: string;
  loadingDetail: string;
  signDetail: string;
  differenceNote: string;
  auditRemark: string;
}

@Component({
  selector: 'app-batch-import',
  template: `
    <div class="page-header">
      <h2 class="page-title">批量导入配送出库单</h2>
    </div>

    <div *ngIf="message" class="alert" [ngClass]="messageType">{{ message }}</div>

    <div class="card">
      <div class="alert alert-info" style="margin-bottom: 20px;">
        <p style="font-weight: 600; margin-bottom: 8px;">导入说明：</p>
        <ul style="padding-left: 20px; line-height: 1.8;">
          <li>系统将根据「订单号」自动判断处理方式：<strong>新增</strong>（无此单号）、<strong>覆盖</strong>（单号已存在且状态为待核验/核验失败）、<strong>冲突</strong>（单号已存在且状态为核验完成）</li>
          <li>已完成（核验完成）的配送出库单不允许覆盖，会标记为冲突</li>
          <li>导入失败的项可以在「导入记录」中查看详细原因，并支持重试导入</li>
          <li>重试导入时保留原失败记录，新记录标记为「重试」</li>
        </ul>
      </div>

      <div class="form-group">
        <label class="form-label">文件名（模拟）</label>
        <input [(ngModel)]="fileName" style="width: 100%;" placeholder="例如：配送出库单_20260619.xlsx" value="配送出库单_导入示例.xlsx">
      </div>

      <div class="form-group">
        <label class="form-label">导入数据预览</label>
        <div style="overflow-x: auto;">
          <table>
            <thead>
              <tr>
                <th style="width: 40px;">#</th>
                <th>订单号</th>
                <th>门店</th>
                <th>配送日期</th>
                <th>金额</th>
                <th>责任人</th>
                <th>优先级</th>
                <th>截止时间</th>
                <th>当前处理人</th>
                <th>配送装车</th>
                <th>门店签收</th>
                <th>差异反馈</th>
                <th>审计备注</th>
                <th style="width: 60px;">操作</th>
              </tr>
            </thead>
            <tbody>
              <tr *ngFor="let row of rows; let i = index;">
                <td>{{ i + 1 }}</td>
                <td><input [(ngModel)]="row.orderNo" style="width: 140px;" placeholder="订单号"></td>
                <td><input [(ngModel)]="row.storeName" style="width: 120px;" placeholder="门店名称"></td>
                <td><input type="date" [(ngModel)]="row.deliveryDate" style="width: 140px;"></td>
                <td><input type="number" [(ngModel)]="row.totalAmount" style="width: 100px;" placeholder="0.00"></td>
                <td><input [(ngModel)]="row.responsiblePerson" style="width: 100px;" placeholder="责任人"></td>
                <td>
                  <select [(ngModel)]="row.priority" style="width: 80px;">
                    <option value="高">高</option>
                    <option value="中">中</option>
                    <option value="低">低</option>
                  </select>
                </td>
                <td><input type="date" [(ngModel)]="row.deadline" style="width: 140px;"></td>
                <td><input [(ngModel)]="row.currentHandler" style="width: 100px;" placeholder="处理人"></td>
                <td><input [(ngModel)]="row.loadingDetail" style="width: 160px;" placeholder="装车信息"></td>
                <td><input [(ngModel)]="row.signDetail" style="width: 160px;" placeholder="签收信息"></td>
                <td><input [(ngModel)]="row.differenceNote" style="width: 160px;" placeholder="差异说明"></td>
                <td><input [(ngModel)]="row.auditRemark" style="width: 140px;" placeholder="审计备注"></td>
                <td>
                  <button class="btn-danger" style="padding: 4px 10px; font-size: 12px;"
                          (click)="removeRow(i)">删除</button>
                </td>
              </tr>
              <tr *ngIf="rows.length === 0">
                <td colspan="14">
                  <div class="empty-state">暂无数据，点击下方「添加一行」或「加载示例数据」</div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <div class="flex gap-2">
        <button class="btn-secondary" (click)="addRow()">+ 添加一行</button>
        <button class="btn-secondary" (click)="loadSampleData()">加载示例数据</button>
        <button class="btn-secondary" (click)="clearAll()">清空</button>
        <span style="flex: 1;"></span>
        <button class="btn-primary" (click)="doImport()" [disabled]="importing || rows.length === 0">
          {{ importing ? '导入中...' : '开始导入' }}
        </button>
      </div>
    </div>

    <div *ngIf="importResult" class="card">
      <h3 class="section-title">导入结果</h3>
      <div class="flex gap-4" style="margin-bottom: 20px;">
        <div style="text-align: center; padding: 16px; background: #eff6ff; border-radius: 8px; flex: 1;">
          <div style="font-size: 24px; font-weight: 700; color: #1e40af;">{{ importResult.record.totalCount }}</div>
          <div style="font-size: 12px; color: #6b7280; margin-top: 4px;">总计</div>
        </div>
        <div style="text-align: center; padding: 16px; background: #dcfce7; border-radius: 8px; flex: 1;">
          <div style="font-size: 24px; font-weight: 700; color: #166534;">{{ importResult.record.successCount }}</div>
          <div style="font-size: 12px; color: #6b7280; margin-top: 4px;">成功</div>
        </div>
        <div style="text-align: center; padding: 16px; background: #fee2e2; border-radius: 8px; flex: 1;">
          <div style="font-size: 24px; font-weight: 700; color: #991b1b;">{{ importResult.record.failureCount }}</div>
          <div style="font-size: 12px; color: #6b7280; margin-top: 4px;">失败</div>
        </div>
      </div>

      <div style="overflow-x: auto;">
        <table>
          <thead>
            <tr>
              <th>行号</th>
              <th>订单号</th>
              <th>结果类型</th>
              <th>状态</th>
              <th>说明</th>
            </tr>
          </thead>
          <tbody>
            <tr *ngFor="let d of importResult.details">
              <td>{{ d.rowIndex }}</td>
              <td>{{ d.orderNo }}</td>
              <td>
                <span class="badge" [ngClass]="{
                  'badge-completed': d.resultType === '新增',
                  'badge-pending': d.resultType === '覆盖',
                  'badge-failed': d.resultType === '冲突'
                }">{{ d.resultType }}</span>
              </td>
              <td>
                <span *ngIf="d.success" class="badge badge-completed">成功</span>
                <span *ngIf="!d.success" class="badge badge-failed">失败</span>
              </td>
              <td style="color: #6b7280;">{{ d.errorMessage || '-' }}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <div class="mt-4 flex gap-2">
        <button class="btn-secondary" (click)="router.navigate(['/import-records', importResult.record.id])">
          查看完整导入记录
        </button>
      </div>
    </div>
  `
})
export class BatchImportComponent {
  fileName = '配送出库单_导入示例.xlsx';
  rows: ImportRow[] = [];
  importing = false;
  message = '';
  messageType = '';
  importResult: ImportDetailResponse | null = null;

  constructor(
    private deliveryService: DeliveryService,
    public authService: AuthService,
    public router: Router
  ) {}

  addRow(): void {
    this.rows.push({
      orderNo: '',
      storeName: '',
      deliveryDate: '',
      totalAmount: 0,
      responsiblePerson: this.authService.currentUser?.realName || '',
      priority: '中',
      deadline: '',
      currentHandler: this.authService.currentUser?.realName || '',
      loadingDetail: '',
      signDetail: '',
      differenceNote: '',
      auditRemark: ''
    });
  }

  removeRow(idx: number): void {
    this.rows.splice(idx, 1);
  }

  clearAll(): void {
    this.rows = [];
    this.importResult = null;
  }

  loadSampleData(): void {
    const today = new Date();
    const fmt = (d: Date) => d.toISOString().substring(0, 10);
    this.rows = [
      {
        orderNo: 'PS' + today.getFullYear() + String(today.getMonth() + 1).padStart(2, '0') + String(today.getDate()).padStart(2, '0') + '100',
        storeName: '通州万达店',
        deliveryDate: fmt(new Date(today.getTime() - 86400000)),
        totalAmount: 12500.00,
        responsiblePerson: '李娜',
        priority: '高',
        deadline: fmt(new Date(today.getTime() + 86400000)),
        currentHandler: '李娜',
        loadingDetail: '冷链配送车辆：京E·11111，装车时间：06:00',
        signDetail: '门店签收人：王主管，签收时间：08:30',
        differenceNote: '',
        auditRemark: '首次导入，正常流程'
      },
      {
        orderNo: 'PS20260619001',
        storeName: '朝阳门店（更新）',
        deliveryDate: fmt(new Date(today.getTime() - 86400000)),
        totalAmount: 16800.50,
        responsiblePerson: '李娜',
        priority: '高',
        deadline: fmt(new Date(today.getTime() + 86400000)),
        currentHandler: '李娜',
        loadingDetail: '冷链配送车辆：京A·88888，装车时间：06:30（已更新）',
        signDetail: '',
        differenceNote: '金额调整+800.50',
        auditRemark: '覆盖更新：配送路线优化'
      },
      {
        orderNo: 'PS20260619003',
        storeName: '西城金融街店（冲突测试）',
        deliveryDate: fmt(new Date(today.getTime() - 3 * 86400000)),
        totalAmount: 9999.99,
        responsiblePerson: '张伟',
        priority: '低',
        deadline: fmt(new Date(today.getTime() - 2 * 86400000)),
        currentHandler: '',
        loadingDetail: '',
        signDetail: '',
        differenceNote: '',
        auditRemark: '预期失败：已归档单据不允许覆盖'
      },
      {
        orderNo: '',
        storeName: '',
        deliveryDate: '',
        totalAmount: 0,
        responsiblePerson: '',
        priority: '中',
        deadline: '',
        currentHandler: '',
        loadingDetail: '',
        signDetail: '',
        differenceNote: '',
        auditRemark: ''
      }
    ];
  }

  doImport(): void {
    if (this.rows.length === 0) return;
    this.importing = true;
    this.message = '';
    this.importResult = null;

    const validRows = this.rows.filter(r => r.orderNo || r.storeName);

    this.deliveryService.batchImport(this.fileName, validRows).subscribe({
      next: (result) => {
        this.importing = false;
        this.importResult = result;
        this.showMessage(`导入完成：成功 ${result.record.successCount} 条，失败 ${result.record.failureCount} 条`, 'alert-success');
      },
      error: (err: HttpErrorResponse) => {
        this.importing = false;
        this.showMessage(err.error?.error || '导入失败', 'alert-error');
      }
    });
  }

  showMessage(msg: string, type: string): void {
    this.message = msg;
    this.messageType = type;
    setTimeout(() => {
      this.message = '';
    }, 3000);
  }
}
