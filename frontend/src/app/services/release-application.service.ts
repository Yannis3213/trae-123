import { Injectable } from '@angular/core';
import { NzMessageService } from 'ng-zorro-antd/message';
import {
  ReleaseApplication,
  ReleaseApplicationCreate,
  ReleaseApplicationUpdate,
  ReleaseApplicationListParams,
  PaginatedResponse,
  StatusTransition,
  AuditLog,
  ProcessRecord,
  Attachment,
  StatisticsData,
  Status,
  StatusDisplayNames,
  Priority
} from '../models/release-application.model';
import { ApiResponse } from '../models/api-response.model';
import { HttpService } from './http.service';
import { AuthService } from './auth.service';

function snakeToCamel(key: string): string {
  return key.replace(/_([a-z])/g, (_, letter) => letter.toUpperCase());
}

function camelToSnake(key: string): string {
  return key.replace(/([A-Z])/g, (_, letter) => `_${letter.toLowerCase()}`);
}

function transformKeys<T = any>(obj: any, keyTransformer: (k: string) => string): T {
  if (obj === null || obj === undefined) return obj as T;
  if (Array.isArray(obj)) {
    return obj.map(item => transformKeys(item, keyTransformer)) as unknown as T;
  }
  if (typeof obj !== 'object') return obj as T;

  const result: any = {};
  for (const [key, value] of Object.entries(obj)) {
    const newKey = keyTransformer(key);
    result[newKey] = transformKeys(value, keyTransformer);
  }
  return result as T;
}

function transformApplicationFromApi(data: any): ReleaseApplication {
  if (!data) return data;
  const transformed = transformKeys<ReleaseApplication>(data, snakeToCamel);

  if (transformed.status) {
    const statusValues = Object.values(Status);
    if (!statusValues.includes(transformed.status as Status)) {
      transformed.status = Status.REVIEWING;
    }
  }
  if (transformed.priority) {
    const priorityValues = Object.values(Priority);
    if (!priorityValues.includes(transformed.priority as Priority)) {
      transformed.priority = Priority.NORMAL;
    }
  }
  return transformed;
}

function transformApplicationToApi(data: ReleaseApplicationCreate | ReleaseApplicationUpdate): any {
  if (!data) return data;
  return transformKeys(data, camelToSnake);
}

function transformAttachmentFromApi(data: any): Attachment {
  if (!data) return data;
  return transformKeys<Attachment>(data, snakeToCamel);
}

function transformProcessRecordFromApi(data: any): ProcessRecord {
  if (!data) return data;
  return transformKeys<ProcessRecord>(data, snakeToCamel);
}

function transformAuditLogFromApi(data: any): AuditLog {
  if (!data) return data;
  return transformKeys<AuditLog>(data, snakeToCamel);
}

function generateApplyNo(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const rand = String(Math.floor(Math.random() * 9000) + 1000);
  return `RA${y}${m}${d}${rand}`;
}

function extractErrorMessage(e: any): string {
  return e?.response?.data?.message || e?.message || '操作失败';
}

@Injectable({ providedIn: 'root' })
export class ReleaseApplicationService {
  private baseUrl = '/api/release-applications';

  constructor(
    private http: HttpService,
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

  async getList(params: ReleaseApplicationListParams = {}): Promise<PaginatedResponse<ReleaseApplication>> {
    try {
      const queryParams: any = {};
      if (params.keyword) queryParams.keyword = params.keyword;
      if (params.status) queryParams.status = params.status;
      if (params.project_code) queryParams.project_code = params.project_code;
      if (params.projectManager) queryParams.project_manager = params.projectManager;
      if (params.dev_lead_id !== undefined) queryParams.dev_lead_id = params.dev_lead_id;
      if (params.delivery_mgr_id !== undefined) queryParams.delivery_mgr_id = params.delivery_mgr_id;
      if (params.apply_date_from) queryParams.apply_date_from = params.apply_date_from;
      if (params.apply_date_to) queryParams.apply_date_to = params.apply_date_to;
      if (params.is_timeout !== undefined) queryParams.is_timeout = params.is_timeout;
      if (params.priority) queryParams.priority = params.priority;
      if (params.myQueue !== undefined) queryParams.my_queue = params.myQueue;

      const page = params.page || 1;
      const pageSize = params.page_size || 20;
      queryParams.page = page;
      queryParams.page_size = pageSize;

      const result = await this.http.get<ApiResponse<{ items: any[]; total: number; page: number; page_size: number }>>(
        this.baseUrl,
        { params: queryParams }
      );

      if (result.code !== 0) {
        throw new Error(result.message);
      }

      const items = (result.data.items || []).map(item => transformApplicationFromApi(item));

      return {
        items,
        list: items,
        total: result.data.total || items.length,
        page: result.data.page || page,
        pageSize: result.data.page_size || pageSize
      };
    } catch (e: any) {
      this.handleError(e);
    }
  }

  async getById(id: number): Promise<ReleaseApplication> {
    try {
      const result = await this.http.get<ApiResponse<any>>(`${this.baseUrl}/${id}`);
      if (result.code !== 0) {
        throw new Error(result.message);
      }
      return transformApplicationFromApi(result.data);
    } catch (e: any) {
      this.handleError(e);
    }
  }

  async create(data: ReleaseApplicationCreate): Promise<ReleaseApplication> {
    try {
      const payload: any = transformApplicationToApi(data);
      if (!payload.apply_no) {
        payload.apply_no = generateApplyNo();
      }
      const result = await this.http.post<ApiResponse<any>>(this.baseUrl, payload);
      if (result.code !== 0) {
        throw new Error(result.message);
      }
      this.message.success('创建成功');
      return transformApplicationFromApi(result.data);
    } catch (e: any) {
      this.handleError(e);
    }
  }

  async update(id: number, data: ReleaseApplicationUpdate): Promise<ReleaseApplication> {
    try {
      const payload = transformApplicationToApi(data);
      const result = await this.http.put<ApiResponse<any>>(`${this.baseUrl}/${id}`, payload);
      if (result.code !== 0) {
        throw new Error(result.message);
      }
      this.message.success('更新成功');
      return transformApplicationFromApi(result.data);
    } catch (e: any) {
      this.handleError(e);
    }
  }

  async changeStatus(id: number, data: StatusTransition): Promise<ReleaseApplication> {
    try {
      const payload: any = {
        to_status: data.to_status || data.targetStatus,
        remark: data.remark
      };
      if (data.import_version !== undefined) {
        payload.import_version = data.import_version;
      }

      const result = await this.http.post<ApiResponse<any>>(`${this.baseUrl}/${id}/change-status`, payload);
      if (result.code !== 0) {
        throw new Error(result.message);
      }
      this.message.success('状态变更成功');
      return transformApplicationFromApi(result.data);
    } catch (e: any) {
      this.handleError(e);
    }
  }

  async transitionStatus(id: number, data: StatusTransition): Promise<ReleaseApplication> {
    return this.changeStatus(id, data);
  }

  async getProcessRecords(applyId: number): Promise<ProcessRecord[]> {
    try {
      const result = await this.http.get<ApiResponse<any[]>>(`${this.baseUrl}/${applyId}/process-records`);
      if (result.code !== 0) {
        throw new Error(result.message);
      }
      return (result.data || []).map(item => transformProcessRecordFromApi(item));
    } catch (e: any) {
      this.handleError(e);
    }
  }

  async getAuditLogs(applyId: number): Promise<AuditLog[]> {
    try {
      const result = await this.http.get<ApiResponse<any[]>>(`${this.baseUrl}/${applyId}/audit-logs`);
      if (result.code !== 0) {
        throw new Error(result.message);
      }
      return (result.data || []).map(item => transformAuditLogFromApi(item));
    } catch (e: any) {
      this.handleError(e);
    }
  }

  async getAttachments(applyId: number): Promise<Attachment[]> {
    try {
      const result = await this.http.get<ApiResponse<any[]>>(`${this.baseUrl}/${applyId}/attachments`);
      if (result.code !== 0) {
        throw new Error(result.message);
      }
      return (result.data || []).map(item => transformAttachmentFromApi(item));
    } catch (e: any) {
      this.handleError(e);
    }
  }

  async uploadAttachment(applicationId: number, file: File, attachmentType: string): Promise<Attachment> {
    try {
      const formData = new FormData();
      formData.append('file', file);
      const url = `/api/attachments/upload?application_id=${applicationId}&attachment_type=${attachmentType}`;
      const result = await this.http.post<ApiResponse<any>>(url, formData, {
        headers: {
          'Content-Type': 'multipart/form-data'
        }
      });
      if (result.code !== 0) {
        throw new Error(result.message);
      }
      this.message.success('上传成功');
      return transformAttachmentFromApi(result.data);
    } catch (e: any) {
      this.handleError(e);
    }
  }

  async downloadAttachment(id: number): Promise<void> {
    try {
      const token = this.authService.getToken();
      const response = await fetch(`/api/attachments/${id}/download`, {
        headers: { Authorization: token ? `Bearer ${token}` : '' }
      });
      if (!response.ok) throw new Error('下载失败');
      this.message.success('开始下载');
    } catch (e: any) {
      this.handleError(e);
    }
  }

  async getStatistics(): Promise<StatisticsData> {
    try {
      const result = await this.http.get<ApiResponse<any>>('/api/release-applications/statistics');
      if (result.code !== 0) {
        throw new Error(result.message);
      }
      const d = result.data || {};
      const statusDistribution = (d.statusDistribution || d.status_distribution || []).map((s: any) => ({
        status: s.status,
        count: s.count,
        name: StatusDisplayNames[s.status as Status] || s.status
      }));
      return {
        pendingMine: d.pendingMine ?? d.pending_mine ?? 0,
        pendingCorrection: d.pendingCorrection ?? d.pending_correction ?? 0,
        reviewing: d.reviewing ?? 0,
        completed: d.completed ?? 0,
        overdue: d.overdue ?? 0,
        statusDistribution,
        pmAssistantQueue: (d.pmAssistantQueue || d.pm_assistant_queue || []).map((item: any) => transformApplicationFromApi(item)),
        devLeadQueue: (d.devLeadQueue || d.dev_lead_queue || []).map((item: any) => transformApplicationFromApi(item)),
        deliveryMgrQueue: (d.deliveryMgrQueue || d.delivery_mgr_queue || []).map((item: any) => transformApplicationFromApi(item))
      };
    } catch (e: any) {
      this.handleError(e);
    }
  }

  async approve(id: number, remark?: string, importVersion?: number): Promise<boolean> {
    try {
      await this.changeStatus(id, { to_status: Status.COMPLETED, remark, import_version: importVersion });
      return true;
    } catch (e: any) {
      return false;
    }
  }

  async reject(id: number, reason: string, importVersion?: number): Promise<boolean> {
    try {
      await this.changeStatus(id, { to_status: Status.PENDING_CORRECTION, remark: reason, import_version: importVersion });
      return true;
    } catch (e: any) {
      return false;
    }
  }

  async batchApprove(ids: number[], remark?: string): Promise<{ successCount: number; failCount: number }> {
    let successCount = 0;
    let failCount = 0;
    for (const id of ids) {
      const ok = await this.approve(id, remark);
      if (ok) {
        successCount++;
      } else {
        failCount++;
      }
    }
    return { successCount, failCount };
  }

  async batchReject(ids: number[], reason: string): Promise<{ successCount: number; failCount: number }> {
    let successCount = 0;
    let failCount = 0;
    for (const id of ids) {
      const ok = await this.reject(id, reason);
      if (ok) {
        successCount++;
      } else {
        failCount++;
      }
    }
    return { successCount, failCount };
  }

  async export(ids?: number[], params?: ReleaseApplicationListParams): Promise<Blob | null> {
    try {
      const payload: any = { ...(params || {}) };
      if (ids && ids.length > 0) {
        payload.ids = ids;
      }
      const token = this.authService.getToken();
      const response = await fetch('/api/export/release-applications', {
        method: 'POST',
        headers: {
          Authorization: token ? `Bearer ${token}` : '',
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(payload)
      });
      if (!response.ok) throw new Error('导出失败');
      return await response.blob();
    } catch (e: any) {
      this.message.error('导出失败');
      return null;
    }
  }

  async correct(id: number, data: any): Promise<boolean> {
    try {
      await this.update(id, data as ReleaseApplicationUpdate);
      await this.changeStatus(id, { to_status: Status.REVIEWING, remark: '补正后重新提交' });
      return true;
    } catch (e: any) {
      this.handleError(e);
    }
  }

  async complete(id: number, data?: any): Promise<boolean> {
    try {
      if (data) {
        await this.update(id, data as ReleaseApplicationUpdate);
      }
      await this.changeStatus(id, { to_status: Status.COMPLETED, remark: data ? undefined : undefined });
      return true;
    } catch (e: any) {
      this.handleError(e);
    }
  }

  async getByApplyNos(applyNos: string[]): Promise<{ items: ReleaseApplication[]; notFoundNos: string[] }> {
    try {
      const result = await this.http.post<ApiResponse<any>>(`${this.baseUrl}/by-apply-nos`, { apply_nos: applyNos });
      if (result.code !== 0) {
        throw new Error(result.message);
      }
      return transformKeys(result.data, snakeToCamel);
    } catch (e: any) {
      this.handleError(e);
    }
  }

  async deleteAttachment(applicationId: number, attachmentId: number): Promise<boolean> {
    try {
      const result = await this.http.delete<ApiResponse<any>>(`/api/attachments/${attachmentId}`);
      if (result.code !== 0) {
        throw new Error(result.message);
      }
      this.message.success('删除成功');
      return true;
    } catch (e: any) {
      this.message.error(extractErrorMessage(e));
      return false;
    }
  }

  checkRequiredAttachments(
    required: string[],
    uploaded: { type: string; attachmentType?: string }[]
  ): { type: string; uploaded: boolean }[] {
    const uploadedTypes = new Set(uploaded.map(a => a.type || a.attachmentType));
    return required.map(type => ({
      type,
      uploaded: uploadedTypes.has(type)
    }));
  }

  async getAllAuditLogs(params?: any): Promise<AuditLog[]> {
    try {
      const result = await this.http.get<ApiResponse<any[]>>(`/api/audit-logs?page=1&page_size=500`);
      if (result.code !== 0) {
        throw new Error(result.message);
      }
      return (result.data || []).map(item => transformAuditLogFromApi(item));
    } catch (e: any) {
      this.handleError(e);
    }
  }
}

export { ReleaseApplicationService as ApplicationService };
