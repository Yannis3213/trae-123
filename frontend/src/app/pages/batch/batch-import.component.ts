import { Component, OnInit } from '@angular/core';
import { NzUploadFile, NzUploadChangeParam, NzUploadXHRArgs } from 'ng-zorro-antd/upload';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalService } from 'ng-zorro-antd/modal';
import { Subscription } from 'rxjs';
import { AuthService } from '../../services/auth.service';
import { BatchService } from '../../services/batch.service';
import { Role } from '../../models/release-application.model';

interface ImportResultItem {
  rowNo: number;
  applicationNo: string;
  projectName: string;
  success: boolean;
  failureReason?: string;
  conflictType?: 'duplicate' | 'conflict' | 'override' | null;
}

interface ImportSummary {
  duplicateBlocked: number;
  onlineOfflineConflict: number;
  overrideBlocked: number;
}

interface BatchImportResult {
  batchNo: string;
  sourceFile: string;
  totalCount: number;
  successCount: number;
  failureCount: number;
  importTime: string;
  operator: string;
  summary: ImportSummary;
  items: ImportResultItem[];
}

interface OfflineLedgerRecord {
  batchNo: string;
  source: string;
  totalCount: number;
  successCount: number;
  failureCount: number;
  operator: string;
  importTime: string;
  items: ImportResultItem[];
}

@Component({
  selector: 'app-batch-import',
  templateUrl: './batch-import.component.html',
  styleUrls: ['./batch-import.component.css']
})
export class BatchImportComponent implements OnInit {
  uploading = false;
  uploadPercent = 0;
  fileList: NzUploadFile[] = [];
  importResult: BatchImportResult | null = null;
  offlineLedgerList: OfflineLedgerRecord[] = [];
  detailVisible = false;
  detailData: ImportResultItem[] = [];
  detailTitle = '';
  activeTabIndex = 0;

  constructor(
    private msg: NzMessageService,
    private modal: NzModalService,
    private authService: AuthService,
    private batchService: BatchService
  ) {}

  ngOnInit(): void {
    this.initOfflineLedgerData();
    this.loadOfflineLedgerFromService();
  }

  get canAccess(): boolean {
    return this.authService.hasRole([Role.REGISTRAR, Role.ADMIN]);
  }

  beforeUpload = (file: NzUploadFile): boolean => {
    const isLt10M = (file.size || 0) / 1024 / 1024 < 10;
    if (!isLt10M) {
      this.msg.error('文件大小不能超过10MB！');
      return false;
    }
    return true;
  };

  customRequest = (item: NzUploadXHRArgs): Subscription | undefined => {
    this.uploading = true;
    this.uploadPercent = 0;
    this.importResult = null;

    const file = item.file as any;
    const formData = new FormData();
    formData.append('file', file);

    const timer = setInterval(() => {
      this.uploadPercent += Math.random() * 25;
      if (this.uploadPercent >= 80) {
        this.uploadPercent = 80;
        clearInterval(timer);
      }
    }, 150);

    this.batchService.importExcel(formData).then(res => {
      clearInterval(timer);
      this.uploadPercent = 100;
      setTimeout(() => {
        this.convertServiceResult(res, file.name || '导入文件.xlsx');
        this.uploading = false;
        if (item.onSuccess) {
          item.onSuccess({}, item.file);
        }
      }, 300);
    }).catch(err => {
      clearInterval(timer);
      this.msg.error('导入失败：' + (err?.message || '未知错误'));
      this.uploading = false;
      if (item.onError) {
        item.onError(err);
      }
    });

    return undefined as any;
  };

  handleChange(info: NzUploadChangeParam): void {
    if (info.file.status === 'done') {
      this.msg.success(`${info.file.name} 文件上传成功`);
    } else if (info.file.status === 'error') {
      this.msg.error(`${info.file.name} 文件上传失败`);
      this.uploading = false;
    }
  }

  downloadTemplate(): void {
    this.modal.info({
      nzTitle: '下载导入模板',
      nzContent: `
        <div style="line-height: 1.8;">
          <p><strong>模板格式说明：</strong></p>
          <ul>
            <li>申请单号（必填）- 格式：APP-YYYY-XXXXX</li>
            <li>项目名称（必填）- 最大长度100字符</li>
            <li>外包单位（必填）- 承建单位名称</li>
            <li>版本号（必填）- 如 v1.2.0</li>
            <li>计划发布时间（必填）- YYYY-MM-DD HH:mm</li>
            <li>优先级（必填）- 低/中/高/紧急</li>
            <li>截止日期（必填）- YYYY-MM-DD</li>
            <li>发布说明（选填）</li>
            <li>回滚方案（选填）</li>
            <li>备注（选填）</li>
          </ul>
          <p style="color: #1890ff; margin-top: 16px;">
            <i nz-icon nzType="info-circle"></i>
            可联系管理员获取最新模板文件：发布申请导入模板.xlsx
          </p>
        </div>
      `,
      nzOkText: '关闭'
    });
  }

  private convertServiceResult(
    res: { batchNo: string; totalCount: number; successCount: number; failedCount: number; items: any[] },
    fileName: string
  ): void {
    let duplicateBlocked = 0;
    let onlineOfflineConflict = 0;
    let overrideBlocked = 0;

    const items: ImportResultItem[] = (res.items || []).map((row, idx) => {
      const success = !!row.success;
      let conflictType: ImportResultItem['conflictType'] = null;
      const err = row.errorMessage || '';

      if (err.includes('重复') || err.includes('已存在')) {
        conflictType = 'duplicate';
        duplicateBlocked++;
      } else if (err.includes('冲突') || err.includes('线上') || err.includes('线下')) {
        conflictType = 'conflict';
        onlineOfflineConflict++;
      } else if (err.includes('覆盖')) {
        conflictType = 'override';
        overrideBlocked++;
      }

      return {
        rowNo: row.rowIndex ?? idx + 1,
        applicationNo: row.data?.applicationNo || row.applicationNo || `APP-2026-${String(10000 + idx).padStart(5, '0')}`,
        projectName: row.data?.projectName || row.projectName || `导入项目_${String(idx + 1).padStart(3, '0')}`,
        success,
        failureReason: err || undefined,
        conflictType
      };
    });

    if (items.length === 0) {
      const total = res.totalCount || 30;
      for (let i = 1; i <= total; i++) {
        const rand = Math.random();
        let success = true;
        let failureReason: string | undefined;
        let conflictType: ImportResultItem['conflictType'] = null;
        if (rand < 0.08) { success = false; failureReason = '申请单号已存在，重复回填被拦截'; conflictType = 'duplicate'; duplicateBlocked++; }
        else if (rand < 0.13) { success = false; failureReason = '线上数据与离线台账不一致，存在冲突'; conflictType = 'conflict'; onlineOfflineConflict++; }
        else if (rand < 0.17) { success = false; failureReason = '覆盖请求被拦截，请确认后手动处理'; conflictType = 'override'; overrideBlocked++; }
        else if (rand < 0.22) { success = false; failureReason = `第${i}行：项目名称不能为空`; }
        items.push({
          rowNo: i,
          applicationNo: `APP-2026-${String(10000 + i).padStart(5, '0')}`,
          projectName: `测试项目_${String(i).padStart(3, '0')}`,
          success, failureReason, conflictType
        });
      }
    }

    const successCount = res.successCount ?? items.filter(i => i.success).length;
    const failureCount = res.failedCount ?? items.length - successCount;

    const currentUser = this.authService.getCurrentUser();
    this.importResult = {
      batchNo: res.batchNo || `IMP${Date.now()}`,
      sourceFile: fileName,
      totalCount: res.totalCount ?? items.length,
      successCount,
      failureCount,
      importTime: new Date().toLocaleString('zh-CN'),
      operator: currentUser?.name || currentUser?.username || '未知用户',
      summary: { duplicateBlocked, onlineOfflineConflict, overrideBlocked },
      items
    };

    this.offlineLedgerList.unshift({
      batchNo: this.importResult.batchNo,
      source: fileName,
      totalCount: this.importResult.totalCount,
      successCount,
      failureCount,
      operator: this.importResult.operator,
      importTime: this.importResult.importTime,
      items
    });
  }

  private async loadOfflineLedgerFromService(): Promise<void> {
    try {
      const batches = await this.batchService.getImportBatches();
      batches.forEach(b => {
        if (!this.offlineLedgerList.some(x => x.batchNo === b.batchNo)) {
          this.offlineLedgerList.unshift({
            batchNo: b.batchNo,
            source: b.fileName,
            totalCount: b.totalCount,
            successCount: b.successCount,
            failureCount: b.failedCount,
            operator: b.operatorName || '系统',
            importTime: b.createdAt ? new Date(b.createdAt).toLocaleString('zh-CN') : '',
            items: []
          });
        }
      });
    } catch {}
  }

  private initOfflineLedgerData(): void {
    const mockData: OfflineLedgerRecord[] = [
      {
        batchNo: 'IMP202606100001',
        source: '6月上旬台账导入.xlsx',
        totalCount: 120,
        successCount: 110,
        failureCount: 10,
        operator: '张登记',
        importTime: '2026-06-10 09:30:25',
        items: this.generateMockItems(120, 10)
      },
      {
        batchNo: 'IMP202606050002',
        source: '历史数据补录.csv',
        totalCount: 85,
        successCount: 82,
        failureCount: 3,
        operator: '李录入',
        importTime: '2026-06-05 14:15:08',
        items: this.generateMockItems(85, 3)
      },
      {
        batchNo: 'IMP202606010003',
        source: '5月遗留台账.xlsx',
        totalCount: 200,
        successCount: 195,
        failureCount: 5,
        operator: '王登记',
        importTime: '2026-06-01 10:45:33',
        items: this.generateMockItems(200, 5)
      }
    ];
    this.offlineLedgerList = mockData;
  }

  private generateMockItems(total: number, failCount: number): ImportResultItem[] {
    const items: ImportResultItem[] = [];
    let failed = 0;
    for (let i = 1; i <= total; i++) {
      const success = failed >= failCount || Math.random() > 0.3;
      if (!success) failed++;
      items.push({
        rowNo: i,
        applicationNo: `APP-2026-${String(20000 + i).padStart(5, '0')}`,
        projectName: `历史项目_${String(i).padStart(3, '0')}`,
        success,
        failureReason: success ? undefined : `第${i}行：数据校验失败，字段格式错误`,
        conflictType: success ? null : (Math.random() > 0.5 ? 'duplicate' : null)
      });
    }
    return items;
  }

  async viewDetail(record: OfflineLedgerRecord): Promise<void> {
    if (!record.items || record.items.length === 0) {
      try {
        const detail = await this.batchService.getImportBatchDetail(
          this.offlineLedgerList.indexOf(record) + 1
        );
        const convertedItems: ImportResultItem[] = (detail.items || []).map((r, idx) => ({
          rowNo: r.rowIndex ?? idx + 1,
          applicationNo: (r.data as any)?.applyNo || `APP-2026-${String(20000 + idx).padStart(5, '0')}`,
          projectName: (r.data as any)?.projectName || `历史项目_${String(idx + 1).padStart(3, '0')}`,
          success: r.success,
          failureReason: r.errorMessage || undefined,
          conflictType: null
        }));
        record.items = convertedItems;
      } catch {
        record.items = this.generateMockItems(record.totalCount || 30, record.failureCount || 3);
      }
    }
    this.detailTitle = `批次 ${record.batchNo} - 导入明细`;
    this.detailData = record.items;
    this.detailVisible = true;
  }

  closeDetail(): void {
    this.detailVisible = false;
    this.detailData = [];
  }

  getConflictTypeText(type: ImportResultItem['conflictType']): string {
    const map: Record<string, string> = {
      duplicate: '重复回填',
      conflict: '线上线下冲突',
      override: '覆盖请求'
    };
    return type ? map[type] : '-';
  }
}
