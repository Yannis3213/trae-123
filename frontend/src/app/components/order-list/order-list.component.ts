import { Component, OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { OrderService } from '../../services/order.service';
import { AuthService } from '../../services/auth.service';
import { EquipmentOrder, OrderQueryParams } from '../../models';

@Component({
  selector: 'app-order-list',
  template: `
    <div class="page-container">
      <div class="page-header">
        <h2>{{ pageTitle }}</h2>
        <div class="header-actions">
          <button 
            *ngIf="isRegistrar && showCreateBtn" 
            class="btn btn-primary" 
            (click)="goToCreate()"
          >
            + 新建单据
          </button>
          <button 
            *ngIf="selectedIds.length > 0 && batchActions.length > 0" 
            class="btn btn-warning" 
            (click)="showBatchModal = true"
          >
            批量操作 ({{ selectedIds.length }})
          </button>
        </div>
      </div>

      <div class="filter-card">
        <div class="filter-row">
          <div class="filter-item">
            <label>单据编号</label>
            <input type="text" [(ngModel)]="filters.keyword" placeholder="输入编号/标题/申请人" (keyup.enter)="loadOrders()">
          </div>
          <div class="filter-item">
            <label>状态</label>
            <select [(ngModel)]="filters.status" (change)="loadOrders()">
              <option value="">全部状态</option>
              <option value="draft">草稿</option>
              <option value="pending_dispatch">待派发</option>
              <option value="processing">处理中</option>
              <option value="supplement_needed">需补正</option>
              <option value="pending_review">待复核</option>
              <option value="returned">已退回</option>
              <option value="completed">已完成</option>
              <option value="closed">已关闭</option>
            </select>
          </div>
          <div class="filter-item">
            <label>责任人</label>
            <select [(ngModel)]="filters.responsiblePerson" (change)="loadOrders()">
              <option value="">全部</option>
              <option value="张前台">张前台</option>
              <option value="李主管">李主管</option>
              <option value="王经理">王经理</option>
            </select>
          </div>
          <div class="filter-item">
            <label>优先级</label>
            <select [(ngModel)]="filters.priority" (change)="loadOrders()">
              <option value="">全部</option>
              <option value="urgent">紧急</option>
              <option value="high">高</option>
              <option value="normal">普通</option>
              <option value="low">低</option>
            </select>
          </div>
          <div class="filter-item">
            <label>截止日期起</label>
            <input type="date" [(ngModel)]="filters.deadlineFrom" (change)="loadOrders()">
          </div>
          <div class="filter-item">
            <label>截止日期止</label>
            <input type="date" [(ngModel)]="filters.deadlineTo" (change)="loadOrders()">
          </div>
          <div class="filter-item">
            <button class="btn btn-search" (click)="loadOrders()">查询</button>
            <button class="btn btn-reset" (click)="resetFilters()">重置</button>
          </div>
        </div>
      </div>

      <div class="stats-bar" *ngIf="showStats">
        <div class="stat-item">
          <span class="stat-label">总单据数</span>
          <span class="stat-value">{{ total }}</span>
        </div>
        <div class="stat-item draft">
          <span class="stat-label">草稿</span>
          <span class="stat-value">{{ statusStats?.draft?.count || 0 }}</span>
        </div>
        <div class="stat-item pending">
          <span class="stat-label">待派发</span>
          <span class="stat-value">{{ statusStats?.pending_dispatch?.count || 0 }}</span>
        </div>
        <div class="stat-item processing">
          <span class="stat-label">处理中</span>
          <span class="stat-value">{{ statusStats?.processing?.count || 0 }}</span>
        </div>
        <div class="stat-item review">
          <span class="stat-label">待复核</span>
          <span class="stat-value">{{ statusStats?.pending_review?.count || 0 }}</span>
        </div>
        <div class="stat-item completed">
          <span class="stat-label">已完成</span>
          <span class="stat-value">{{ statusStats?.completed?.count || 0 }}</span>
        </div>
        <div class="stat-item overdue">
          <span class="stat-label">已逾期</span>
          <span class="stat-value">{{ overdueCount }}</span>
        </div>
      </div>

      <div class="table-card">
        <table class="data-table">
          <thead>
            <tr>
              <th style="width: 40px;">
                <input 
                  type="checkbox" 
                  [(ngModel)]="selectAll" 
                  (change)="toggleSelectAll()"
                  *ngIf="showCheckbox"
                >
              </th>
              <th>单据编号</th>
              <th>标题</th>
              <th>申请人</th>
              <th>场馆</th>
              <th>借用日期</th>
              <th>截止时间</th>
              <th>优先级</th>
              <th>状态</th>
              <th>责任人</th>
              <th>当前处理人</th>
              <th style="width: 180px;">操作</th>
            </tr>
          </thead>
          <tbody>
            <tr *ngFor="let order of orders" [class.overdue]="isOverdue(order)">
              <td>
                <input 
                  type="checkbox" 
                  [checked]="selectedIds.includes(order.id)"
                  (change)="toggleSelect(order.id)"
                  *ngIf="showCheckbox"
                >
              </td>
              <td class="order-no">{{ order.order_no }}</td>
              <td class="title">{{ order.title }}</td>
              <td>{{ order.applicant }}</td>
              <td>{{ order.venue }}</td>
              <td>{{ order.borrow_date }}</td>
              <td [class.overdue-text]="isOverdue(order)">
                {{ order.deadline ? (order.deadline | slice:0:16) : '-' }}
              </td>
              <td>
                <span class="priority-badge" [ngClass]="'priority-' + order.priority">
                  {{ getPriorityName(order.priority) }}
                </span>
              </td>
              <td>
                <span class="status-badge" [ngClass]="'status-' + order.status">
                  {{ order.statusName }}
                </span>
              </td>
              <td>{{ order.responsible_person || '-' }}</td>
              <td>{{ order.current_handler || '-' }}</td>
              <td>
                <button class="link-btn" (click)="viewDetail(order.id)">详情</button>
                <button 
                  class="link-btn" 
                  *ngIf="canEdit(order)"
                  (click)="editOrder(order.id)"
                >编辑</button>
              </td>
            </tr>
            <tr *ngIf="orders.length === 0">
              <td colspan="12" class="empty-cell">暂无数据</td>
            </tr>
          </tbody>
        </table>

        <div class="pagination">
          <span class="total-text">共 {{ total }} 条记录</span>
          <div class="page-buttons">
            <button 
              class="page-btn" 
              [disabled]="page === 1"
              (click)="changePage(page - 1)"
            >上一页</button>
            <span class="page-info">第 {{ page }} / {{ totalPages }} 页</span>
            <button 
              class="page-btn" 
              [disabled]="page >= totalPages"
              (click)="changePage(page + 1)"
            >下一页</button>
            <select [(ngModel)]="pageSize" (change)="onPageSizeChange()">
              <option [value]="10">10条/页</option>
              <option [value]="20">20条/页</option>
              <option [value]="50">50条/页</option>
            </select>
          </div>
        </div>
      </div>

      <div class="modal-overlay" *ngIf="showBatchModal" (click)="showBatchModal = false">
        <div class="modal modal-medium" (click)="$event.stopPropagation()">
          <div class="modal-header">
            <h3>批量操作</h3>
            <button class="close-btn" (click)="showBatchModal = false">×</button>
          </div>
          <div class="modal-body">
            <p>已选择 <strong>{{ selectedIds.length }}</strong> 条单据</p>

            <div class="action-buttons" *ngIf="!selectedBatchAction">
              <button 
                *ngFor="let action of batchActions"
                class="btn"
                [ngClass]="action.type"
                (click)="selectBatchAction(action)"
              >
                {{ action.label }}
              </button>
            </div>

            <div class="batch-form" *ngIf="selectedBatchAction">
              <div class="form-section-title">
                <span class="form-section-tag" [ngClass]="selectedBatchAction.type">{{ selectedBatchAction.label }}</span>
                <button class="link-btn small" (click)="resetBatchAction()">重新选择</button>
              </div>

              <div class="batch-form-return" *ngIf="showReturnForm">
                <h4 class="form-block-title">归还验收信息</h4>
                <div class="form-row">
                  <div class="form-item">
                    <label class="required">归还状态</label>
                    <select [(ngModel)]="batchForm.return_status">
                      <option value="">请选择</option>
                      <option value="returned">全部归还</option>
                      <option value="partial_returned">部分归还</option>
                      <option value="not_returned">未归还</option>
                    </select>
                  </div>
                  <div class="form-item">
                    <label>验收结果</label>
                    <select [(ngModel)]="batchForm.acceptance_result">
                      <option value="">请选择</option>
                      <option value="accepted">验收合格</option>
                      <option value="accepted_with_loss">验收合格(有损耗)</option>
                      <option value="rejected">验收不合格</option>
                    </select>
                  </div>
                </div>
                <div class="form-tip" *ngIf="showReturnForm">
                  以上归还验收信息将统一应用到选中的所有单据。
                </div>
              </div>

              <div class="batch-form-loss" *ngIf="showLossForm">
                <h4 class="form-block-title">损耗确认信息</h4>
                <div class="form-row">
                  <div class="form-item">
                    <label>是否有损耗</label>
                    <select [(ngModel)]="batchForm.has_loss" (change)="onBatchLossChange()">
                      <option [ngValue]="0">无损耗</option>
                      <option [ngValue]="1">有损耗</option>
                    </select>
                  </div>
                  <div class="form-item" *ngIf="batchForm.has_loss === 1">
                    <label class="required">损耗确认</label>
                    <select [(ngModel)]="batchForm.loss_confirmation">
                      <option value="">请选择</option>
                      <option value="confirmed">已确认</option>
                    </select>
                  </div>
                  <div class="form-item" *ngIf="batchForm.has_loss === 1">
                    <label>损耗金额(元)</label>
                    <input type="number" [(ngModel)]="batchForm.loss_amount" placeholder="请输入损耗总金额" min="0">
                  </div>
                </div>
                <div class="form-tip" *ngIf="showLossForm">
                  如所选单据存在器材损耗，必须选择「已确认」损耗信息。
                </div>
              </div>

              <div class="batch-form-evidence" *ngIf="showEvidenceForm">
                <h4 class="form-block-title">证据材料</h4>
                <div class="form-item">
                  <label class="required" *ngIf="evidenceRequired">证据说明</label>
                  <label *ngIf="!evidenceRequired">证据说明(选填)</label>
                  <textarea 
                    [(ngModel)]="batchForm.evidence_desc" 
                    rows="2"
                    placeholder="请说明本次批量操作所附的证据材料或相关凭证...">
                  </textarea>
                </div>
              </div>

              <div class="batch-form-opinion" *ngIf="showBatchOpinion">
                <h4 class="form-block-title">处理意见</h4>
                <div class="form-item">
                  <label class="required">处理意见</label>
                  <textarea [(ngModel)]="batchOpinion" rows="3" placeholder="请输入处理意见..."></textarea>
                </div>
              </div>

              <div class="batch-form-actions">
                <button class="btn" (click)="resetBatchAction()">取消</button>
                <button class="btn" [ngClass]="selectedBatchAction.type" (click)="doSubmitBatchAction()">
                  确认执行
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div class="modal-overlay" *ngIf="showBatchResult" (click)="closeBatchResult()">
        <div class="modal modal-large" (click)="$event.stopPropagation()">
          <div class="modal-header">
            <h3>批量操作结果</h3>
            <button class="close-btn" (click)="closeBatchResult()">×</button>
          </div>
          <div class="modal-body">
            <div class="result-summary">
              <span>成功：{{ batchResult?.successCount || 0 }} 条</span>
              <span>失败：{{ batchResult?.failCount || 0 }} 条</span>
              <button 
                *ngIf="getFailedIds().length > 0"
                class="btn btn-small btn-warning"
                (click)="retryFailed()"
              >
                重试失败项 ({{ getFailedIds().length }})
              </button>
            </div>
            <div class="result-filters">
              <button 
                class="filter-btn" 
                [class.active]="resultFilter === 'all'"
                (click)="resultFilter = 'all'"
              >全部</button>
              <button 
                class="filter-btn" 
                [class.active]="resultFilter === 'success'"
                (click)="resultFilter = 'success'"
              >成功</button>
              <button 
                class="filter-btn" 
                [class.active]="resultFilter === 'fail'"
                (click)="resultFilter = 'fail'"
              >失败</button>
            </div>
            <div class="result-list">
              <div 
                *ngFor="let item of getFilteredResults()" 
                class="result-item"
                [ngClass]="item.success ? 'success' : 'fail'"
              >
                <span class="result-order">{{ item.orderNo || ('单据#' + item.id) }}</span>
                <span class="result-status">{{ item.success ? '✓ 成功' : '✗ 失败' }}</span>
                <span class="result-message">{{ item.message }}</span>
                <span *ngIf="item.errorCode" class="result-code">{{ item.errorCode }}</span>
                <button 
                  *ngIf="!item.success && item.id"
                  class="link-btn"
                  (click)="goToDetail(item.id)"
                >去处理</button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  `,
  styles: [`
    .page-container {
      display: flex;
      flex-direction: column;
      gap: 16px;
    }
    .page-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    .page-header h2 {
      font-size: 18px;
      margin: 0;
      color: #1a1a1a;
    }
    .header-actions {
      display: flex;
      gap: 12px;
    }
    .btn {
      padding: 8px 16px;
      border-radius: 4px;
      border: none;
      cursor: pointer;
      font-size: 13px;
      transition: all 0.2s;
    }
    .btn-primary {
      background: #1890ff;
      color: #fff;
    }
    .btn-primary:hover {
      background: #40a9ff;
    }
    .btn-warning {
      background: #faad14;
      color: #fff;
    }
    .btn-warning:hover {
      background: #ffc53d;
    }
    .btn-search {
      background: #1890ff;
      color: #fff;
    }
    .btn-reset {
      background: #f0f0f0;
      color: #666;
    }
    .filter-card, .table-card {
      background: #fff;
      border-radius: 8px;
      padding: 16px;
      box-shadow: 0 1px 2px rgba(0,0,0,0.06);
    }
    .filter-row {
      display: flex;
      flex-wrap: wrap;
      gap: 16px;
      align-items: flex-end;
    }
    .filter-item {
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    .filter-item label {
      font-size: 12px;
      color: #666;
    }
    .filter-item input, .filter-item select {
      padding: 8px 12px;
      border: 1px solid #d9d9d9;
      border-radius: 4px;
      font-size: 13px;
      min-width: 150px;
    }
    .filter-item input:focus, .filter-item select:focus {
      outline: none;
      border-color: #1890ff;
    }
    .stats-bar {
      display: flex;
      gap: 16px;
      background: #fff;
      border-radius: 8px;
      padding: 16px;
      box-shadow: 0 1px 2px rgba(0,0,0,0.06);
    }
    .stat-item {
      flex: 1;
      text-align: center;
      padding: 8px;
      border-right: 1px solid #f0f0f0;
    }
    .stat-item:last-child {
      border-right: none;
    }
    .stat-label {
      display: block;
      font-size: 12px;
      color: #999;
      margin-bottom: 6px;
    }
    .stat-value {
      font-size: 24px;
      font-weight: 600;
      color: #1a1a1a;
    }
    .stat-item.draft .stat-value { color: #999; }
    .stat-item.pending .stat-value { color: #faad14; }
    .stat-item.processing .stat-value { color: #1890ff; }
    .stat-item.review .stat-value { color: #722ed1; }
    .stat-item.completed .stat-value { color: #52c41a; }
    .stat-item.overdue .stat-value { color: #ff4d4f; }
    .data-table {
      width: 100%;
      border-collapse: collapse;
    }
    .data-table th {
      background: #fafafa;
      padding: 12px;
      text-align: left;
      font-size: 13px;
      color: #666;
      font-weight: 500;
      border-bottom: 1px solid #f0f0f0;
    }
    .data-table td {
      padding: 12px;
      border-bottom: 1px solid #f0f0f0;
      font-size: 13px;
      color: #333;
    }
    .data-table tr:hover {
      background: #fafafa;
    }
    .data-table tr.overdue {
      background: #fff1f0;
    }
    .order-no {
      color: #1890ff;
      font-family: monospace;
    }
    .title {
      max-width: 200px;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .overdue-text {
      color: #ff4d4f;
      font-weight: 500;
    }
    .priority-badge, .status-badge {
      display: inline-block;
      padding: 2px 8px;
      border-radius: 10px;
      font-size: 11px;
    }
    .priority-urgent { background: #fff1f0; color: #ff4d4f; }
    .priority-high { background: #fff7e6; color: #fa8c16; }
    .priority-normal { background: #e6f7ff; color: #1890ff; }
    .priority-low { background: #f6ffed; color: #52c41a; }
    .status-draft { background: #f5f5f5; color: #999; }
    .status-pending_dispatch { background: #fff7e6; color: #fa8c16; }
    .status-processing { background: #e6f7ff; color: #1890ff; }
    .status-supplement_needed { background: #fff2e8; color: #fa8c16; }
    .status-pending_review { background: #f9f0ff; color: #722ed1; }
    .status-returned { background: #fff1f0; color: #ff4d4f; }
    .status-completed { background: #f6ffed; color: #52c41a; }
    .status-closed { background: #f5f5f5; color: #666; }
    .link-btn {
      background: none;
      border: none;
      color: #1890ff;
      cursor: pointer;
      padding: 4px 8px;
      font-size: 13px;
    }
    .link-btn:hover {
      color: #40a9ff;
    }
    .empty-cell {
      text-align: center;
      color: #999;
      padding: 40px !important;
    }
    .pagination {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding-top: 16px;
      border-top: 1px solid #f0f0f0;
      margin-top: 16px;
    }
    .total-text {
      font-size: 13px;
      color: #666;
    }
    .page-buttons {
      display: flex;
      align-items: center;
      gap: 12px;
    }
    .page-btn {
      padding: 6px 12px;
      border: 1px solid #d9d9d9;
      background: #fff;
      border-radius: 4px;
      cursor: pointer;
      font-size: 12px;
    }
    .page-btn:disabled {
      opacity: 0.5;
      cursor: not-allowed;
    }
    .page-info {
      font-size: 13px;
      color: #666;
    }
    .page-buttons select {
      padding: 6px 8px;
      border: 1px solid #d9d9d9;
      border-radius: 4px;
      font-size: 12px;
    }
    .modal-overlay {
      position: fixed;
      top: 0;
      left: 0;
      right: 0;
      bottom: 0;
      background: rgba(0,0,0,0.5);
      display: flex;
      align-items: center;
      justify-content: center;
      z-index: 1000;
    }
    .modal {
      background: #fff;
      border-radius: 8px;
      width: 480px;
      max-width: 90vw;
    }
    .modal-medium {
      width: 560px;
    }
    .modal-large {
      width: 640px;
    }
    .modal-header {
      padding: 16px 20px;
      border-bottom: 1px solid #f0f0f0;
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    .modal-header h3 {
      margin: 0;
      font-size: 16px;
    }
    .close-btn {
      background: none;
      border: none;
      font-size: 24px;
      cursor: pointer;
      color: #999;
      line-height: 1;
    }
    .modal-body {
      padding: 20px;
    }
    .action-buttons {
      display: flex;
      flex-wrap: wrap;
      gap: 10px;
      margin-top: 16px;
    }
    .batch-opinion {
      margin-top: 16px;
    }
    .batch-opinion label {
      display: block;
      font-size: 13px;
      color: #666;
      margin-bottom: 6px;
    }
    .batch-opinion textarea {
      width: 100%;
      padding: 8px 12px;
      border: 1px solid #d9d9d9;
      border-radius: 4px;
      font-size: 13px;
      resize: vertical;
    }
    .result-summary {
      display: flex;
      gap: 24px;
      margin-bottom: 16px;
      font-size: 14px;
      align-items: center;
    }
    .result-summary .btn {
      margin-left: auto;
    }
    .result-filters {
      display: flex;
      gap: 8px;
      margin-bottom: 12px;
    }
    .filter-btn {
      padding: 6px 14px;
      border: 1px solid #d9d9d9;
      background: #fff;
      border-radius: 4px;
      cursor: pointer;
      font-size: 12px;
      transition: all 0.2s;
    }
    .filter-btn:hover {
      border-color: #1890ff;
      color: #1890ff;
    }
    .filter-btn.active {
      background: #1890ff;
      border-color: #1890ff;
      color: #fff;
    }
    .result-list {
      max-height: 300px;
      overflow-y: auto;
    }
    .result-item {
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 10px 12px;
      border-radius: 4px;
      margin-bottom: 6px;
    }
    .result-item.success {
      background: #f6ffed;
      border: 1px solid #b7eb8f;
    }
    .result-item.fail {
      background: #fff1f0;
      border: 1px solid #ffa39e;
    }
    .result-order {
      font-weight: 500;
      min-width: 120px;
    }
    .result-status {
      min-width: 60px;
    }
    .result-item.success .result-status { color: #52c41a; }
    .result-item.fail .result-status { color: #ff4d4f; }
    .result-message {
      flex: 1;
      font-size: 12px;
      color: #666;
    }
    .result-code {
      font-size: 11px;
      padding: 2px 6px;
      background: #f5f5f5;
      border-radius: 3px;
      color: #999;
      font-family: monospace;
    }
    .form-section-title {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 16px;
      padding-bottom: 12px;
      border-bottom: 1px solid #f0f0f0;
    }
    .form-section-tag {
      padding: 4px 12px;
      border-radius: 12px;
      font-size: 12px;
      font-weight: 500;
      color: #fff;
    }
    .form-section-tag.btn-primary { background: #1890ff; }
    .form-section-tag.btn-warning { background: #faad14; }
    .link-btn.small {
      font-size: 12px;
      padding: 2px 6px;
    }
    .form-block-title {
      font-size: 13px;
      font-weight: 500;
      color: #333;
      margin: 0 0 10px 0;
      padding-left: 8px;
      border-left: 3px solid #1890ff;
    }
    .form-row {
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
    }
    .form-item {
      flex: 1;
      min-width: 160px;
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    .form-item label {
      font-size: 12px;
      color: #666;
    }
    .form-item label.required::before {
      content: '*';
      color: #ff4d4f;
      margin-right: 4px;
    }
    .form-item input,
    .form-item select,
    .form-item textarea {
      padding: 8px 12px;
      border: 1px solid #d9d9d9;
      border-radius: 4px;
      font-size: 13px;
      width: 100%;
      box-sizing: border-box;
      font-family: inherit;
    }
    .form-item input:focus,
    .form-item select:focus,
    .form-item textarea:focus {
      outline: none;
      border-color: #1890ff;
    }
    .batch-form {
      display: flex;
      flex-direction: column;
      gap: 16px;
    }
    .batch-form-return,
    .batch-form-loss,
    .batch-form-evidence,
    .batch-form-opinion {
      padding: 12px;
      background: #fafafa;
      border-radius: 6px;
      border: 1px solid #f0f0f0;
    }
    .form-tip {
      margin-top: 10px;
      font-size: 12px;
      color: #999;
      line-height: 1.5;
    }
    .batch-form-actions {
      display: flex;
      justify-content: flex-end;
      gap: 12px;
      padding-top: 8px;
      border-top: 1px solid #f0f0f0;
    }
  `]
})
export class OrderListComponent implements OnInit {
  pageTitle = '器材借用单列表';
  orders: EquipmentOrder[] = [];
  total = 0;
  page = 1;
  pageSize = 10;
  filters: OrderQueryParams = {};
  selectedIds: number[] = [];
  selectAll = false;
  showBatchModal = false;
  showBatchResult = false;
  showBatchOpinion = false;
  selectedBatchAction: { action: string; label: string; type: string } | null = null;
  batchOpinion = '';
  batchForm: {
    return_status: string;
    acceptance_result: string;
    loss_confirmation: string;
    has_loss: number;
    loss_amount: number;
    evidence_desc: string;
  } = {
    return_status: '',
    acceptance_result: '',
    loss_confirmation: '',
    has_loss: 0,
    loss_amount: 0,
    evidence_desc: ''
  };
  evidenceRequired = false;
  batchResult: any = null;
  resultFilter: 'all' | 'success' | 'fail' = 'all';
  statusStats: any = {};
  overdueCount = 0;
  showCreateBtn = true;
  showCheckbox = true;
  showStats = true;
  moduleType: 'all' | 'registration' | 'verification' | 'review' | 'my' = 'all';

  batchActions: { action: string; label: string; type: string }[] = [];

  get showReturnForm(): boolean {
    if (!this.selectedBatchAction) return false;
    return this.selectedBatchAction.action === 'submit_review';
  }

  get showLossForm(): boolean {
    if (!this.selectedBatchAction) return false;
    return this.selectedBatchAction.action === 'approve';
  }

  get showEvidenceForm(): boolean {
    if (!this.selectedBatchAction) return false;
    return ['return_supplement', 'reject', 'reopen', 'close'].includes(this.selectedBatchAction.action);
  }

  constructor(
    private orderService: OrderService,
    private authService: AuthService,
    private router: Router,
    private route: ActivatedRoute
  ) {}

  get isRegistrar(): boolean {
    return this.authService.hasRole('registrar');
  }

  get isSupervisor(): boolean {
    return this.authService.hasRole('supervisor');
  }

  get isManager(): boolean {
    return this.authService.hasRole('manager');
  }

  get totalPages(): number {
    return Math.ceil(this.total / this.pageSize) || 1;
  }

  ngOnInit() {
    this.route.data.subscribe(data => {
      this.moduleType = data['moduleType'] || 'all';
      this.configureModule();
    });
    this.loadOrders();
    this.loadStats();
  }

  configureModule() {
    switch (this.moduleType) {
      case 'registration':
        this.pageTitle = '器材借用单登记';
        this.showCreateBtn = this.isRegistrar;
        this.filters = { status: 'draft' };
        this.batchActions = [{ action: 'submit', label: '批量提交审核', type: 'btn-primary' }];
        break;
      case 'verification':
        this.pageTitle = '过程核验';
        this.showCreateBtn = false;
        this.filters = {};
        this.batchActions = [
          { action: 'dispatch', label: '批量派发', type: 'btn-primary' },
          { action: 'submit_review', label: '批量提交复核', type: 'btn-primary' },
          { action: 'return_supplement', label: '批量退回补正', type: 'btn-warning' }
        ];
        break;
      case 'review':
        this.pageTitle = '复核归档';
        this.showCreateBtn = false;
        this.filters = { status: 'pending_review' };
        this.batchActions = [
          { action: 'approve', label: '批量复核通过', type: 'btn-primary' },
          { action: 'reject', label: '批量驳回', type: 'btn-warning' }
        ];
        break;
      case 'my':
        this.pageTitle = '我的待办';
        this.showCreateBtn = false;
        this.filters = { myTasks: true };
        this.showStats = false;
        break;
      default:
        this.pageTitle = '全部单据';
    }
  }

  loadOrders() {
    const params: OrderQueryParams = {
      ...this.filters,
      page: this.page,
      pageSize: this.pageSize
    };

    this.orderService.getOrders(params).subscribe(res => {
      if (res.code === 200) {
        this.orders = res.data.list;
        this.total = res.data.total;
        this.selectedIds = [];
        this.selectAll = false;
      }
    });
  }

  loadStats() {
    this.orderService.getStats().subscribe(res => {
      if (res.code === 200) {
        this.statusStats = res.data.statusStats;
        this.overdueCount = res.data.overdueCount;
      }
    });
  }

  resetFilters() {
    this.filters = {};
    if (this.moduleType === 'registration') {
      this.filters = { status: 'draft' };
    } else if (this.moduleType === 'review') {
      this.filters = { status: 'pending_review' };
    } else if (this.moduleType === 'my') {
      this.filters = { myTasks: true };
    }
    this.page = 1;
    this.loadOrders();
  }

  changePage(page: number) {
    if (page < 1 || page > this.totalPages) return;
    this.page = page;
    this.loadOrders();
  }

  onPageSizeChange() {
    this.page = 1;
    this.loadOrders();
  }

  toggleSelectAll() {
    if (this.selectAll) {
      this.selectedIds = this.orders.map(o => o.id);
    } else {
      this.selectedIds = [];
    }
  }

  toggleSelect(id: number) {
    const idx = this.selectedIds.indexOf(id);
    if (idx > -1) {
      this.selectedIds.splice(idx, 1);
    } else {
      this.selectedIds.push(id);
    }
    this.selectAll = this.selectedIds.length === this.orders.length && this.orders.length > 0;
  }

  selectBatchAction(action: { action: string; label: string; type: string }) {
    this.selectedBatchAction = action;
    this.evidenceRequired = action.action === 'return_supplement' || action.action === 'reject';
    this.showBatchOpinion = action.action === 'return_supplement' || action.action === 'reject' || action.action === 'return_to_draft' || action.action === 'reopen';
    this.batchForm = {
      return_status: '',
      acceptance_result: '',
      loss_confirmation: '',
      has_loss: 0,
      loss_amount: 0,
      evidence_desc: ''
    };
  }

  resetBatchAction() {
    this.selectedBatchAction = null;
    this.evidenceRequired = false;
    this.showBatchOpinion = false;
    this.batchOpinion = '';
    this.batchForm = {
      return_status: '',
      acceptance_result: '',
      loss_confirmation: '',
      has_loss: 0,
      loss_amount: 0,
      evidence_desc: ''
    };
  }

  onBatchLossChange() {
    if (this.batchForm.has_loss !== 1) {
      this.batchForm.loss_confirmation = '';
      this.batchForm.loss_amount = 0;
    }
  }

  doSubmitBatchAction() {
    const action = this.selectedBatchAction?.action;
    if (!action) return;

    if (this.showReturnForm && !this.batchForm.return_status) {
      alert('请选择归还状态');
      return;
    }

    if (this.showLossForm && this.batchForm.has_loss === 1 && this.batchForm.loss_confirmation !== 'confirmed') {
      alert('存在损耗时必须确认损耗信息');
      return;
    }

    if (this.showBatchOpinion && (!this.batchOpinion || this.batchOpinion.trim() === '')) {
      alert('请填写处理意见');
      return;
    }

    if (this.evidenceRequired && 
        (!this.batchForm.evidence_desc || this.batchForm.evidence_desc.trim() === '') &&
        (!this.batchOpinion || this.batchOpinion.trim() === '')) {
      alert('请填写证据说明或处理意见');
      return;
    }

    this.executeBatchAction(action);
  }

  doBatchAction(action: string) {
    const act = this.batchActions.find(a => a.action === action);
    if (act) {
      this.selectBatchAction(act);
    }
  }

  executeBatchAction(action: string) {
    const evidence: string[] = [];
    if (this.batchForm.evidence_desc) {
      evidence.push(this.batchForm.evidence_desc);
    }

    const extra: any = {};
    if (this.batchForm.return_status) extra.return_status = this.batchForm.return_status;
    if (this.batchForm.acceptance_result) extra.acceptance_result = this.batchForm.acceptance_result;
    if (this.batchForm.loss_confirmation) extra.loss_confirmation = this.batchForm.loss_confirmation;
    if (this.batchForm.has_loss !== undefined) extra.has_loss = this.batchForm.has_loss;
    if (this.batchForm.loss_amount !== undefined) extra.loss_amount = this.batchForm.loss_amount;
    if (evidence.length > 0) extra.evidence = evidence;

    this.orderService.batchAction(this.selectedIds, action, this.batchOpinion, extra).subscribe({
      next: (res) => {
        if (res.code === 200) {
          this.batchResult = res.data;
          this.showBatchModal = false;
          this.showBatchResult = true;
          this.resetBatchAction();
          this.loadOrders();
          this.loadStats();
        }
      },
      error: (err) => {
        alert(err.error?.message || '批量操作失败');
      }
    });
  }

  closeBatchResult() {
    this.showBatchResult = false;
    this.showBatchOpinion = false;
    this.batchOpinion = '';
    this.batchResult = null;
    this.resultFilter = 'all';
  }

  getFilteredResults(): any[] {
    if (!this.batchResult?.results) return [];
    if (this.resultFilter === 'all') return this.batchResult.results;
    return this.batchResult.results.filter((r: any) => 
      this.resultFilter === 'success' ? r.success : !r.success
    );
  }

  getFailedIds(): number[] {
    if (!this.batchResult?.results) return [];
    return this.batchResult.results
      .filter((r: any) => !r.success && r.id)
      .map((r: any) => r.id);
  }

  retryFailed() {
    const failedIds = this.getFailedIds();
    if (failedIds.length === 0) return;
    
    this.selectedIds = failedIds;
    this.showBatchResult = false;
    this.showBatchModal = true;
  }

  goToDetail(id: number) {
    this.showBatchResult = false;
    this.router.navigate(['/orders', id]);
  }

  getPriorityName(priority: string): string {
    const map: Record<string, string> = {
      urgent: '紧急',
      high: '高',
      normal: '普通',
      low: '低'
    };
    return map[priority] || priority;
  }

  isOverdue(order: EquipmentOrder): boolean {
    if (!order.deadline) return false;
    if (['completed', 'closed'].includes(order.status)) return false;
    return new Date(order.deadline) < new Date();
  }

  canEdit(order: EquipmentOrder): boolean {
    if (order.status === 'draft' && this.isRegistrar) return true;
    if (order.status === 'supplement_needed' && this.isRegistrar) return true;
    return false;
  }

  viewDetail(id: number) {
    this.router.navigate(['/orders', id]);
  }

  editOrder(id: number) {
    this.router.navigate(['/orders', id, 'edit']);
  }

  goToCreate() {
    this.router.navigate(['/orders/create']);
  }
}
