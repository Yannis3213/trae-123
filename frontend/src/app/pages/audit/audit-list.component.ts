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

  operatorOptions: { label: string; value: string }[] = [];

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
        this.listOfData = logs.map((l: AuditLog) => ({
          id: l.id,
          operateTime: new Date(l.operatedAt).toLocaleString('zh-CN').replace(/\//g, '-'),
          operator: l.operatorName || '未知',
          actionType: this.mapActionToType(l.action),
          applicationNo: l.applicationNo || l.applyNo || '',
          beforeStatus: l.fromStatus ? (StatusDisplayNames as any)[l.fromStatus] : undefined,
          afterStatus: l.toStatus ? (StatusDisplayNames as any)[l.toStatus] : undefined,
          failureReason: l.failReason || undefined,
          ipAddress: l.ipAddress || '',
          oldValues: (l as any).beforeData || {},
          newValues: (l as any).afterData || { remark: l.remark }
        }));

        const uniqueOperators = [...new Set(logs.map((l: AuditLog) => l.operatorName).filter(Boolean))] as string[];
        this.operatorOptions = uniqueOperators.map(op => ({ label: op, value: op }));
      } else {
        this.listOfData = [];
        this.total = 0;
        this.operatorOptions = [];
      }
    } catch {
      this.listOfData = [];
      this.total = 0;
      this.operatorOptions = [];
      this.msg.error('审计日志加载失败');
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
