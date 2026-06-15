import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ApiService } from '../../services/api.service';
import { AuthState } from '../../services/auth.state';
import { SupplyRequest, ProcessingRecord } from '../../types';

@Component({
  selector: 'app-request-detail',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  template: `
    <ng-container *ngIf="req; else loading">
      <div class="page-head">
        <div>
          <a class="btn btn-default btn-sm" [routerLink]="['/requests']">← 返回列表</a>
          <h2 style="display:inline; margin-left: 14px;">
            {{ req.request_no }} · {{ req.title }}
          </h2>
          <span style="margin-left:12px;" [class]="'tag tag-'+statusClass(req.status)" style="margin-right:5px;">{{ req.status }}</span>
          <span *ngIf="req.urgent" class="tag tag-urgent">紧急</span>
          <span *ngIf="req.has_exception" class="tag tag-exception">⚠️ 存在异常</span>
          <span style="margin-left:6px; font-size:12px; color:#8c8c8c;">版本 v{{ req.version }}</span>
        </div>
        <div class="actions">
          <button class="btn btn-default" (click)="refresh()">🔄 刷新</button>
        </div>
      </div>

      <div *ngIf="req.has_exception" class="alert alert-danger">
        ⚠️ 异常：<b>{{ req.exception_type }}</b> — {{ req.exception_reason }}
        <div style="margin-top: 8px; display:flex; gap:8px; flex-wrap:wrap;">
          <button *ngIf="canFixMaterial" class="btn btn-warning btn-sm" (click)="openFixMaterial()">📎 补正材料</button>
          <button *ngIf="canResetDeadline && isDeadlineException" class="btn btn-default btn-sm" (click)="openResetDeadline()">📅 调整截止日</button>
          <button *ngIf="canClearException" class="btn btn-success btn-sm" (click)="doClearException()">✅ 确认清异常</button>
          <button *ngIf="canReview && req.status==='待审核'" class="btn btn-primary btn-sm" (click)="scrollToReview()">→ 去审核</button>
          <button *ngIf="canDeduct && req.status==='审核通过'" class="btn btn-success btn-sm" (click)="scrollToDeduct()">→ 去扣减</button>
        </div>
      </div>
      <div *ngIf="req.is_overdue && !req.has_exception" class="alert alert-warning">
        ⏰ 节点超时：截止日期 {{ req.deadline }} 已过期，请尽快处理
        <span style="margin-left:10px;">
          <button *ngIf="canResetDeadline" class="btn btn-default btn-sm" (click)="openResetDeadline()">调整截止日</button>
        </span>
      </div>

      <!-- 三个业务模块并列 -->
      <div style="display:grid; grid-template-columns: repeat(auto-fit, minmax(340px, 1fr)); gap: 16px;">
        <!-- 模块 1: 办公用品 -->
        <div class="card">
          <h2>🪑 办公用品</h2>
          <table class="mini-table" style="width:100%;">
            <thead><tr><th>用品名</th><th>分类</th><th>规格</th><th>数量</th><th>单价</th><th>小计</th></tr></thead>
            <tbody>
              <tr *ngFor="let it of req.items">
                <td>{{ it.supply_name }}</td>
                <td style="font-size:12px; color:#8c8c8c;">{{ it.category }}</td>
                <td style="font-size:12px; color:#8c8c8c;">{{ getSpec(it.supply_id) }}</td>
                <td>{{ it.quantity }} {{ getUnit(it.supply_id) }}</td>
                <td>¥ {{ it.unit_price.toFixed(2) }}</td>
                <td><b>¥ {{ it.subtotal.toFixed(2) }}</b></td>
              </tr>
            </tbody>
            <tfoot>
              <tr><th colspan="5" style="text-align:right;">合计</th><th style="color:#1677ff;">¥ {{ req.total_amount.toFixed(2) }}</th></tr>
            </tfoot>
          </table>

          <div class="section-title">申领材料（附件）
            <button *ngIf="canFixMaterial" class="btn btn-sm btn-default" style="float:right;" (click)="openFixMaterial()">+ 补正材料</button>
          </div>
          <div *ngIf="!req.attachments?.length" style="color:#8c8c8c; font-size:13px;">（无附件 - 材料缺失会被拦截）</div>
          <div *ngFor="let a of req.attachments" style="padding:5px 0; font-size:13px;">
            📎 <b>{{ a.file_name }}</b>
            <span style="color:#8c8c8c;"> · {{ a.evidence_type }}</span>
            <span style="color:#bfbfbf; font-size:11px; margin-left:6px;">{{ a.uploaded_at }}</span>
          </div>

          <div class="section-title">申领基础信息</div>
          <div class="info-grid">
            <div><span class="k">申请人：</span><span class="v">{{ req.applicant_name }}</span></div>
            <div><span class="k">部门：</span><span class="v">{{ req.department }}</span></div>
            <div><span class="k">申领日期：</span><span class="v">{{ req.apply_date }}</span></div>
            <div><span class="k">截止日期：</span><span class="v" [style.color]="req.is_overdue?'#ff4d4f':'inherit'">{{ req.deadline }} ·
              <span [class]="'tag tag-'+req.deadline_group">{{ req.deadline_group }}</span>
            </span></div>
            <div><span class="k">用途：</span><span class="v">{{ req.purpose || '—' }}</span></div>
            <div><span class="k">材料清单：</span><span class="v">{{ req.materials || '（未填）' }}</span></div>
          </div>
        </div>

        <!-- 模块 2: 申领审批 -->
        <div class="card" id="review-section">
          <h2>✅ 申领审批
            <span [class]="'tag tag-'+(req.approver_name?'approved':'pending')" style="margin-left:8px; font-weight:normal;">
              {{ req.approver_name ? '已完成' : '待处理' }}
            </span>
          </h2>
          <div class="info-grid" style="margin-bottom: 14px;">
            <div><span class="k">审批人：</span><span class="v">{{ req.approver_name || '（待行政经理）' }}</span></div>
            <div><span class="k">审批时间：</span><span class="v">{{ req.approve_time || '—' }}</span></div>
          </div>
          <div *ngIf="req.approve_remark" class="alert alert-info" style="margin-bottom:14px;">
            📝 审批意见：{{ req.approve_remark }}
          </div>

          <ng-container *ngIf="canReview">
            <div class="section-title">审批操作</div>
            <div class="form-group full">
              <label>审批说明 / 备注</label>
              <textarea rows="2" [(ngModel)]="reviewForm.remark" placeholder="通过时可选填，退回时必填"></textarea>
            </div>
            <div class="form-group full">
              <label>核验说明（如预算核对、材料核验结果）</label>
              <input type="text" [(ngModel)]="reviewForm.evidence" placeholder="如：已核对预算审批单第3条">
            </div>
            <div class="btn-group">
              <button class="btn btn-primary" (click)="doReview('approve')" [disabled]="sending">✅ 审核通过</button>
              <button class="btn btn-warning" (click)="doReview('reject')" [disabled]="sending">↩️ 退回补正（需填原因）</button>
            </div>
          </ng-container>
          <div *ngIf="!canReview && req.status==='待审核'" style="color:#8c8c8c; font-size:13px;">
            当前处理人：行政经理（{{ req.current_handler === auth.get()?.id ? '即当前用户' : req.current_handler }}）
          </div>
        </div>

        <!-- 模块 3: 库存扣减 -->
        <div class="card" id="deduct-section">
          <h2>📦 库存扣减
            <span [class]="'tag tag-'+(req.stock_operator_name?'synced':'approved')" style="margin-left:8px; font-weight:normal;">
              {{ req.stock_operator_name ? '已扣减同步' : (req.status==='审核通过'?'待扣减':'未开始') }}
            </span>
          </h2>
          <div class="info-grid" style="margin-bottom: 14px;">
            <div><span class="k">库存操作人：</span><span class="v">{{ req.stock_operator_name || '（待后勤主管）' }}</span></div>
            <div><span class="k">同步时间：</span><span class="v">{{ req.stock_sync_time || '—' }}</span></div>
          </div>
          <div class="section-title">扣减核验（逐项状态）</div>
          <table class="mini-table" style="width:100%; font-size:12px;">
            <thead><tr><th>用品</th><th>申领</th><th>库存</th><th>核验</th></tr></thead>
            <tbody>
              <tr *ngFor="let it of req.items">
                <td>{{ it.supply_name }}</td>
                <td>{{ it.quantity }}</td>
                <td>{{ getStock(it.supply_id) }} {{ getUnit(it.supply_id) }}</td>
                <td>
                  <span *ngIf="it.stock_deducted" class="tag tag-synced">✅ 已扣减</span>
                  <span *ngIf="!it.stock_deducted" [class]="'tag tag-'+(getStock(it.supply_id)>=it.quantity?'approved':'exception')">
                    {{ getStock(it.supply_id)>=it.quantity ? '可扣减' : '库存不足' }}
                  </span>
                </td>
              </tr>
            </tbody>
          </table>

          <div *ngIf="req.stock_evidence" class="alert alert-success" style="margin-top:12px;">
            📑 扣减凭证：{{ req.stock_evidence }}
          </div>

          <ng-container *ngIf="canDeduct">
            <div class="section-title">库存扣减操作</div>
            <div class="form-group full">
              <label>出库单 / 扣减凭证名称 *（缺失将被拦截）</label>
              <input type="text" [(ngModel)]="deductForm.evidence" placeholder="必填：出库单编号或附件名">
            </div>
            <div class="form-group full">
              <label>出库备注</label>
              <input type="text" [(ngModel)]="deductForm.remark" placeholder="可选">
            </div>
            <div class="btn-group">
              <button class="btn btn-success" (click)="doDeduct()" [disabled]="sending">📦 确认扣减并同步</button>
              <button *ngIf="auth.isRole(['后勤主管'])" class="btn btn-warning btn-sm" (click)="doReview('reject')" [disabled]="sending">↩️ 退回前环节</button>
            </div>
          </ng-container>
        </div>
      </div>

      <!-- 审计备注 -->
      <div class="card" style="margin-top: 16px;" id="notes-section">
        <h2>📝 审计备注 / 沟通记录（共 {{ req.notes?.length || 0 }} 条）</h2>
        <div style="display:flex; gap:10px; margin-bottom: 12px;">
          <input type="text" style="flex:1; padding:8px; border-radius:6px; border:1px solid #d9d9d9;"
            [(ngModel)]="noteInput" placeholder="在此输入备注内容，按回车或点击提交..." (keyup.enter)="addNote()">
          <button class="btn btn-primary" (click)="addNote()" [disabled]="sendingNote">提交备注</button>
        </div>
        <div *ngIf="!req.notes?.length" style="color:#8c8c8c; font-size:13px;">暂无备注</div>
        <div *ngFor="let n of req.notes" style="padding:8px 0; border-bottom:1px dashed #f0f0f0;">
          <b style="color:#1677ff;">{{ n.author_name }}</b>
          <span class="tag tag-normal" style="margin-left:6px;">{{ n.author_role }}</span>
          <span style="color:#8c8c8c; font-size:12px; margin-left:6px;">{{ n.created_at }}</span>
          <div style="margin-top:4px; font-size:13px;">{{ n.content }}</div>
        </div>
      </div>

      <!-- 处理时间线 -->
      <div class="card" style="margin-top: 16px;">
        <h2>🔄 处理记录 / 状态流转时间线</h2>
        <div class="timeline">
          <div class="timeline-item" *ngFor="let rec of req.records || []; let i=index;">
            <h4>
              <span style="font-family:monospace; color:#8c8c8c; font-size:12px; margin-right:8px;">#{{ i+1 }}</span>
              {{ rec.action }}
              <span *ngIf="rec.from_status" style="font-size:12px; font-weight:normal;">
                （{{ rec.from_status }} → <b>{{ rec.to_status }}</b>）
              </span>
              <span *ngIf="rec.exception_detected" class="tag tag-exception" style="margin-left:8px;">
                异常：{{ rec.exception_detected.split(':')[0] }}
              </span>
            </h4>
            <div class="meta">
              {{ rec.operator_name }} · <span class="tag tag-normal">{{ rec.operator_role }}</span>
              · {{ rec.created_at }}
              · 版本 v{{ rec.version_before }} → v{{ rec.version_after }}
            </div>
            <div class="body" *ngIf="rec.remark || rec.evidence_provided || rec.exception_detected">
              <div *ngIf="rec.remark">📌 {{ rec.remark }}</div>
              <div *ngIf="rec.evidence_provided">🔗 提交证据：{{ rec.evidence_provided }}</div>
              <div *ngIf="rec.exception_detected" style="color:#ff4d4f;">
                ⚠️ 异常详情：{{ rec.exception_detected }}
              </div>
            </div>
          </div>
        </div>
      </div>
    </ng-container>

    <ng-template #loading>
      <div style="padding:80px; text-align:center; color:#8c8c8c;">加载中...</div>
    </ng-template>

    <!-- 操作对话框 -->
    <div *ngIf="showModal" class="modal-bg" (click)="showModal=false">
      <div class="modal" style="max-width: 560px;" (click)="$event.stopPropagation()">
        <div class="modal-head">
          <h3>{{ modalTitle }}</h3>
          <button class="btn btn-default btn-sm" (click)="showModal=false">✕</button>
        </div>
        <div class="modal-body">
          <div *ngIf="showModal==='fixMaterial'">
            <p style="font-size:13px; color:#595959; margin-bottom:12px;">补充申领材料：可更新材料清单和添加附件，补正后异常可被清除。</p>
            <div class="form-group full">
              <label>材料清单（文字描述）</label>
              <textarea rows="2" [(ngModel)]="materialForm.materials" placeholder="如：预算审批单.pdf,需求汇总表.xlsx"></textarea>
            </div>
            <div class="form-group full">
              <label>新增附件（文件名，用英文逗号分隔）</label>
              <input type="text" [(ngModel)]="materialForm.attachmentNames" placeholder="如：附件1.pdf,附件2.xlsx">
            </div>
            <div class="form-group full">
              <label>补正说明 *</label>
              <textarea rows="2" [(ngModel)]="materialForm.remark" placeholder="请描述补正情况（必填）"></textarea>
            </div>
          </div>

          <div *ngIf="showModal==='resetDeadline'">
            <div class="form-group full">
              <label>新截止日期 *</label>
              <input type="date" [(ngModel)]="deadlineForm.deadline">
            </div>
            <div class="form-group full">
              <label>调整原因 *</label>
              <input type="text" [(ngModel)]="deadlineForm.remark" placeholder="如：展会延期，申领单同步延期">
            </div>
          </div>
        </div>
        <div class="modal-foot">
          <button class="btn btn-default" (click)="showModal=false">取消</button>
          <button class="btn btn-primary" (click)="doModalAction()" [disabled]="modalLoading">
            {{ modalLoading ? '处理中...' : '确认提交' }}
          </button>
        </div>
      </div>
    </div>
  `,
  styles: [`
    .mini-table { border-collapse: collapse; font-size: 13px; }
    .mini-table th, .mini-table td { padding: 7px 8px; border-bottom: 1px solid #f0f0f0; }
    .mini-table th { background: #fafafa; color: #595959; font-weight: 500; text-align: left; }
  `]
})
export class RequestDetailComponent implements OnInit {
  id = '';
  req: SupplyRequest | null = null;
  sending = false;
  sendingNote = false;
  noteInput = '';
  allSupplies: any[] = [];

  reviewForm = { remark: '', evidence: '' };
  deductForm = { evidence: '', remark: '' };
  materialForm = { materials: '', attachmentNames: '', remark: '' };
  deadlineForm = { deadline: '', remark: '' };

  showModal: false | 'fixMaterial' | 'resetDeadline' = false;
  modalTitle = '';
  modalLoading = false;

  constructor(
    private api: ApiService, public auth: AuthState,
    private route: ActivatedRoute, private router: Router
  ) {}

  ngOnInit() {
    this.id = this.route.snapshot.params['id'];
    this.loadSupplies();
    this.refresh();
  }

  loadSupplies() {
    this.api.listSupplies().subscribe((res: any) => {
      if (res.success) this.allSupplies = res.data;
    });
  }

  getSpec(sid: string) { return this.allSupplies.find(x => x.id === sid)?.spec || ''; }
  getUnit(sid: string) { return this.allSupplies.find(x => x.id === sid)?.unit || '个'; }
  getStock(sid: string) {
    const s = this.allSupplies.find(x => x.id === sid);
    return s ? s.stock : 0;
  }

  statusClass(s: string) { return s === '待审核' ? 'pending' : s === '审核通过' ? 'approved' : 'synced'; }

  get canReview() {
    return this.auth.isRole(['行政经理'])
      && this.req?.status === '待审核'
      && (!this.req?.current_handler || this.req.current_handler === this.auth.getUserId());
  }

  get canDeduct() {
    return this.auth.isRole(['后勤主管'])
      && this.req?.status === '审核通过'
      && (!this.req?.current_handler || this.req.current_handler === this.auth.getUserId());
  }

  get canFixMaterial() {
    return this.auth.isRole(['行政专员', '申请人', '行政经理']);
  }

  get canResetDeadline() {
    return this.auth.isRole(['行政经理']);
  }

  get canClearException() {
    if (!this.req?.has_exception) return false;
    const ex = this.req.exception_type || '';
    if (ex === 'MATERIAL_MISSING') {
      return this.canFixMaterial && (!!this.req.materials || (this.req.attachments && this.req.attachments.length > 0));
    }
    if (ex === 'APPROVE_TIMEOUT' || ex === 'DEADLINE_EXCEEDED') {
      return this.canResetDeadline && !this.req.is_overdue;
    }
    return this.auth.isRole(['行政经理', '后勤主管']);
  }

  get isDeadlineException() {
    const ex = this.req?.exception_type || '';
    return ex === 'APPROVE_TIMEOUT' || ex === 'DEADLINE_EXCEEDED';
  }

  refresh() {
    this.api.getRequest(this.id).subscribe((res: any) => {
      if (res.success) this.req = res.data;
      else if (res.message.includes('不存在')) {
        alert('申领单不存在'); this.router.navigate(['/requests']);
      }
    });
  }

  scrollToReview() {
    document.getElementById('review-section')?.scrollIntoView({ behavior: 'smooth' });
  }
  scrollToDeduct() {
    document.getElementById('deduct-section')?.scrollIntoView({ behavior: 'smooth' });
  }

  doReview(action: string) {
    if (!this.req) return;
    if (action === 'reject' && !this.reviewForm.remark) { alert('退回必须填写原因'); return; }
    this.sending = true;
    const payload = {
      action,
      remark: this.reviewForm.remark,
      evidence: this.reviewForm.evidence,
      version: this.req.version
    };
    this.api.reviewRequest(this.req.id, payload).subscribe({
      next: (res: any) => {
        this.sending = false;
        if (res.success) {
          this.reviewForm = { remark: '', evidence: '' };
          alert('✅ 操作成功：' + res.message);
          this.refresh();
        } else {
          let msg = res.message;
          if (res.exception?.reason) msg += '\n\n原因：' + res.exception.reason;
          alert('❌ 操作失败：' + msg + (res.type ? `\n(${res.type})` : ''));
          this.refresh();
        }
      },
      error: () => { this.sending = false; alert('网络错误'); }
    });
  }

  doDeduct() {
    if (!this.req) return;
    if (!this.deductForm.evidence) { alert('请填写出库单/扣减凭证（缺失将被拦截）'); return; }
    this.sending = true;
    this.api.deductStock(this.req.id, { ...this.deductForm, version: this.req.version }).subscribe({
      next: (res: any) => {
        this.sending = false;
        if (res.success) {
          this.deductForm = { evidence: '', remark: '' };
          alert('✅ 库存扣减完成：' + res.message);
          this.loadSupplies();
          this.refresh();
        } else {
          let msg = res.message;
          if (res.exception?.reason) msg += '\n\n原因：' + res.exception.reason;
          alert('❌ 操作失败：' + msg);
          this.refresh();
        }
      },
      error: () => { this.sending = false; alert('网络错误'); }
    });
  }

  openFixMaterial() {
    this.materialForm = { materials: this.req?.materials || '', attachmentNames: '', remark: '' };
    this.modalTitle = '📎 补正材料';
    this.showModal = 'fixMaterial';
  }

  openResetDeadline() {
    this.deadlineForm = { deadline: this.req?.deadline || '', remark: '' };
    this.modalTitle = '📅 调整截止日期';
    this.showModal = 'resetDeadline';
  }

  doModalAction() {
    if (this.showModal === 'fixMaterial') {
      if (!this.materialForm.remark) { alert('请填写补正说明'); return; }
      const attachments = this.materialForm.attachmentNames
        .split(/[,，]/).map((s: string) => s.trim()).filter(Boolean)
        .map((name: string) => ({ file_name: name, file_type: name.split('.').pop() || 'file', file_size: 0 }));
      this.modalLoading = true;
      this.api.fixMaterial(this.id, {
        materials: this.materialForm.materials,
        attachments,
        remark: this.materialForm.remark,
        version: this.req?.version
      }).subscribe({
        next: (res: any) => {
          this.modalLoading = false;
          if (res.success) {
            this.showModal = false;
            this.req = res.data;
            alert('✅ 材料补正成功');
          } else {
            alert('❌ ' + res.message);
          }
        },
        error: () => { this.modalLoading = false; alert('网络错误'); }
      });
    } else if (this.showModal === 'resetDeadline') {
      if (!this.deadlineForm.deadline || !this.deadlineForm.remark) {
        alert('请填写新截止日期和调整原因'); return;
      }
      this.modalLoading = true;
      this.api.resetDeadline(this.id, {
        deadline: this.deadlineForm.deadline,
        remark: this.deadlineForm.remark,
        version: this.req?.version
      }).subscribe({
        next: (res: any) => {
          this.modalLoading = false;
          if (res.success) {
            this.showModal = false;
            this.req = res.data;
            alert('✅ ' + res.message);
          } else {
            alert('❌ ' + res.message);
          }
        },
        error: () => { this.modalLoading = false; alert('网络错误'); }
      });
    }
  }

  doClearException() {
    if (!confirm('确认清除该异常？清除后可继续办理流程。')) return;
    this.api.clearException(this.id, { version: this.req?.version }).subscribe({
      next: (res: any) => {
        if (res.success) {
          this.req = res.data;
          alert('✅ 异常已清除，可继续办理');
        } else {
          let msg = res.message;
          if (res.exception?.reason) msg += '\n\n原因：' + res.exception.reason;
          alert('❌ ' + msg);
        }
      },
      error: () => alert('网络错误')
    });
  }

  addNote() {
    if (!this.noteInput.trim() || !this.req) return;
    this.sendingNote = true;
    this.api.addNote(this.id, { content: this.noteInput }).subscribe({
      next: (res: any) => {
        this.sendingNote = false;
        if (res.success) {
          this.noteInput = '';
          this.refresh();
        } else {
          alert('❌ ' + res.message);
        }
      },
      error: () => { this.sendingNote = false; alert('网络错误'); }
    });
  }
}
