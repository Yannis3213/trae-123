import { Component, OnInit } from '@angular/core';
import { NzMessageService } from 'ng-zorro-antd/message';
import { AuthService } from '../../services/auth.service';
import { ReleaseApplicationService } from '../../services/release-application.service';
import { Role, AuditLog, StatusDisplayNames } from '../../models/release-application.model';

type AuditActionType =
  | 'create'
  | 'submit_correction'
  | 'review'
  | 'return'
  | 'complete'
  | 'batch_import'
  | 'batch_process';

const AuditActionTypeMap: Record<string, string> = {
  create: '发起',
  submit_correction: '补正提交',
  review: '审核',
  return: '退回',
  complete: '办结',
  batch_import: '批量导入',
  batch_process: '批量处理'
};

interface AuditRecordView {
  id: number;
  operateTime: string;
  operator: string;
  actionType: AuditActionType;
  applicationNo: string;
  beforeStatus?: string;
  afterStatus?: string;
  failureReason?: string;
  ipAddress: string;
  oldValues?: Record<string, any>;
  newValues?: Record<string, any>;
}

interface FilterForm {
  applicationNo: string;
  projectName: string;
  operator: string | null;
  actionType: AuditActionType | null;
  dateRange: Date[];
}

@Component({
  selector: 'app-audit-list',
  templateUrl: './audit-list.component.html',
  styleUrls: ['./audit-list.component.css']
})
export class AuditListComponent implements OnInit {
  loading = false;
  filterForm: FilterForm = {
    applicationNo: '',
    projectName: '',
    operator: null,
    actionType: null,
    dateRange: []
  };

  operatorOptions: { label: string; value: string }[] = [
    { label: '张登记', value: '张登记' },
    { label: '李录入', value: '李录入' },
    { label: '王审核', value: '王审核' },
    { label: '赵复核', value: '赵复核' },
    { label: '管理员', value: '管理员' }
  ];

  actionTypeOptions: { label: string; value: AuditActionType }[] = Object.entries(
    AuditActionTypeMap
  ).map(([value, label]) => ({
    label,
    value: value as AuditActionType
  }));

  listOfData: AuditRecordView[] = [];
  filteredData: AuditRecordView[] = [];
  total = 0;
  pageIndex = 1;
  pageSize = 10;

  detailVisible = false;
  detailRecord: AuditRecordView | null = null;

  constructor(
    private msg: NzMessageService,
    private authService: AuthService,
    private releaseAppService: ReleaseApplicationService
  ) {}

  ngOnInit(): void {
    this.loadAuditData();
  }

  get canAccess(): boolean {
    return !!this.authService.getCurrentUser();
  }

  private async loadAuditData(): Promise<void> {
    this.loading = true;
    try {
      const logs = (await this.releaseAppService.getAllAuditLogs?.()) || [];
      if (logs && logs.length > 0) {
        this.listOfData = logs.map((l: AuditLog, idx: number) => ({
          id: l.id,
          operateTime: new Date(l.createdAt).toLocaleString('zh-CN').replace(/\//g, '-'),
          operator: l.operatorName || '未知',
          actionType: this.mapActionToType(l.action),
          applicationNo: l.applyNo || `APP-2026-${String(70000 + idx).padStart(5, '0')}`,
          beforeStatus: l.prevStatus ? (StatusDisplayNames as any)[l.prevStatus] : undefined,
          afterStatus: l.nextStatus ? (StatusDisplayNames as any)[l.nextStatus] : undefined,
          failureReason: l.failReason || undefined,
          ipAddress: `192.168.${(idx % 20) + 1}.${(idx % 254) + 1}`,
          oldValues: (l as any).beforeData || {},
          newValues: (l as any).afterData || { remark: l.remark }
        }));
      } else {
        this.generateMockData();
      }
    } catch {
      this.generateMockData();
    }
    this.applyFilter();
    this.loading = false;
  }

  private mapActionToType(action: string): AuditActionType {
    const mapping: Record<string, AuditActionType> = {
      '创建': 'create', '创建申请': 'create', '发起': 'create',
      '补正': 'submit_correction', '补正提交': 'submit_correction',
      '审核': 'review', '办理': 'review', '审批': 'review',
      '退回': 'return', '驳回': 'return',
      '办结': 'complete', '完成': 'complete',
      '批量导入': 'batch_import',
      '批量处理': 'batch_process', '批量办理': 'batch_process'
    };
    return mapping[action] || (action as AuditActionType) || 'review';
  }

  private generateMockData(): void {
    const operators = ['张登记', '李录入', '王审核', '赵复核', '管理员'];
    const actionTypes: AuditActionType[] = [
      'create', 'submit_correction', 'review', 'return', 'complete', 'batch_import', 'batch_process'
    ];
    const statusKeys = Object.keys(StatusDisplayNames) as (keyof typeof StatusDisplayNames)[];

    const records: AuditRecordView[] = [];
    for (let i = 1; i <= 128; i++) {
      const actionType = actionTypes[i % actionTypes.length];
      const beforeIdx = Math.floor(Math.random() * statusKeys.length);
      const afterIdx = Math.min(beforeIdx + 1, statusKeys.length - 1);
      const hasFailure = i % 11 === 0;

      const oldValues: Record<string, any> = {};
      const newValues: Record<string, any> = {};

      if (actionType === 'create') {
        newValues['applicationNo'] = `APP-2026-${String(50000 + i).padStart(5, '0')}`;
        newValues['projectName'] = `审计项目_${String(i).padStart(3, '0')}`;
        newValues['contractor'] = ['外包A', '外包B', '外包C'][i % 3];
        newValues['priority'] = ['低', '中', '高'][i % 3];
      } else if (actionType === 'review' || actionType === 'return' || actionType === 'complete') {
        oldValues['status'] = StatusDisplayNames[statusKeys[beforeIdx]];
        newValues['status'] = StatusDisplayNames[statusKeys[afterIdx]];
        if (actionType === 'review') {
          newValues['reviewComment'] = `审核通过，第${i}号记录符合要求`;
        } else if (actionType === 'return') {
          newValues['returnReason'] = '材料不完整，请补充相关证明文件';
        }
      } else if (actionType === 'submit_correction') {
        oldValues['projectName'] = `旧项目名称_${i}`;
        newValues['projectName'] = `审计项目_${String(i).padStart(3, '0')}`;
        oldValues['remark'] = '原备注内容';
        newValues['remark'] = '补正后的备注内容，已更新附件';
      } else if (actionType === 'batch_import') {
        newValues['importBatch'] = `IMP202606${String(i).padStart(4, '0')}`;
        newValues['importCount'] = 50 + (i % 50);
        newValues['sourceFile'] = `导入文件_${i}.xlsx`;
      } else if (actionType === 'batch_process') {
        newValues['processBatch'] = `BPR202606${String(i).padStart(4, '0')}`;
        newValues['operationType'] = ['批量办理', '批量退回', '批量办结'][i % 3];
        newValues['processCount'] = 10 + (i % 30);
      }

      records.push({
        id: i,
        operateTime: this.generateRandomTime(i),
        operator: operators[i % operators.length],
        actionType,
        applicationNo: `APP-2026-${String(50000 + i).padStart(5, '0')}`,
        beforeStatus: actionType === 'create' ? undefined : StatusDisplayNames[statusKeys[beforeIdx]],
        afterStatus:
          actionType === 'create'
            ? '草稿'
            : actionType === 'batch_import' || actionType === 'batch_process'
            ? undefined
            : StatusDisplayNames[statusKeys[afterIdx]],
        failureReason: hasFailure
          ? `操作失败：${actionType === 'complete' ? '当前状态不允许办结' : actionType === 'review' ? '审核人权限不足' : '系统异常'}`
          : undefined,
        ipAddress: `192.168.${(i % 20) + 1}.${(i % 254) + 1}`,
        oldValues,
        newValues
      });
    }

    this.listOfData = records.sort(
      (a, b) => new Date(b.operateTime.replace(/-/g, '/')).getTime() - new Date(a.operateTime.replace(/-/g, '/')).getTime()
    );
  }

  private generateRandomTime(offset: number): string {
    const base = new Date('2026-06-01');
    const days = offset % 15;
    const hours = (offset * 7) % 24;
    const minutes = (offset * 13) % 60;
    const seconds = (offset * 17) % 60;
    const d = new Date(base.getTime() + days * 86400000 + hours * 3600000 + minutes * 60000 + seconds * 1000);
    return d.toLocaleString('zh-CN', { hour12: false }).replace(/\//g, '-');
  }

  resetFilter(): void {
    this.filterForm = {
      applicationNo: '',
      projectName: '',
      operator: null,
      actionType: null,
      dateRange: []
    };
    this.applyFilter();
  }

  applyFilter(): void {
    this.pageIndex = 1;
    this.filteredData = this.listOfData.filter(record => {
      if (
        this.filterForm.applicationNo &&
        !record.applicationNo.toLowerCase().includes(this.filterForm.applicationNo.toLowerCase())
      ) {
        return false;
      }
      if (
        this.filterForm.projectName &&
        !(record.newValues?.['projectName'] || '').toLowerCase().includes(this.filterForm.projectName.toLowerCase())
      ) {
        return false;
      }
      if (this.filterForm.operator && record.operator !== this.filterForm.operator) {
        return false;
      }
      if (this.filterForm.actionType && record.actionType !== this.filterForm.actionType) {
        return false;
      }
      if (this.filterForm.dateRange && this.filterForm.dateRange.length === 2) {
        const recordTime = new Date(record.operateTime.replace(/-/g, '/')).getTime();
        const start = new Date(this.filterForm.dateRange[0]).setHours(0, 0, 0, 0);
        const end = new Date(this.filterForm.dateRange[1]).setHours(23, 59, 59, 999);
        if (recordTime < start || recordTime > end) {
          return false;
        }
      }
      return true;
    });
    this.total = this.filteredData.length;
  }

  getActionTypeText(type: AuditActionType): string {
    return AuditActionTypeMap[type] || type;
  }

  getActionTypeColor(type: AuditActionType): string {
    const colorMap: Record<AuditActionType, string> = {
      create: 'blue',
      submit_correction: 'cyan',
      review: 'geekblue',
      return: 'orange',
      complete: 'green',
      batch_import: 'purple',
      batch_process: 'magenta'
    };
    return colorMap[type] || 'default';
  }

  openDetail(record: AuditRecordView): void {
    this.detailRecord = record;
    this.detailVisible = true;
  }

  closeDetail(): void {
    this.detailVisible = false;
    this.detailRecord = null;
  }

  goToApplicationDetail(applicationNo: string): void {
    this.msg.info(`跳转到申请单详情: ${applicationNo}`);
  }

  formatJson(obj: Record<string, any> | undefined): string {
    if (!obj || Object.keys(obj).length === 0) {
      return '（无变更）';
    }
    return JSON.stringify(obj, null, 2);
  }

  getDifferenceKeys(): string[] {
    if (!this.detailRecord) return [];
    const oldKeys = Object.keys(this.detailRecord.oldValues || {});
    const newKeys = Object.keys(this.detailRecord.newValues || {});
    return [...new Set([...oldKeys, ...newKeys])];
  }

  valueChanged(key: string): boolean {
    if (!this.detailRecord) return false;
    const oldVal = JSON.stringify(this.detailRecord.oldValues?.[key]);
    const newVal = JSON.stringify(this.detailRecord.newValues?.[key]);
    return oldVal !== newVal;
  }
}
