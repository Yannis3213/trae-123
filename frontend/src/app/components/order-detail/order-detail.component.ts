import { Component, OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { OrderService, UpdateDispatchReq, UpdateReceiptReq, CreateOrderReq, SupplementReq } from '../../services/order.service';
import { AuthService } from '../../services/auth.service';
import { ShippingOrder, AuditLog, UserRole, OrderDetailResponse } from '../../models';

type TabKey = 'base' | 'delegate' | 'dispatch' | 'receipt' | 'audit' | 'supplement';

@Component({
  selector: 'app-order-detail',
  template: `
    <div class="page" style="min-width:1100px;">
      <div *ngIf="loading" class="alert alert-info">加载中...</div>
      <ng-container *ngIf="detail && !loading">
        <div class="card order-header">
          <div class="left">
            <div style="display:flex; align-items:center; gap:14px;">
              <h1 style="font-size:18px; font-weight:700;">运输订单：{{ order.orderNo }}</h1>
              <span class="tag" [ngClass]="tagClass(order.currentStatus)">{{ order.currentStatus }}</span>
              <span class="badge">v{{ order.version }}</span>
              <span *ngIf="order.isSupplement" class="tag tag-supplement">补录记录</span>
            </div>
            <div class="meta-line" style="margin-top:8px;">
              <span>下单：{{ order.orderDate }}</span>
              <span>创建人：{{ order.createdByName }}（{{ order.createdBy }}）</span>
              <span>当前处理人：{{ order.currentHandler }}</span>
              <span>更新时间：{{ formatTime(order.updatedAt) }}</span>
            </div>
          </div>
          <div class="actions">
            <button class="btn btn-default btn-sm" routerLink="/orders">← 返回列表</button>
            <button *ngIf="order.currentStatus !== '已归档' && !order.isSupplement"
                    class="btn btn-info btn-sm" (click)="openSupplement()">➕ 移动补录（不覆盖原值）</button>
            <button *ngIf="!order.isSupplement && canEditDelegate"
                    class="btn btn-warning btn-sm" (click)="openEditDelegate()">编辑运输委托</button>
            <button *ngIf="!order.isSupplement && canEditDispatch"
                    class="btn btn-warning btn-sm" (click)="openEditDispatch()">编辑车辆调度</button>
            <button *ngIf="!order.isSupplement && canEditReceipt"
                    class="btn btn-warning btn-sm" (click)="openEditReceipt()">编辑签收回单</button>
            <button *ngIf="!order.isSupplement && canSubmitReview"
                    class="btn btn-info btn-sm" (click)="changeStatus('submit_review', '提交复核')">提交复核</button>
            <button *ngIf="!order.isSupplement && canSubmitArchive"
                    class="btn btn-warning btn-sm" (click)="changeStatus('submit_archive', '调度提交归档复核')">提交归档</button>
            <button *ngIf="!order.isSupplement && canConfirmArchive"
                    class="btn btn-success btn-sm" (click)="changeStatus('confirm_archive', '运营确认归档')">确认归档</button>
            <button *ngIf="!order.isSupplement && canReject"
                    class="btn btn-danger btn-sm" (click)="changeStatus('reject', '驳回修改')">驳回修改</button>
            <button *ngIf="!order.isSupplement && canReopen"
                    class="btn btn-primary btn-sm" (click)="changeStatus('reopen', '重开订单')">重开订单</button>
          </div>
        </div>

        <div *ngIf="order.auditRemark" class="alert alert-info" style="margin-top:12px;">
          🔔 最新审计备注：{{ order.auditRemark }}
        </div>

        <div *ngIf="detail?.supplements?.length" class="card" style="margin-top:12px;">
          <div class="card-header">
            <h2 class="card-title">📝 关联补录记录（{{ detail.supplements.length }} 条）- 原值保留，补录另存</h2>
          </div>
          <div class="card-body">
            <div class="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>补录单号</th>
                    <th>补录时间</th>
                    <th>补录人</th>
                    <th>补录说明</th>
                    <th>关键字段差异</th>
                    <th style="width:120px;">操作</th>
                  </tr>
                </thead>
                <tbody>
                  <tr *ngFor="let s of detail.supplements">
                    <td><a (click)="loadSupplement(s)">{{ s.orderNo }}</a></td>
                    <td>{{ formatTime(s.createdAt) }}</td>
                    <td>{{ s.createdByName }}</td>
                    <td style="max-width:240px;">{{ s.auditRemark || s.delegateRemark || '—' }}</td>
                    <td style="max-width:360px;">
                      <ng-container *ngIf="getDiff(order, s).length">
                        <span *ngFor="let d of getDiff(order, s).slice(0,3)" class="tag tag-supplement" style="margin-right:4px;">
                          {{ d }}
                        </span>
                        <span *ngIf="getDiff(order, s).length > 3" style="color:#9ca3af;">+{{ getDiff(order, s).length - 3 }}项</span>
                      </ng-container>
                      <span *ngIf="!getDiff(order, s).length" style="color:#9ca3af;">无字段变更</span>
                    </td>
                    <td>
                      <button class="btn btn-default btn-sm" (click)="loadSupplement(s)">查看补录</button>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <div *ngIf="viewingSupplement" class="card" style="margin-top:12px;">
          <div class="card-header">
            <h2 class="card-title">🔀 原记录 vs 补录记录对比视图</h2>
            <button class="btn btn-default btn-sm" (click)="viewingSupplement = null;">返回原记录</button>
          </div>
          <div class="card-body">
            <div class="compare-row">
              <div class="compare-col original">
                <div class="col-title" style="color:#92400e;">📜 原记录 {{ order.orderNo }}（{{ order.createdByName }}）</div>
                <div class="form-row form-row-2">
                  <ng-container *ngFor="let f of diffFields">
                    <div class="form-group">
                      <label>{{ f.label }}</label>
                      <div [class.diff-before]="isDiff(f.key, order, viewingSupplement)">
                        {{ getVal(order, f.key) || '—' }}
                      </div>
                    </div>
                  </ng-container>
                </div>
              </div>
              <div class="compare-col supplement">
                <div class="col-title" style="color:#065f46;">📝 补录记录 {{ viewingSupplement.orderNo }}（{{ viewingSupplement.createdByName }}）</div>
                <div class="form-row form-row-2">
                  <ng-container *ngFor="let f of diffFields">
                    <div class="form-group">
                      <label>{{ f.label }}</label>
                      <div [class.diff-after]="isDiff(f.key, order, viewingSupplement)">
                        {{ getVal(viewingSupplement, f.key) || '—' }}
                      </div>
                    </div>
                  </ng-container>
                </div>
                <div *ngIf="viewingSupplement.auditRemark" class="alert alert-info" style="margin-top:10px;">
                  补录说明：{{ viewingSupplement.auditRemark }}
                </div>
              </div>
            </div>
          </div>
        </div>

        <div class="card" style="margin-top:12px;">
          <div class="card-header" style="padding: 0 20px;">
            <div class="tabs" style="border-bottom:none; margin-bottom:0;">
              <button class="tab" [class.active]="tab === 'base'" (click)="tab = 'base'">📌 基础信息</button>
              <button class="tab" [class.active]="tab === 'delegate'" (click)="tab = 'delegate'">📝 运输委托</button>
              <button class="tab" [class.active]="tab === 'dispatch'" (click)="tab = 'dispatch'">🚚 车辆调度</button>
              <button class="tab" [class.active]="tab === 'receipt'" (click)="tab = 'receipt'">📄 签收回单</button>
              <button class="tab" [class.active]="tab === 'supplement'" (click)="tab = 'supplement'"
                      *ngIf="detail.original">📜 原运输订单</button>
              <button class="tab" [class.active]="tab === 'audit'" (click)="tab = 'audit'">
                🔍 审计轨迹
                <span class="badge" style="margin-left:6px;">{{ auditLogs.length }}</span>
              </button>
            </div>
          </div>
          <div class="card-body">
            <div *ngIf="tab === 'base'" class="form-row form-row-2">
              <div class="form-group"><label>运输订单号</label><div>{{ order.orderNo }}</div></div>
              <div class="form-group"><label>版本号</label><div>v{{ order.version }}</div></div>
              <div class="form-group"><label>订单状态</label><div><span class="tag" [ngClass]="tagClass(order.currentStatus)">{{ order.currentStatus }}</span></div></div>
              <div class="form-group"><label>当前处理人</label><div>{{ order.currentHandler || '—' }}</div></div>
              <div class="form-group"><label>下单日期</label><div>{{ order.orderDate || '—' }}</div></div>
              <div class="form-group"><label>结算方式</label><div>{{ order.paymentMethod || '—' }}</div></div>
              <div class="form-group"><label>创建人</label><div>{{ order.createdByName }}（{{ order.createdBy }}）</div></div>
              <div class="form-group"><label>运费</label><div style="color:#dc2626; font-weight:600;">{{ order.freightFee || '—' }}</div></div>
              <div class="form-group" style="grid-column: span 2;"><label>审计备注</label>
                <div style="background:#f9fafb; padding:10px; border-radius:6px;">{{ order.auditRemark || '暂无审计备注' }}</div>
              </div>
            </div>

            <div *ngIf="tab === 'delegate'">
              <h3 class="section-title">运输委托信息（客服专员录入）</h3>
              <div class="form-row">
                <div class="form-group"><label>客户名称</label><div>{{ order.customerName || '—' }}</div></div>
                <div class="form-group"><label>客户联系人</label><div>{{ order.customerContact || '—' }}</div></div>
                <div class="form-group"><label>客户联系电话</label><div>{{ order.customerPhone || '—' }}</div></div>
              </div>
              <div class="form-row">
                <div class="form-group"><label>货物名称</label><div>{{ order.goodsName || '—' }}</div></div>
                <div class="form-group"><label>货物重量</label><div>{{ order.goodsWeight || '—' }}</div></div>
                <div class="form-group"><label>货物体积</label><div>{{ order.goodsVolume || '—' }}</div></div>
                <div class="form-group"><label>件数</label><div>{{ order.goodsQuantity || 0 }}</div></div>
              </div>
              <div class="form-row form-row-2">
                <div class="form-group"><label>发货地址</label>
                  <div style="background:#f9fafb; padding:10px; border-radius:6px;">{{ order.shipFrom || '—' }}</div>
                </div>
                <div class="form-group"><label>收货地址</label>
                  <div style="background:#f9fafb; padding:10px; border-radius:6px;">{{ order.shipTo || '—' }}</div>
                </div>
              </div>
              <div class="form-row form-row-4">
                <div class="form-group"><label>计划发运日期</label><div>{{ order.planShipDate || '—' }}</div></div>
                <div class="form-group"><label>计划到达日期</label><div>{{ order.planArriveDate || '—' }}</div></div>
              </div>
              <div class="form-group" style="margin-top:12px;"><label>运输委托备注</label>
                <div style="background:#f9fafb; padding:10px; border-radius:6px; min-height:50px;">{{ order.delegateRemark || '—' }}</div>
              </div>
            </div>

            <div *ngIf="tab === 'dispatch'">
              <h3 class="section-title">车辆调度信息（调度主管核对）</h3>
              <div *ngIf="!order.vehiclePlate" class="alert alert-warning">
                ⚠️ 暂未录入车辆调度信息，请调度主管补充。
              </div>
              <div class="form-row">
                <div class="form-group"><label>车牌号</label><div>{{ order.vehiclePlate || '—' }}</div></div>
                <div class="form-group"><label>司机姓名</label><div>{{ order.driverName || '—' }}</div></div>
                <div class="form-group"><label>司机联系电话</label><div>{{ order.driverPhone || '—' }}</div></div>
                <div class="form-group"><label>车辆类型</label><div>{{ order.vehicleType || '—' }}</div></div>
              </div>
              <div class="form-row">
                <div class="form-group"><label>实际装载重量</label><div>{{ order.loadWeight || '—' }}</div></div>
                <div class="form-group"><label>调度发运日期</label><div>{{ order.dispatchDate || '—' }}</div></div>
                <div class="form-group"><label>实际发运日期</label><div>{{ order.actualShipDate || '—' }}</div></div>
              </div>
              <div class="form-group" style="margin-top:12px;"><label>调度备注</label>
                <div style="background:#f9fafb; padding:10px; border-radius:6px; min-height:50px;">{{ order.dispatchRemark || '—' }}</div>
              </div>
            </div>

            <div *ngIf="tab === 'receipt'">
              <h3 class="section-title">签收回单信息（调度/运营确认）</h3>
              <div *ngIf="!order.signPerson && !order.receiptNo" class="alert alert-warning">
                ⚠️ 暂未录入签收回单信息。
              </div>
              <div class="form-row form-row-4">
                <div class="form-group"><label>实际到达日期</label><div>{{ order.actualArriveDate || '—' }}</div></div>
                <div class="form-group"><label>签收日期</label><div>{{ order.signDate || '—' }}</div></div>
                <div class="form-group"><label>签收人</label><div>{{ order.signPerson || '—' }}</div></div>
                <div class="form-group"><label>签收人电话</label><div>{{ order.signPhone || '—' }}</div></div>
              </div>
              <div class="form-row form-row-4">
                <div class="form-group"><label>签收状态</label>
                  <div><span *ngIf="order.signStatus" class="tag tag-archived">{{ order.signStatus }}</span><span *ngIf="!order.signStatus">—</span></div>
                </div>
                <div class="form-group"><label>回单号</label><div>{{ order.receiptNo || '—' }}</div></div>
                <div class="form-group"><label>回单状态</label>
                  <div><span *ngIf="order.receiptStatus" class="tag tag-pending">{{ order.receiptStatus }}</span><span *ngIf="!order.receiptStatus">—</span></div>
                </div>
              </div>
              <div class="form-group" style="margin-top:12px;"><label>签收备注</label>
                <div style="background:#f9fafb; padding:10px; border-radius:6px; min-height:50px;">{{ order.signRemark || '—' }}</div>
              </div>
            </div>

            <div *ngIf="tab === 'supplement' && detail.original">
              <h3 class="section-title">原运输订单记录（补录来源，原值保留未改动）</h3>
              <div class="form-row">
                <div class="form-group"><label>原单号</label><div>{{ detail.original.orderNo }}</div></div>
                <div class="form-group"><label>版本</label><div>v{{ detail.original.version }}</div></div>
                <div class="form-group"><label>原状态</label><div>{{ detail.original.currentStatus }}</div></div>
                <div class="form-group"><label>创建人</label><div>{{ detail.original.createdByName }}</div></div>
              </div>
              <div class="form-row form-row-2">
                <div class="form-group"><label>客户名称（原）</label><div>{{ detail.original.customerName }}</div></div>
                <div class="form-group"><label>客户联系人（原）</label><div>{{ detail.original.customerContact }}</div></div>
                <div class="form-group"><label>客户电话（原）</label><div>{{ detail.original.customerPhone }}</div></div>
                <div class="form-group"><label>货物名称（原）</label><div>{{ detail.original.goodsName }}</div></div>
              </div>
            </div>

            <div *ngIf="tab === 'audit'">
              <h3 class="section-title">审计轨迹（操作人 · 前后状态 · 失败原因 · 版本变更）</h3>
              <div *ngIf="!auditLogs.length" class="alert alert-info">暂无审计记录</div>
              <div class="timeline">
                <div *ngFor="let log of auditLogs" class="timeline-item">
                  <div class="timeline-time">{{ formatTime(log.timestamp) }}</div>
                  <div class="timeline-title">
                    <span class="tag tag-pending">{{ log.action }}</span>
                    <span>{{ log.operatorName }}</span>
                    <span class="badge" [ngClass]="roleBadgeClass(log.operatorRole)">
                      {{ roleName(log.operatorRole) }}
                    </span>
                  </div>
                  <div class="timeline-desc" style="margin-top:6px;">
                    <div style="display:flex; flex-wrap:wrap; gap:8px 20px;">
                      <span *ngIf="log.prevStatus || log.currStatus">
                        状态：<b *ngIf="log.prevStatus" [ngStyle]="{color:'#dc2626'}">{{ log.prevStatus }}</b>
                        <span *ngIf="log.prevStatus && log.currStatus"> → </span>
                        <b *ngIf="log.currStatus" [ngStyle]="{color:'#059669'}">{{ log.currStatus }}</b>
                      </span>
                      <span *ngIf="log.prevHandler || log.currHandler">
                        处理人：<b *ngIf="log.prevHandler">{{ log.prevHandler }}</b>
                        <span *ngIf="log.prevHandler && log.currHandler"> → </span>
                        <b *ngIf="log.currHandler">{{ log.currHandler }}</b>
                      </span>
                      <span *ngIf="log.prevVersion || log.currVersion">
                        版本：<b>v{{ log.prevVersion }}</b> → <b>v{{ log.currVersion }}</b>
                      </span>
                    </div>
                    <div *ngIf="log.auditRemark" style="margin-top:6px;">
                      备注：<code style="background:#f3f4f6; padding:2px 6px; border-radius:3px;">{{ log.auditRemark }}</code>
                    </div>
                    <div *ngIf="log.failureReason" style="margin-top:6px; color:#dc2626;">
                      ❌ 失败原因：{{ log.failureReason }}
                    </div>
                    <div *ngIf="log.fieldChanges" style="margin-top:6px;">
                      <details>
                        <summary style="cursor:pointer; color:#6b7280; font-size:12px;">📋 字段变更明细</summary>
                        <pre style="margin-top:8px; background:#f9fafb; padding:10px; border-radius:6px; font-size:12px; overflow:auto; max-height:200px;">{{ formatFieldChanges(log.fieldChanges) }}</pre>
                      </details>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </ng-container>

      <div *ngIf="showEditDelegate" class="modal-mask" (click.self)="showEditDelegate = false">
        <div class="modal">
          <div class="modal-header">
            <h3 class="modal-title">编辑运输委托信息</h3>
            <button class="modal-close" (click)="showEditDelegate = false">×</button>
          </div>
          <div class="modal-body">
            <div *ngIf="formErr" class="alert alert-error">{{ formErr }}</div>
            <h4 class="section-title">客户/货物信息</h4>
            <div class="form-row"><div class="form-group"><label>客户名称 *</label>
              <input [(ngModel)]="delegateForm.customerName"/></div>
              <div class="form-group"><label>客户联系人 *</label><input [(ngModel)]="delegateForm.customerContact"/></div>
              <div class="form-group"><label>客户电话 *</label><input [(ngModel)]="delegateForm.customerPhone"/></div>
            </div>
            <div class="form-row">
              <div class="form-group"><label>货物名称 *</label><input [(ngModel)]="delegateForm.goodsName"/></div>
              <div class="form-group"><label>重量</label><input [(ngModel)]="delegateForm.goodsWeight"/></div>
              <div class="form-group"><label>体积</label><input [(ngModel)]="delegateForm.goodsVolume"/></div>
              <div class="form-group"><label>件数</label><input type="number" [(ngModel)]="delegateForm.goodsQuantity"/></div>
            </div>
            <div class="form-row form-row-2">
              <div class="form-group"><label>发货地 *</label><textarea rows="2" [(ngModel)]="delegateForm.shipFrom"></textarea></div>
              <div class="form-group"><label>收货地 *</label><textarea rows="2" [(ngModel)]="delegateForm.shipTo"></textarea></div>
            </div>
            <h4 class="section-title">运输计划</h4>
            <div class="form-row">
              <div class="form-group"><label>下单日期</label><input type="date" [(ngModel)]="delegateForm.orderDate"/></div>
              <div class="form-group"><label>计划发运</label><input type="date" [(ngModel)]="delegateForm.planShipDate"/></div>
              <div class="form-group"><label>计划到达</label><input type="date" [(ngModel)]="delegateForm.planArriveDate"/></div>
              <div class="form-group"><label>运费</label><input [(ngModel)]="delegateForm.freightFee" placeholder="如：￥5,000.00"/></div>
              <div class="form-group"><label>结算方式</label>
                <select [(ngModel)]="delegateForm.paymentMethod">
                  <option value="">请选择</option><option>月结</option><option>货到付款</option><option>现付</option><option>回单付</option>
                </select>
              </div>
            </div>
            <div class="form-group"><label>委托备注</label>
              <textarea rows="2" [(ngModel)]="delegateForm.delegateRemark"></textarea>
            </div>
          </div>
          <div class="modal-footer">
            <button class="btn btn-default" (click)="showEditDelegate = false">取消</button>
            <button class="btn btn-primary" (click)="saveDelegate()" [disabled]="saving">
              {{ saving ? '保存中...' : '保存' }}
            </button>
          </div>
        </div>
      </div>

      <div *ngIf="showEditDispatch" class="modal-mask" (click.self)="showEditDispatch = false">
        <div class="modal modal-md">
          <div class="modal-header">
            <h3 class="modal-title">编辑车辆调度信息</h3>
            <button class="modal-close" (click)="showEditDispatch = false">×</button>
          </div>
          <div class="modal-body">
            <div *ngIf="formErr" class="alert alert-error">{{ formErr }}</div>
            <div class="form-row">
              <div class="form-group"><label>车牌号</label><input [(ngModel)]="dispatchForm.vehiclePlate" placeholder="如：沪A·12345"/></div>
              <div class="form-group"><label>车辆类型</label><input [(ngModel)]="dispatchForm.vehicleType" placeholder="如：厢式货车（9.6米）"/></div>
              <div class="form-group"><label>司机姓名</label><input [(ngModel)]="dispatchForm.driverName"/></div>
              <div class="form-group"><label>司机电话</label><input [(ngModel)]="dispatchForm.driverPhone"/></div>
            </div>
            <div class="form-row">
              <div class="form-group"><label>装载重量</label><input [(ngModel)]="dispatchForm.loadWeight" placeholder="如：5,000kg"/></div>
              <div class="form-group"><label>调度日期</label><input type="date" [(ngModel)]="dispatchForm.dispatchDate"/></div>
              <div class="form-group"><label>实际发运日期</label><input type="date" [(ngModel)]="dispatchForm.actualShipDate"/></div>
            </div>
            <div class="form-group"><label>调度备注</label>
              <textarea rows="3" [(ngModel)]="dispatchForm.dispatchRemark"></textarea>
            </div>
          </div>
          <div class="modal-footer">
            <button class="btn btn-default" (click)="showEditDispatch = false">取消</button>
            <button class="btn btn-primary" (click)="saveDispatch()" [disabled]="saving">
              {{ saving ? '保存中...' : '保存' }}
            </button>
          </div>
        </div>
      </div>

      <div *ngIf="showEditReceipt" class="modal-mask" (click.self)="showEditReceipt = false">
        <div class="modal modal-md">
          <div class="modal-header">
            <h3 class="modal-title">编辑签收回单信息</h3>
            <button class="modal-close" (click)="showEditReceipt = false">×</button>
          </div>
          <div class="modal-body">
            <div *ngIf="formErr" class="alert alert-error">{{ formErr }}</div>
            <div class="form-row">
              <div class="form-group"><label>实际到达日期</label><input type="date" [(ngModel)]="receiptForm.actualArriveDate"/></div>
              <div class="form-group"><label>签收日期</label><input type="date" [(ngModel)]="receiptForm.signDate"/></div>
              <div class="form-group"><label>签收人</label><input [(ngModel)]="receiptForm.signPerson"/></div>
              <div class="form-group"><label>签收人电话</label><input [(ngModel)]="receiptForm.signPhone"/></div>
            </div>
            <div class="form-row">
              <div class="form-group"><label>签收状态</label>
                <select [(ngModel)]="receiptForm.signStatus">
                  <option value="">请选择</option>
                  <option>完好签收</option><option>破损签收</option><option>拒收</option><option>部分签收</option>
                </select>
              </div>
              <div class="form-group"><label>回单号</label><input [(ngModel)]="receiptForm.receiptNo"/></div>
              <div class="form-group"><label>回单状态</label>
                <select [(ngModel)]="receiptForm.receiptStatus">
                  <option value="">请选择</option>
                  <option>回单在途</option><option>回单已回收</option><option>回单已寄回</option>
                </select>
              </div>
            </div>
            <div class="form-group"><label>签收备注</label>
              <textarea rows="3" [(ngModel)]="receiptForm.signRemark"></textarea>
            </div>
          </div>
          <div class="modal-footer">
            <button class="btn btn-default" (click)="showEditReceipt = false">取消</button>
            <button class="btn btn-primary" (click)="saveReceipt()" [disabled]="saving">
              {{ saving ? '保存中...' : '保存' }}
            </button>
          </div>
        </div>
      </div>

      <div *ngIf="showSupplementModal" class="modal-mask" (click.self)="showSupplementModal = false">
        <div class="modal">
          <div class="modal-header">
            <h3 class="modal-title">📝 移动补录（新建补录记录，不覆盖运输订单原值）</h3>
            <button class="modal-close" (click)="showSupplementModal = false">×</button>
          </div>
          <div class="modal-body">
            <div class="alert alert-info">
              💡 说明：补录信息将作为独立记录保存，运输订单原值不会被修改。详情页可同时查看原记录和补录记录对比。
            </div>
            <div *ngIf="formErr" class="alert alert-error">{{ formErr }}</div>
            <h4 class="section-title">补录信息（如某字段不变，请保留原值）</h4>
            <div class="form-row">
              <div class="form-group"><label>客户名称</label><input [(ngModel)]="supplementForm.customerName"/></div>
              <div class="form-group"><label>客户联系人</label><input [(ngModel)]="supplementForm.customerContact"/></div>
              <div class="form-group"><label>客户电话</label><input [(ngModel)]="supplementForm.customerPhone"/></div>
            </div>
            <div class="form-row">
              <div class="form-group"><label>货物名称</label><input [(ngModel)]="supplementForm.goodsName"/></div>
              <div class="form-group"><label>重量</label><input [(ngModel)]="supplementForm.goodsWeight"/></div>
              <div class="form-group"><label>体积</label><input [(ngModel)]="supplementForm.goodsVolume"/></div>
              <div class="form-group"><label>件数</label><input type="number" [(ngModel)]="supplementForm.goodsQuantity"/></div>
            </div>
            <div class="form-row form-row-2">
              <div class="form-group"><label>发货地</label><textarea rows="2" [(ngModel)]="supplementForm.shipFrom"></textarea></div>
              <div class="form-group"><label>收货地</label><textarea rows="2" [(ngModel)]="supplementForm.shipTo"></textarea></div>
            </div>
            <div class="form-group"><label>补录说明 *（必填，将写入审计轨迹）</label>
              <textarea rows="2" [(ngModel)]="supplementForm.remark" placeholder="请说明补录原因，如：客户联系人变更、货物信息更正等"></textarea>
            </div>
          </div>
          <div class="modal-footer">
            <button class="btn btn-default" (click)="showSupplementModal = false">取消</button>
            <button class="btn btn-primary" (click)="saveSupplement()" [disabled]="saving || !supplementForm.remark">
              {{ saving ? '保存中...' : '提交补录' }}
            </button>
          </div>
        </div>
      </div>
    </div>
  `,
})
export class OrderDetailComponent implements OnInit {
  orderId = 0;
  loading = true;
  detail: OrderDetailResponse | null = null;
  order!: ShippingOrder;
  auditLogs: AuditLog[] = [];
  tab: TabKey = 'base';
  viewingSupplement: ShippingOrder | null = null;

  role: UserRole = 'customer_service';
  formErr = '';
  saving = false;

  showEditDelegate = false;
  showEditDispatch = false;
  showEditReceipt = false;
  showSupplementModal = false;

  delegateForm: CreateOrderReq = this.emptyDelegate();
  dispatchForm: UpdateDispatchReq = this.emptyDispatch();
  receiptForm: UpdateReceiptReq = this.emptyReceipt();
  supplementForm: SupplementReq = { ...this.emptyDelegate(), remark: '' } as any;

  diffFields = [
    { key: 'customerName', label: '客户名称' },
    { key: 'customerContact', label: '联系人' },
    { key: 'customerPhone', label: '联系电话' },
    { key: 'goodsName', label: '货物名称' },
    { key: 'goodsWeight', label: '重量' },
    { key: 'goodsVolume', label: '体积' },
    { key: 'goodsQuantity', label: '件数' },
    { key: 'shipFrom', label: '发货地' },
    { key: 'shipTo', label: '收货地' },
    { key: 'planShipDate', label: '计划发运' },
    { key: 'planArriveDate', label: '计划到达' },
    { key: 'freightFee', label: '运费' },
    { key: 'paymentMethod', label: '结算方式' },
    { key: 'delegateRemark', label: '委托备注' },
  ];

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private orderSvc: OrderService,
    private authSvc: AuthService,
  ) {}

  private emptyDelegate(): CreateOrderReq {
    return { orderDate:'', customerName:'', customerContact:'', customerPhone:'', goodsName:'',
      goodsWeight:'', goodsVolume:'', goodsQuantity:0, shipFrom:'', shipTo:'', planShipDate:'',
      planArriveDate:'', freightFee:'', paymentMethod:'', delegateRemark:'' };
  }
  private emptyDispatch(): UpdateDispatchReq {
    return { vehiclePlate:'', driverName:'', driverPhone:'', vehicleType:'', loadWeight:'',
      dispatchDate:'', dispatchRemark:'', actualShipDate:'' };
  }
  private emptyReceipt(): UpdateReceiptReq {
    return { actualArriveDate:'', signDate:'', signPerson:'', signPhone:'', signStatus:'',
      signRemark:'', receiptNo:'', receiptStatus:'' };
  }

  get isCs() { return this.role === 'customer_service'; }
  get isDispatcher() { return this.role === 'dispatcher'; }
  get isOpMgr() { return this.role === 'operations_manager'; }
  get canEditDelegate() { return (this.isCs || this.isDispatcher) && this.order.currentStatus !== '已归档'; }
  get canEditDispatch() { return this.isDispatcher && this.order.currentStatus !== '已归档'; }
  get canEditReceipt() { return (this.isDispatcher || this.isOpMgr) && this.order.currentStatus !== '已归档'; }
  get canSubmitReview() { return (this.isCs || this.isDispatcher) && this.order.currentStatus === '草稿'; }
  get canSubmitArchive() { return this.isDispatcher && (this.order.currentStatus === '草稿' || this.order.currentStatus === '待复核'); }
  get canConfirmArchive() { return this.isOpMgr && this.order.currentStatus === '待复核'; }
  get canReject() { return (this.isDispatcher || this.isOpMgr) && this.order.currentStatus !== '已归档'; }
  get canReopen() { return this.isOpMgr && this.order.currentStatus === '已归档'; }

  ngOnInit() {
    this.role = this.authSvc.getRole() as UserRole;
    this.route.params.subscribe(p => {
      this.orderId = +p['id'];
      this.reload();
    });
  }

  reload() {
    this.loading = true;
    this.orderSvc.getOrder(this.orderId).subscribe(r => {
      this.detail = r;
      this.order = r.order;
      this.loading = false;
    }, () => this.loading = false);
    this.orderSvc.getAuditLogs(this.orderId).subscribe(r => this.auditLogs = r.list);
  }

  formatTime(s: string) {
    if (!s) return '—';
    return s.replace('T', ' ').slice(0, 16);
  }
  tagClass(s: string) {
    if (s === '草稿') return 'tag-draft';
    if (s === '待复核') return 'tag-pending';
    if (s === '已归档') return 'tag-archived';
    return '';
  }
  roleBadgeClass(r: string) { return ''; }
  roleName(r: string) {
    return r === 'customer_service' ? '客服专员' : r === 'dispatcher' ? '调度主管' : '运营经理';
  }

  getVal(o: any, k: string) {
    const v = o[k];
    if (v === undefined || v === null || v === '') return '—';
    return v;
  }
  isDiff(k: string, a: ShippingOrder, b: ShippingOrder | null) {
    if (!b) return false;
    const av = String((a as any)[k] || '');
    const bv = String((b as any)[k] || '');
    return av !== bv;
  }

  getDiff(a: ShippingOrder, b: ShippingOrder): string[] {
    const keys = ['customerName', 'customerContact', 'customerPhone', 'goodsName', 'goodsWeight',
                  'shipFrom', 'shipTo', 'freightFee', 'paymentMethod'];
    const labels: any = { customerName:'客户名称', customerContact:'联系人', customerPhone:'电话',
      goodsName:'货物', goodsWeight:'重量', shipFrom:'发货地', shipTo:'收货地', freightFee:'运费', paymentMethod:'结算' };
    const res: string[] = [];
    for (const k of keys) {
      if (String((a as any)[k] || '') !== String((b as any)[k] || '')) {
        res.push(labels[k]);
      }
    }
    return res;
  }

  loadSupplement(s: ShippingOrder) {
    this.viewingSupplement = s;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  formatFieldChanges(s: string) {
    try {
      const obj = JSON.parse(s);
      return JSON.stringify(obj, null, 2);
    } catch {
      return s;
    }
  }

  openEditDelegate() {
    this.delegateForm = {
      orderDate: this.order.orderDate, customerName: this.order.customerName,
      customerContact: this.order.customerContact, customerPhone: this.order.customerPhone,
      goodsName: this.order.goodsName, goodsWeight: this.order.goodsWeight,
      goodsVolume: this.order.goodsVolume, goodsQuantity: this.order.goodsQuantity,
      shipFrom: this.order.shipFrom, shipTo: this.order.shipTo,
      planShipDate: this.order.planShipDate, planArriveDate: this.order.planArriveDate,
      freightFee: this.order.freightFee, paymentMethod: this.order.paymentMethod,
      delegateRemark: this.order.delegateRemark,
    };
    this.formErr = '';
    this.showEditDelegate = true;
  }
  saveDelegate() {
    if (!this.delegateForm.customerName || !this.delegateForm.goodsName || !this.delegateForm.shipFrom || !this.delegateForm.shipTo) {
      this.formErr = '请填写必填项（客户/货物/地址）'; return;
    }
    this.saving = true;
    this.orderSvc.updateDelegate(this.order.id, this.delegateForm).subscribe({
      next: () => { this.saving = false; this.showEditDelegate = false; this.reload(); alert('运输委托已更新'); },
      error: (e) => { this.saving = false; this.formErr = e.error?.error || '保存失败'; }
    });
  }

  openEditDispatch() {
    this.dispatchForm = {
      vehiclePlate: this.order.vehiclePlate, driverName: this.order.driverName,
      driverPhone: this.order.driverPhone, vehicleType: this.order.vehicleType,
      loadWeight: this.order.loadWeight, dispatchDate: this.order.dispatchDate,
      dispatchRemark: this.order.dispatchRemark, actualShipDate: this.order.actualShipDate,
    };
    this.formErr = '';
    this.showEditDispatch = true;
  }
  saveDispatch() {
    this.saving = true;
    this.orderSvc.updateDispatch(this.order.id, this.dispatchForm).subscribe({
      next: () => { this.saving = false; this.showEditDispatch = false; this.reload(); alert('车辆调度已更新'); },
      error: (e) => { this.saving = false; this.formErr = e.error?.error || '保存失败'; }
    });
  }

  openEditReceipt() {
    this.receiptForm = {
      actualArriveDate: this.order.actualArriveDate, signDate: this.order.signDate,
      signPerson: this.order.signPerson, signPhone: this.order.signPhone,
      signStatus: this.order.signStatus, signRemark: this.order.signRemark,
      receiptNo: this.order.receiptNo, receiptStatus: this.order.receiptStatus,
    };
    this.formErr = '';
    this.showEditReceipt = true;
  }
  saveReceipt() {
    this.saving = true;
    this.orderSvc.updateReceipt(this.order.id, this.receiptForm).subscribe({
      next: () => { this.saving = false; this.showEditReceipt = false; this.reload(); alert('签收回单已更新'); },
      error: (e) => { this.saving = false; this.formErr = e.error?.error || '保存失败'; }
    });
  }

  openSupplement() {
    this.supplementForm = {
      orderDate: this.order.orderDate, customerName: this.order.customerName,
      customerContact: this.order.customerContact, customerPhone: this.order.customerPhone,
      goodsName: this.order.goodsName, goodsWeight: this.order.goodsWeight,
      goodsVolume: this.order.goodsVolume, goodsQuantity: this.order.goodsQuantity,
      shipFrom: this.order.shipFrom, shipTo: this.order.shipTo,
      planShipDate: this.order.planShipDate, planArriveDate: this.order.planArriveDate,
      freightFee: this.order.freightFee, paymentMethod: this.order.paymentMethod,
      delegateRemark: this.order.delegateRemark, remark: '',
    } as any;
    this.formErr = '';
    this.showSupplementModal = true;
  }
  saveSupplement() {
    if (!this.supplementForm.remark) { this.formErr = '请填写补录说明'; return; }
    this.saving = true;
    this.orderSvc.addSupplement(this.order.id, this.supplementForm).subscribe({
      next: () => { this.saving = false; this.showSupplementModal = false; this.reload(); alert('补录记录已创建'); },
      error: (e) => { this.saving = false; this.formErr = e.error?.error || '保存失败'; }
    });
  }

  changeStatus(action: string, name: string) {
    if (!confirm(`确定对运输订单 ${this.order.orderNo} 执行「${name}」？`)) return;
    const remark = prompt('请输入审计备注（可选）：') || '';
    this.orderSvc.changeStatus(this.order.id, { action, auditRemark: remark }).subscribe({
      next: () => { this.reload(); },
      error: (e) => alert(e.error?.error || '操作失败')
    });
  }
}
