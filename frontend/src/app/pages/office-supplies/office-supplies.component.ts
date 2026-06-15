import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../services/api.service';
import { OfficeSupply } from '../../types';

@Component({
  selector: 'app-office-supplies',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="page-head">
      <h2>🪑 办公用品主数据 / 库存台账</h2>
      <div class="actions">
        <button class="btn btn-default" (click)="mode='list'" [class.btn-primary]="mode==='list'">📦 库存视图</button>
        <button class="btn btn-default" (click)="mode='usage'" [class.btn-primary]="mode==='usage'">📊 用量统计</button>
      </div>
    </div>

    <div class="card" style="margin-bottom:16px; padding:14px 20px;">
      <div class="form-row" style="margin:0;">
        <div class="form-group">
          <label>关键字</label>
          <input type="text" [(ngModel)]="kw" placeholder="用品名/分类">
        </div>
        <div class="form-group">
          <label>分类</label>
          <select [(ngModel)]="cat">
            <option value="">全部分类</option>
            <option *ngFor="let c of categories">{{ c }}</option>
          </select>
        </div>
        <div class="form-group checkbox-wrap">
          <input type="checkbox" id="low" [(ngModel)]="lowOnly">
          <label for="low">仅低库存预警</label>
        </div>
      </div>
    </div>

    <div class="card" style="padding:0;">
      <div class="table-wrap" style="border:none; border-radius:10px;">
        <table *ngIf="mode==='list'">
          <thead>
            <tr><th>用品名</th><th>分类</th><th>规格</th><th>单位</th><th>当前库存</th><th>安全库存</th><th>库存水位</th><th>状态</th></tr>
          </thead>
          <tbody>
            <tr *ngFor="let s of filtered">
              <td><b>{{ s.name }}</b></td>
              <td style="font-size:12px; color:#8c8c8c;">{{ s.category }}</td>
              <td style="font-size:12px;">{{ s.spec }}</td>
              <td>{{ s.unit }}</td>
              <td style="font-size:16px; font-weight:600;">{{ s.stock }}</td>
              <td>{{ s.min_stock }}</td>
              <td style="width:200px;">
                <div class="progress-bar">
                  <div class="fill"
                    [class.warn]="s.stock > s.min_stock && s.stock <= s.min_stock*2"
                    [class.danger]="s.stock <= s.min_stock"
                    [style.width]="Math.min(100, s.stock / Math.max(s.min_stock*3,1) * 100) + '%'"></div>
                </div>
                <div style="font-size:11px; color:#8c8c8c; margin-top:2px;">
                  {{ s.stock <= s.min_stock ? '⚠️ 库存已低于安全线' : (s.stock <= s.min_stock*2 ? '⚠️ 库存偏低' : '正常') }}
                </div>
              </td>
              <td>
                <span *ngIf="s.stock <= s.min_stock" class="tag tag-exception">低库存</span>
                <span *ngIf="s.stock > s.min_stock && s.stock <= s.min_stock*2" class="tag tag-near">偏低</span>
                <span *ngIf="s.stock > s.min_stock*2" class="tag tag-synced">正常</span>
              </td>
            </tr>
          </tbody>
        </table>

        <table *ngIf="mode==='usage'">
          <thead>
            <tr><th>用品名</th><th>分类</th><th>规格</th><th>当前库存</th><th>累计发放数量</th><th>申领单数</th><th>库存状态</th></tr>
          </thead>
          <tbody>
            <tr *ngFor="let s of usageFiltered">
              <td><b>{{ s.name }}</b></td>
              <td style="font-size:12px; color:#8c8c8c;">{{ s.category }}</td>
              <td style="font-size:12px;">{{ s.spec }}</td>
              <td>{{ s.stock }} {{ s.unit }}</td>
              <td style="font-weight:600;">
                {{ s.used_qty || 0 }}
                <span style="color:#8c8c8c; font-size:12px;">{{ s.unit }}</span>
              </td>
              <td>{{ s.request_count || 0 }} 单</td>
              <td>
                <span *ngIf="(s.used_qty||0) > 0" class="tag tag-approved">高频使用</span>
                <span *ngIf="!(s.used_qty||0)" class="tag tag-normal">未使用</span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  `
})
export class OfficeSuppliesComponent implements OnInit {
  Math = Math;
  all: OfficeSupply[] = [];
  usage: OfficeSupply[] = [];
  categories: string[] = [];
  mode: 'list' | 'usage' = 'list';
  kw = ''; cat = ''; lowOnly = false;

  constructor(private api: ApiService) {}

  ngOnInit() {
    this.load();
  }

  load() {
    this.api.listSupplies().subscribe((res: any) => {
      if (res.success) {
        this.all = res.data;
        this.categories = Array.from(new Set(res.data.map((x: OfficeSupply) => x.category)));
      }
    });
    this.api.supplyUsage().subscribe((res: any) => { if (res.success) this.usage = res.data; });
  }

  get filtered() {
    return this.all.filter(s => {
      if (this.kw && !(s.name.includes(this.kw) || s.category.includes(this.kw))) return false;
      if (this.cat && s.category !== this.cat) return false;
      if (this.lowOnly && s.stock > s.min_stock) return false;
      return true;
    });
  }

  get usageFiltered() {
    return this.usage.filter(s => {
      if (this.kw && !(s.name.includes(this.kw) || s.category.includes(this.kw))) return false;
      if (this.cat && s.category !== this.cat) return false;
      return true;
    }).sort((a, b) => (b.used_qty || 0) - (a.used_qty || 0));
  }
}
