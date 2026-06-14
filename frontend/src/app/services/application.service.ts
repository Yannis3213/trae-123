import { Injectable } from '@angular/core';
import { NzMessageService } from 'ng-zorro-antd/message';
import { Router } from '@angular/router';
import { HttpService } from './http.service';
import { ApiResponse } from '../models/api-response.model';
import {
  ReleaseApplication,
  ApplicationListParams,
  ApplicationListResponse,
  AttachmentType,
  RejectType
} from '../models/application.model';

@Injectable({
  providedIn: 'root'
})
export class ApplicationService {
  private baseUrl = '/api/applications';

  constructor(
    private http: HttpService,
    private message: NzMessageService,
    private router: Router
  ) {}

  private handleError(error: any): void {
    if (error.response) {
      const status = error.response.status;
      const data = error.response.data;
      if (status === 401) {
        this.message.error('登录已过期，请重新登录');
        localStorage.removeItem('token');
        this.router.navigate(['/login']);
      } else if (status === 403) {
        this.message.error('无权限执行此操作');
      } else if (status === 400) {
        this.message.error(data?.message || '请求参数错误');
      } else if (status >= 500) {
        this.message.error('服务器错误，请稍后重试');
      } else {
        this.message.error(data?.message || '操作失败');
      }
    } else {
      this.message.error('网络错误，请检查连接');
    }
  }

  async getList(params: ApplicationListParams): Promise<ApplicationListResponse | null> {
    try {
      const res = await this.http.get<ApiResponse<ApplicationListResponse>>(this.baseUrl, { params });
      return res.data;
    } catch (error) {
      this.handleError(error);
      return null;
    }
  }

  async getById(id: number): Promise<ReleaseApplication | null> {
    try {
      const res = await this.http.get<ApiResponse<ReleaseApplication>>(`${this.baseUrl}/${id}`);
      return res.data;
    } catch (error) {
      this.handleError(error);
      return null;
    }
  }

  async generateApplicationNo(): Promise<string> {
    try {
      const res = await this.http.get<ApiResponse<string>>(`${this.baseUrl}/generate-no`);
      return res.data;
    } catch (error) {
      this.handleError(error);
      return '';
    }
  }

  async create(data: Partial<ReleaseApplication>): Promise<ReleaseApplication | null> {
    try {
      const res = await this.http.post<ApiResponse<ReleaseApplication>>(this.baseUrl, data);
      this.message.success('创建成功');
      return res.data;
    } catch (error) {
      this.handleError(error);
      return null;
    }
  }

  async update(id: number, data: Partial<ReleaseApplication>): Promise<ReleaseApplication | null> {
    try {
      const res = await this.http.put<ApiResponse<ReleaseApplication>>(`${this.baseUrl}/${id}`, data);
      this.message.success('更新成功');
      return res.data;
    } catch (error) {
      this.handleError(error);
      return null;
    }
  }

  async submit(id: number): Promise<boolean> {
    try {
      const res = await this.http.post<ApiResponse<any>>(`${this.baseUrl}/${id}/submit`);
      this.message.success('提交成功');
      return true;
    } catch (error) {
      this.handleError(error);
      return false;
    }
  }

  async approve(id: number, remark?: string): Promise<boolean> {
    try {
      const res = await this.http.post<ApiResponse<any>>(`${this.baseUrl}/${id}/approve`, { remark });
      this.message.success('办理成功');
      return true;
    } catch (error) {
      this.handleError(error);
      return false;
    }
  }

  async reject(id: number, reason: string, rejectType: RejectType, fields?: string[]): Promise<boolean> {
    try {
      const res = await this.http.post<ApiResponse<any>>(`${this.baseUrl}/${id}/reject`, {
        reason,
        rejectType,
        fields
      });
      this.message.success('退回成功');
      return true;
    } catch (error) {
      this.handleError(error);
      return false;
    }
  }

  async correct(id: number, data: Partial<ReleaseApplication>): Promise<boolean> {
    try {
      const res = await this.http.post<ApiResponse<any>>(`${this.baseUrl}/${id}/correct`, data);
      this.message.success('补正成功');
      return true;
    } catch (error) {
      this.handleError(error);
      return false;
    }
  }

  async complete(id: number, data: {
    encounteredProblems: string;
    solutions: string;
    improvementMeasures: string;
  }): Promise<boolean> {
    try {
      const res = await this.http.post<ApiResponse<any>>(`${this.baseUrl}/${id}/complete`, data);
      this.message.success('办结成功');
      return true;
    } catch (error) {
      this.handleError(error);
      return false;
    }
  }

  async batchApprove(ids: number[], remark?: string): Promise<any> {
    try {
      const res = await this.http.post<ApiResponse<any>>(`${this.baseUrl}/batch-approve`, { ids, remark });
      this.message.success('批量办理完成');
      return res.data;
    } catch (error) {
      this.handleError(error);
      return null;
    }
  }

  async batchReject(ids: number[], reason: string, rejectType: RejectType): Promise<any> {
    try {
      const res = await this.http.post<ApiResponse<any>>(`${this.baseUrl}/batch-reject`, {
        ids,
        reason,
        rejectType
      });
      this.message.success('批量退回完成');
      return res.data;
    } catch (error) {
      this.handleError(error);
      return null;
    }
  }

  async export(ids?: number[], params?: ApplicationListParams): Promise<Blob | null> {
    try {
      const res = await this.http.post<any>(
        `${this.baseUrl}/export`,
        { ids, params },
        { responseType: 'blob' }
      );
      return new Blob([res]);
    } catch (error) {
      this.handleError(error);
      return null;
    }
  }

  async uploadAttachment(applicationId: number, file: File, type: AttachmentType): Promise<any> {
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('type', type);
      formData.append('applicationId', String(applicationId));
      const res = await this.http.post<ApiResponse<any>>(
        `${this.baseUrl}/${applicationId}/attachments`,
        formData,
        { headers: { 'Content-Type': 'multipart/form-data' } }
      );
      return res.data;
    } catch (error) {
      this.handleError(error);
      return null;
    }
  }

  async deleteAttachment(applicationId: number, attachmentId: number): Promise<boolean> {
    try {
      await this.http.delete<ApiResponse<any>>(`${this.baseUrl}/${applicationId}/attachments/${attachmentId}`);
      this.message.success('删除成功');
      return true;
    } catch (error) {
      this.handleError(error);
      return false;
    }
  }

  checkRequiredAttachments(
    required: AttachmentType[],
    uploaded: { type: AttachmentType }[]
  ): { type: AttachmentType; uploaded: boolean }[] {
    const uploadedTypes = new Set(uploaded.map(a => a.type));
    return required.map(type => ({
      type,
      uploaded: uploadedTypes.has(type)
    }));
  }
}
