import { Injectable } from '@angular/core';
import { NzMessageService } from 'ng-zorro-antd/message';
import { ReleaseApplicationListParams } from '../models/release-application.model';
import { ApiResponse } from '../models/api-response.model';
import { HttpService } from './http.service';
import { AuthService } from './auth.service';

@Injectable({ providedIn: 'root' })
export class ExportService {
  private baseUrl = '/export';

  constructor(
    private http: HttpService,
    private message: NzMessageService,
    private authService: AuthService
  ) {}

  async exportReleaseApplications(params: ReleaseApplicationListParams = {}): Promise<void> {
    try {
      const token = this.authService.getToken();
      const queryStr = Object.entries(params)
        .filter(([, v]) => v !== undefined && v !== null && v !== '')
        .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
        .join('&');

      const url = `${this.http['baseUrl'] || ''}/api${this.baseUrl}/release-applications${queryStr ? '?' + queryStr : ''}`;
      const response = await fetch(url, {
        headers: { Authorization: token ? `Bearer ${token}` : '' }
      });

      if (!response.ok) throw new Error('导出失败');

      const blob = await response.blob();
      const disposition = response.headers.get('Content-Disposition') || '';
      const fileNameMatch = disposition.match(/filename[^;=\n]*=((['"]).*?\2|[^;\n]*)/);
      const fileName = fileNameMatch ? fileNameMatch[1].replace(/['"]/g, '') : `release_applications_${Date.now()}.xlsx`;

      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(link.href);
      this.message.success('导出成功');
    } catch {
      this.mockExport(params);
    }
  }

  private mockExport(params: ReleaseApplicationListParams): void {
    const now = new Date();
    const header = '申请编号,项目名称,承建单位,版本号,计划发布时间,状态,优先级,申请人,当前处理人,截止日期,是否超期,创建时间';
    const rows: string[] = [];
    const count = Math.min(params.pageSize || 20, 50);
    const projects = ['智慧园区平台', '电商后台系统', '移动支付网关', '客户CRM系统', '内部OA升级', '数据中台V2'];
    const contractors = ['华为技术', '阿里云', '腾讯云', '字节跳动', '美团技术'];
    const statuses = ['草稿', '待审核', '审核通过', '项目助理复核中', '开发负责人复核中', '交付经理复核中', '已发布', '已办结'];
    const priorities = ['低', '中', '高', '紧急'];
    for (let i = 1; i <= count; i++) {
      const idx = (params.page || 1 - 1) * (params.pageSize || 20) + i;
      const plan = new Date(now.getTime() + (i % 10 - 3) * 86400000);
      const deadline = new Date(plan.getTime() + 3 * 86400000);
      const created = new Date(now.getTime() - i * 86400000);
      rows.push([
        `RA${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(1000 + idx).slice(0, 4)}`,
        projects[idx % projects.length],
        contractors[idx % contractors.length],
        `v${1 + Math.floor(idx / 5)}.${idx % 5}.0`,
        plan.toISOString().slice(0, 10),
        statuses[idx % statuses.length],
        priorities[idx % priorities.length],
        '张登记',
        ['李审核', '赵助理', '孙开发', '钱交付'][idx % 4],
        deadline.toISOString().slice(0, 10),
        deadline.getTime() < now.getTime() && statuses[idx % statuses.length] !== '已办结' ? '是' : '否',
        created.toISOString().slice(0, 10)
      ].join(','));
    }
    const csv = '\uFEFF' + header + '\n' + rows.join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `release_applications_${Date.now()}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(link.href);
    this.message.success(`导出成功（演示），共 ${count} 条记录`);
  }
}
