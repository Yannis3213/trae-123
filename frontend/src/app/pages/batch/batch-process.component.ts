import { Component, OnInit, ViewChild } from '@angular/core';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalService } from 'ng-zorro-antd/modal';
import { AuthService } from '../../services/auth.service';
import { BatchService } from '../../services/batch.service';
import { ReleaseApplicationService } from '../../services/release-application.service';
import { ApplicationListComponent } from '../application/application-list.component';
import { Role, Status, StatusDisplayNames, ReleaseApplication } from '../../models/release-application.model';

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
  id: number;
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
    private batchService: BatchService,
    private releaseAppService: ReleaseApplicationService
  ) {}

  ngOnInit(): void {
    this.initOperationOptions();
    this.loadHistoryFromService();
  }

  get canProcess(): boolean {
    return this.authService.hasRole([Role.AUDITOR, Role.REVIEWER]);
  }

  get canReturn(): boolean {
    return this.authService.hasRole([Role.AUDITOR, Role.REVIEWER]);
  }

  get canComplete(): boolean {
    return this.authService.hasRole([Role.REVIEWER]);
  }

  private initOperationOptions(): void {
    this.operationOptions = [
      { value: 'process', label: '批量办理', disabled: !this.canProcess, requiredStatus: [Status.REVIEWING] },
      { value: 'return', label: '批量退回补正', disabled: !this.canReturn, requiredStatus: [Status.REVIEWING] },
      { value: 'complete', label: '批量办结', disabled: !this.canComplete, requiredStatus: [Status.REVIEWING] }
    ];
  }

  private async loadHistoryFromService(): Promise<void> {
    try {
      const batches = await this.batchService.getBatchProcessBatches();
      this.historyList = batches.map((b: any) => {
        const opType: BatchOperationType = b.actionType === 'reject' ? 'return' : 'complete';
        return {
          id: b.id,
          batchNo: b.batchNo,
          operationType: opType,
          operationTypeName: this.operationOptions.find(o => o.value === opType)?.label || '批量处理',
          totalCount: b.totalCount,
          successCount: b.successCount,
          failureCount: b.failCount,
          operator: b.operatorName || '系统',
          operateTime: b.operatedAt ? new Date(b.operatedAt).toLocaleString('zh-CN') : '',
          items: []
        };
      });
    } catch (e: any) {
      this.msg.error(e?.message || '加载历史记录失败');
    }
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

  async onInputAppNosChange(): Promise<void> {
    const lines = this.inputAppNos
      .split('\n')
      .map(s => s.trim())
      .filter(s => s.length > 0);
    this.parsedAppNos = [...new Set(lines)];

    if (this.parsedAppNos.length === 0) {
      this.selectedApps = [];
      this.selectedAppNos = [];
      return;
    }

    try {
      const result = await this.releaseAppService.getByApplyNos(this.parsedAppNos);
      const { items, notFoundNos } = result;

      if (notFoundNos && notFoundNos.length > 0) {
        this.msg.warning(`以下申请编号未找到：${notFoundNos.join('、')}`);
      }

      const allowedApps: SelectedApplication[] = [];
      const disallowedNos: string[] = [];

      items.forEach((app: ReleaseApplication) => {
        if (this.canOperateStatus(app.status)) {
          allowedApps.push({
            id: app.id,
            applicationNo: app.applyNo,
            projectName: app.projectName,
            status: app.status
          });
        } else {
          disallowedNos.push(app.applyNo);
        }
      });

      if (disallowedNos.length > 0) {
        this.msg.warning(`以下申请状态不是「复核中」，不允许批量操作：${disallowedNos.join('、')}`);
      }

      this.selectedApps = allowedApps;
      this.selectedAppNos = allowedApps.map(a => a.applicationNo);
    } catch (e: any) {
      this.msg.error(e?.message || '查询申请信息失败');
      this.selectedApps = [];
      this.selectedAppNos = [];
    }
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
    if (this.selectTabIndex === 1 && this.parsedAppNos.length > 0) {
      this.onInputAppNosChange();
    }
  }

  startProcess(): void {
    if (this.selectTabIndex === 0) this.syncFromApplicationList();
    if (this.selectedApps.length === 0) {
      this.msg.warning('请先选择要处理的申请！');
      return;
    }

    const opt = this.operationOptions.find(o => o.value === this.operationType);
    if (opt?.disabled) {
      this.msg.error('当前用户无权执行此操作！');
      return;
    }

    const invalidItems = this.selectedApps.filter(a => !this.canOperateStatus(a.status));
    if (invalidItems.length > 0) {
      this.msg.warning(`有 ${invalidItems.length} 条记录状态不符合操作要求，已自动过滤`);
      this.selectedApps = this.selectedApps.filter(a => this.canOperateStatus(a.status));
      this.selectedAppNos = this.selectedApps.map(a => a.applicationNo);
      if (this.selectedApps.length === 0) {
        this.msg.warning('没有符合条件的申请可处理！');
        return;
      }
    }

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
    const action = this.operationType === 'return' ? 'reject' : 'approve';

    try {
      const res = await this.batchService.batchProcess(ids, action, this.operationRemark);
      this.buildProcessResult(res);
    } catch (e: any) {
      this.msg.error(e?.message || '批量处理失败');
    }

    this.processing = false;
  }

  private buildProcessResult(res: any): void {
    const opt = this.operationOptions.find(o => o.value === this.operationType);

    const items: BatchProcessResultItem[] = (res.items || []).map((r: any) => {
      const matched = this.selectedApps.find(a => a.id === r.applicationId);
      return {
        applicationNo: matched?.applicationNo || r.applicationNo || '未知',
        projectName: matched?.projectName || '项目',
        originalStatus: r.fromStatus ? StatusDisplayNames[r.fromStatus as Status] || r.fromStatus : '',
        targetStatus: r.toStatus ? StatusDisplayNames[r.toStatus as Status] || r.toStatus : '',
        success: !!r.isSuccess,
        failureReason: r.failReason || undefined
      };
    });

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

    this.historyList.unshift({
      id: 0,
      ...this.processResult
    });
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
      nzOnOk: async () => {
        this.processing = true;
        const failedNos = failedItems.map(i => i.applicationNo);
        const failedIds = this.selectedApps
          .filter(a => failedNos.includes(a.applicationNo))
          .map(a => a.id);

        if (failedIds.length === 0) {
          this.msg.error('未找到失败记录的申请ID');
          this.processing = false;
          return;
        }

        const action = this.operationType === 'return' ? 'reject' : 'approve';

        try {
          const res = await this.batchService.batchProcess(failedIds, action, this.operationRemark);
          const retryItems: BatchProcessResultItem[] = (res.items || []).map((r: any) => {
            const matched = this.selectedApps.find(a => a.id === r.applicationId);
            return {
              applicationNo: matched?.applicationNo || r.applicationNo || '未知',
              projectName: matched?.projectName || '项目',
              originalStatus: r.fromStatus ? StatusDisplayNames[r.fromStatus as Status] || r.fromStatus : '',
              targetStatus: r.toStatus ? StatusDisplayNames[r.toStatus as Status] || r.toStatus : '',
              success: !!r.isSuccess,
              failureReason: r.failReason || undefined
            };
          });

          if (this.processResult) {
            retryItems.forEach(retryItem => {
              const idx = this.processResult!.items.findIndex(i => i.applicationNo === retryItem.applicationNo);
              if (idx >= 0) {
                this.processResult!.items[idx] = retryItem;
              }
            });
            const newSuccess = this.processResult.items.filter(i => i.success).length;
            this.processResult.successCount = newSuccess;
            this.processResult.failureCount = this.processResult.totalCount - newSuccess;
            this.msg.success(`重试完成，当前成功 ${newSuccess} 条，失败 ${this.processResult.failureCount} 条`);
          }
        } catch (e: any) {
          this.msg.error(e?.message || '重试失败');
        }

        this.processing = false;
      }
    });
  }

  async viewDetail(record: BatchProcessHistory): Promise<void> {
    if (!record.items || record.items.length === 0) {
      try {
        const detail = await this.batchService.getBatchProcessDetail(record.id);
        const converted: BatchProcessResultItem[] = (detail.items || []).map((r: any) => ({
          applicationNo: r.applicationNo || '未知',
          projectName: '项目',
          originalStatus: r.fromStatus ? StatusDisplayNames[r.fromStatus as Status] || r.fromStatus : '',
          targetStatus: r.toStatus ? StatusDisplayNames[r.toStatus as Status] || r.toStatus : '',
          success: !!r.isSuccess,
          failureReason: r.failReason || undefined
        }));
        record.items = converted;
      } catch (e: any) {
        this.msg.error(e?.message || '加载明细失败');
        return;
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
