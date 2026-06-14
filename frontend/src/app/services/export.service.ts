import { Injectable } from '@angular/core';
import { NzMessageService } from 'ng-zorro-antd/message';
import { ReleaseApplicationListParams } from '../models/release-application.model';
import { AuthService } from './auth.service';
import { environment } from '../../environments/environment';

function extractErrorMessage(e: any): string {
  return e?.response?.data?.message || e?.message || '操作失败';
}

@Injectable({ providedIn: 'root' })
export class ExportService {
  private baseUrl = '/api/export/release-applications';

  constructor(
    private message: NzMessageService,
    private authService: AuthService
  ) {}

  private handleError(e: any): never {
    if (e?.response?.status === 401) {
      this.authService.logout();
    }
    const msg = extractErrorMessage(e);
    this.message.error(msg);
    throw new Error(msg);
  }

  async exportReleaseApplications(params: ReleaseApplicationListParams = {}): Promise<void> {
    try {
      const token = this.authService.getToken();
      const url = `${environment.apiUrl.replace(/\/api$/, '')}${this.baseUrl}`;

      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: token ? `Bearer ${token}` : ''
        },
        body: JSON.stringify(params)
      });

      if (!response.ok) {
        let errorMsg = '导出失败';
        try {
          const errorData = await response.json();
          errorMsg = errorData.message || errorMsg;
        } catch {}
        throw new Error(errorMsg);
      }

      const blob = await response.blob();
      const disposition = response.headers.get('Content-Disposition') || '';
      const fileNameMatch = disposition.match(/filename[^;=\n]*=((['"]).*?\2|[^;\n]*)/);
      const fileName = fileNameMatch ? fileNameMatch[1].replace(/['"]/g, '') : `发布申请导出_${Date.now()}.xlsx`;

      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(link.href);
      this.message.success('导出成功');
    } catch (e: any) {
      this.handleError(e);
    }
  }
}
