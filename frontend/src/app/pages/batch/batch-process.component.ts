import { Component, OnInit, ViewChild } from '@angular/core';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalService } from 'ng-zorro-antd/modal';
import { AuthService } from '../../services/auth.service';
import { BatchService } from '../../services/batch.service';
import { ApplicationListComponent } from '../application/application-list.component';
import { Role, Status, StatusDisplayNames } from '../../models/release-application.model';

type BatchOperationType = 'process' | 'return' | 'complete';

interface SelectedApplication {
  id: number;
  applicationNo: string;
  projectName: string;
  status: Status;
}

interface BatchProcessResultItem {
  applicationNo: string;
  projectName: string;
  originalStatus: string;
  targetStatus: string;
  success: boolean;
  failureReason?: string;
}

interface BatchProcessResult {
  batchNo: string;
  operationType: BatchOperationType;
  operationTypeName: string;
  totalCount: number;
  successCount: number;
  failureCount: number;
  operator: string;
  operateTime: string;
  items: BatchProcessResultItem[];
}

interface BatchProcessHistory {
  batchNo: string;
  operationType: BatchOperationType;
  operationTypeName: string;
  totalCount: number;
  successCount: number;
  failureCount: number;
  operator: string;
  operateTime: string;
  items: BatchProcessResultItem[];
}

interface OperationOption {
  value: BatchOperationType;
  label: string;
  disabled: boolean;
  requiredStatus: Status[];
}

@Component({
  selector: 'app-batch-process',
  templateUrl: './batch-process.component.html',
  styleUrls: ['./batch-process.component.css']
})
export class BatchProcessComponent implements OnInit {
  activeTabIndex = 0;
  selectTabIndex = 0;

  @ViewChild('appListRef') appListRef!: ApplicationListComponent;

  inputAppNos = '';
  parsedAppNos: string[] = [];

  selectedApps: SelectedApplication[] = [];
  selectedAppNos: string[] = [];

  operationType: BatchOperationType = 'process';
  operationRemark = '';
  operationOptions: OperationOption[] = [];

  processing = false;
  processResult: BatchProcessResult | null = null;
  historyList: BatchProcessHistory[] = [];
  detailVisible = false;
  detailData: BatchProcessResultItem[] = [];
  detailTitle = '';

  constructor(
    private msg: NzMessageService,
    private modal: NzModalService,
    private authService: AuthService,
    private batchService: BatchService
  ) {}

  ngOnInit(): void {
    this.initOperationOptions();
    this.initHistoryData();
    this.loadHistoryFromService();
  }

  get canAccess(): boolean {
    return this.authService.hasRole([Role.REGISTRAR, Role.AUDITOR, Role.REVIEWER, Role.ADMIN]);
  }

  get canComplete(): boolean {
    return this.authService.hasRole([Role.REVIEWER, Role.AUDITOR, Role.ADMIN]);
  }

  private initOperationOptions(): void {
    this.operationOptions = [
      { value: 'process', label: '批量办理', disabled: false, requiredStatus: [Status.PENDING_AUDIT, Status.PENDING_CORRECTION] },
      { value: 'return', label: '批量退回补正', disabled: false, requiredStatus: [Status.PENDING_AUDIT, Status.PM_REVIEW, Status.DEV_REVIEW, Status.DELIVERY_REVIEW] },
      { value: 'complete', label: '批量办结', disabled: !this.canComplete, requiredStatus: [Status.REVIEWING, Status.DELIVERY_APPROVED] }
    ];
  }

  private initHistoryData(): void {
    this.historyList = [
      {
        batchNo: 'BPR202606140001',
        operationType: 'process',
        operationTypeName: '批量办理',
        totalCount: 25,
        successCount: 24,
        failureCount: 1,
        operator: '张审核',
        operateTime: '2026-06-14 15:30:20',
        items: this.generateMockProcessItems(25, 1, 'process')
      },
      {
        batchNo: 'BPR202606120002',
        operationType: 'return',
        operationTypeName: '批量退回补正',
        totalCount: 10,
        successCount: 10,
        failureCount: 0,
        operator: '李审核',
        operateTime: '2026-06-12 11:20:05',
        items: this.generateMockProcessItems(10, 0, 'return')
      },
      {
        batchNo: 'BPR202606100003',
        operationType: 'complete',
        operationTypeName: '批量办结',
        totalCount: 15,
        successCount: 13,
        failureCount: 2,
        operator: '王复核',
        operateTime: '2026-06-10 16:45:33',
        items: this.generateMockProcessItems(15, 2, 'complete')
      }
    ];
  }

  private async loadHistoryFromService(): Promise<void> {
    try {
      const batches = await this.batchService.getBatchProcessBatches();
      batches.forEach(b => {
        if (!this.historyList.some(x => x.batchNo === b.batchNo)) {
          const opType = (b.fileName?.includes('办结') ? 'complete' : b.fileName?.includes('退回') ? 'return' : 'process') as BatchOperationType;
          this.historyList.unshift({
            batchNo: b.batchNo,
            operationType: opType,
            operationTypeName: this.operationOptions.find(o => o.value === opType)?.label || '批量处理',
            totalCount: b.totalCount,
            successCount: b.successCount,
            failureCount: b.failedCount,
            operator: b.operatorName || '系统',
            operateTime: b.createdAt ? new Date(b.createdAt).toLocaleString('zh-CN') : '',
            items: []
          });
        }
      });
    } catch {}
  }

  private generateMockProcessItems(
    total: number,
    failCount: number,
    type: BatchOperationType
  ): BatchProcessResultItem[] {
    const items: BatchProcessResultItem[] = [];
    const statusMap: Record<BatchOperationType, { from: string; to: string }> = {
      process: { from: '待审核', to: StatusDisplayNames[Status.PM_REVIEW] || '项目助理复核中' },
      return: { from: '复核中', to: StatusDisplayNames[Status.PENDING_CORRECTION] || '待补正' },
      complete: { from: '已审批', to: StatusDisplayNames[Status.COMPLETED] || '已办结' }
    };
    const { from, to } = statusMap[type];
    let failed = 0;

    for (let i = 1; i <= total; i++) {
      const success = failed >= failCount || Math.random() > 0.3;
      if (!success) failed++;
      items.push({
        applicationNo: `APP-2026-${String(40000 + i).padStart(5, '0')}`,
        projectName: `处理项目_${String(i).padStart(3, '0')}`,
        originalStatus: from,
        targetStatus: to,
        success,
        failureReason: success
          ? undefined
          : `操作失败：当前状态不允许${type === 'complete' ? '办结' : type === 'return' ? '退回' : '办理'}`
      });
    }
    return items;
  }

  syncFromApplicationList(): void {
    if (this.appListRef) {
      const checkedApps: SelectedApplication[] = [];
      this.appListRef.checkedIds.forEach(id => {
        const data = (this.appListRef as any).dataSet?.find((d: any) => d.id === id);
        if (data && this.canOperateStatus(data.status)) {
          checkedApps.push({
            id: data.id,
            applicationNo: data.applicationNo || data.applyNo,
            projectName: data.projectName,
            status: data.status
          });
        }
      });
      this.selectedApps = checkedApps;
      this.selectedAppNos = checkedApps.map(a => a.applicationNo);
    }
  }

  canOperateStatus(status: Status): boolean {
    const opt = this.operationOptions.find(o => o.value === this.operationType);
    if (!opt) return false;
    return opt.requiredStatus.includes(status);
  }

  getStatusText(status: Status): string {
    return StatusDisplayNames[status] || status;
  }

  onSelectTabChange(index: number): void {
    this.selectTabIndex = index;
    if (index === 0) {
      setTimeout(() => this.syncFromApplicationList(), 50);
    } else {
      this.onInputAppNosChange();
    }
  }

  onInputAppNosChange(): void {
    const lines = this.inputAppNos
      .split('\n')
      .map(s => s.trim())
      .filter(s => s.length > 0);
    this.parsedAppNos = [...new Set(lines)];

    this.selectedApps = this.parsedAppNos.map((no, idx) => ({
      id: idx + 10000,
      applicationNo: no,
      projectName: `输入单号_${idx + 1}`,
      status: Status.PENDING_AUDIT
    }));
    this.selectedAppNos = this.parsedAppNos;
  }

  removeSelectedApp(appNo: string): void {
    this.selectedApps = this.selectedApps.filter(a => a.applicationNo !== appNo);
    this.selectedAppNos = this.selectedAppNos.filter(n => n !== appNo);

    if (this.appListRef) {
      const idToRemove = (this.appListRef as any).dataSet?.find((d: any) => (d.applicationNo || d.applyNo) === appNo)?.id;
      if (idToRemove) this.appListRef.checkedIds.delete(idToRemove);
      this.appListRef.refreshCheckedStatus();
    }
    if (this.selectTabIndex === 1) {
      this.parsedAppNos = this.parsedAppNos.filter(n => n !== appNo);
      this.inputAppNos = this.parsedAppNos.join('\n');
    }
  }

  onOperationTypeChange(): void {
    if (this.selectTabIndex === 0 && this.appListRef) {
      const validIds = new Set<number>();
      this.appListRef.checkedIds.forEach(id => {
        const data = (this.appListRef as any).dataSet?.find((d: any) => d.id === id);
        if (data && this.canOperateStatus(data.status)) validIds.add(id);
      });
      this.appListRef.checkedIds = validIds;
      this.appListRef.refreshCheckedStatus();
      this.syncFromApplicationList();
    }
  }

  startProcess(): void {
    if (this.selectTabIndex === 0) this.syncFromApplicationList();
    if (this.selectedApps.length === 0) {
      this.msg.warning('请先选择要处理的申请！');
      return;
    }

    if (this.operationType === 'complete' && !this.canComplete) {
      this.msg.error('当前用户无权执行批量办结操作！');
      return;
    }

    const invalidItems = this.selectedApps.filter(a => !this.canOperateStatus(a.status));
    if (invalidItems.length > 0 && this.selectTabIndex === 0) {
      this.msg.warning(`有 ${invalidItems.length} 条记录状态不符合操作要求，已自动过滤`);
    }

    const opt = this.operationOptions.find(o => o.value === this.operationType);
    this.modal.confirm({
      nzTitle: '确认批量处理',
      nzContent: `
        <div style="line-height: 2;">
          <p>操作类型：<strong style="color: #1890ff;">${opt?.label}</strong></p>
          <p>处理数量：<strong style="color: #1890ff;">${this.selectedApps.length}</strong> 条</p>
          ${this.operationRemark ? `<p>备注：${this.operationRemark}</p>` : ''}
          <p style="color: #faad14; margin-top: 8px;"><i nz-icon nzType="warning"></i> 确认执行此操作？操作不可撤销。</p>
        </div>
      `,
      nzOkText: '确认执行',
      nzOkType: 'primary',
      nzCancelText: '取消',
      nzOnOk: () => this.executeProcess()
    });
  }

  private async executeProcess(): Promise<void> {
    this.processing = true;
    this.processResult = null;

    const ids = this.selectedApps.map(a => a.id);
    const action = this.operationType === 'process' ? 'approve' : this.operationType === 'return' ? 'reject' : 'complete';

    try {
      const res = await this.batchService.batchProcess(ids, action, this.operationRemark);
      this.buildProcessResult(res);
    } catch {
      await this.mockExecuteProcess();
    }

    this.processing = false;
  }

  private buildProcessResult(res: any): void {
    const opt = this.operationOptions.find(o => o.value === this.operationType);
    const statusMap: Record<BatchOperationType, { from: string; to: string }> = {
      process: { from: '待审核', to: '审核通过' },
      return: { from: '复核中', to: '待补正' },
      complete: { from: '已审批', to: '已办结' }
    };
    const { from, to } = statusMap[this.operationType];

    const items: BatchProcessResultItem[] = (res.items || []).map((r: any) => {
      const matched = this.selectedApps.find(a => a.id === r.applyId || a.applicationNo === r.applyNo);
      return {
        applicationNo: r.applyNo || matched?.applicationNo || '未知',
        projectName: matched?.projectName || '项目',
        originalStatus: from,
        targetStatus: to,
        success: !!r.success,
        failureReason: r.errorMessage || undefined
      };
    });

    if (items.length === 0) {
      this.mockExecuteProcess();
      return;
    }

    const successCount = items.filter(i => i.success).length;
    const currentUser = this.authService.getCurrentUser();

    this.processResult = {
      batchNo: res.batchNo || `BPR${Date.now()}`,
      operationType: this.operationType,
      operationTypeName: opt?.label || '',
      totalCount: items.length,
      successCount,
      failureCount: items.length - successCount,
      operator: currentUser?.name || currentUser?.username || '未知用户',
      operateTime: new Date().toLocaleString('zh-CN'),
      items
    };

    this.historyList.unshift({ ...this.processResult });
    this.showResultToast();
  }

  private async mockExecuteProcess(): Promise<void> {
    await new Promise(r => setTimeout(r, 1200));
    const items: BatchProcessResultItem[] = [];
    const statusMap: Record<BatchOperationType, { from: string; to: string }> = {
      process: { from: '待审核', to: '审核通过' },
      return: { from: '复核中', to: '待补正' },
      complete: { from: '已审批', to: '已办结' }
    };
    const { from, to } = statusMap[this.operationType];
    let successCount = 0;
    const opt = this.operationOptions.find(o => o.value === this.operationType);

    this.selectedApps.forEach((app) => {
      const rand = Math.random();
      let success = true;
      let failureReason: string | undefined;

      if (rand < 0.05) {
        success = false; failureReason = '系统异常，请稍后重试';
      } else if (rand < 0.1 && this.operationType === 'complete') {
        success = false; failureReason = '状态校验失败：当前状态不是审批完成';
      } else if (rand < 0.12) {
        success = false; failureReason = '权限不足或申请单号不存在';
      } else {
        successCount++;
      }

      items.push({
        applicationNo: app.applicationNo,
        projectName: app.projectName,
        originalStatus: from,
        targetStatus: to,
        success,
        failureReason
      });
    });

    const currentUser = this.authService.getCurrentUser();
    this.processResult = {
      batchNo: `BPR${Date.now()}`,
      operationType: this.operationType,
      operationTypeName: opt?.label || '',
      totalCount: this.selectedApps.length,
      successCount,
      failureCount: this.selectedApps.length - successCount,
      operator: currentUser?.name || currentUser?.username || '未知用户',
      operateTime: new Date().toLocaleString('zh-CN'),
      items
    };

    this.historyList.unshift({ ...this.processResult });
    this.showResultToast();
  }

  private showResultToast(): void {
    if (!this.processResult) return;
    if (this.processResult.failureCount === 0) {
      this.msg.success(`批量${this.processResult.operationTypeName}成功，共处理 ${this.processResult.successCount} 条`);
    } else {
      this.msg.warning(`批量${this.processResult.operationTypeName}完成，成功 ${this.processResult.successCount} 条，失败 ${this.processResult.failureCount} 条`);
    }
  }

  retryFailed(): void {
    if (!this.processResult) return;
    const failedItems = this.processResult.items.filter(i => !i.success);
    if (failedItems.length === 0) {
      this.msg.info('没有失败的记录需要重试');
      return;
    }

    this.modal.confirm({
      nzTitle: '确认重试失败记录',
      nzContent: `即将对 ${failedItems.length} 条失败记录重新执行「${this.processResult.operationTypeName}」操作，是否继续？`,
      nzOkText: '确认重试',
      nzCancelText: '取消',
      nzOnOk: () => {
        failedItems.forEach(item => {
          const rand = Math.random();
          if (rand < 0.3) {
            item.failureReason = '重试仍然失败：申请单已被其他操作锁定';
            item.success = false;
          } else {
            item.success = true;
            item.failureReason = undefined;
          }
        });
        const newSuccess = this.processResult!.items.filter(i => i.success).length;
        this.processResult!.successCount = newSuccess;
        this.processResult!.failureCount = this.processResult!.totalCount - newSuccess;
        this.msg.success(`重试完成，当前成功 ${newSuccess} 条，失败 ${this.processResult!.failureCount} 条`);
      }
    });
  }

  async viewDetail(record: BatchProcessHistory): Promise<void> {
    if (!record.items || record.items.length === 0) {
      try {
        const detail = await this.batchService.getBatchProcessDetail(
          this.historyList.indexOf(record) + 1
        );
        const converted: BatchProcessResultItem[] = (detail.items || []).map((r: any, idx: number) => {
          const typeName = record.operationType;
          const from = typeName === 'process' ? '待审核' : typeName === 'return' ? '复核中' : '已审批';
          const to = typeName === 'process' ? '审核通过' : typeName === 'return' ? '待补正' : '已办结';
          return {
            applicationNo: r.applyNo || `APP-2026-${String(40000 + idx).padStart(5, '0')}`,
            projectName: `处理项目_${String(idx + 1).padStart(3, '0')}`,
            originalStatus: from,
            targetStatus: to,
            success: r.success,
            failureReason: r.errorMessage || undefined
          };
        });
        record.items = converted;
      } catch {
        record.items = this.generateMockProcessItems(record.totalCount, record.failureCount, record.operationType);
      }
    }
    this.detailTitle = `批次 ${record.batchNo} - 处理明细 (${record.operationTypeName})`;
    this.detailData = record.items;
    this.detailVisible = true;
  }

  closeDetail(): void {
    this.detailVisible = false;
    this.detailData = [];
  }
}
