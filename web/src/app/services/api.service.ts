import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import {
  ApiResponse, LoginRequest, LoginResponse, User,
  MeterReadingRecord, CreateRecordRequest, UpdateRecordRequest,
  ProcessRecordRequest, ReturnRecordRequest, BatchProcessRequest, BatchProcessResponse,
  RecordDetail, StatsOverview, DueWarningItem,
  Attachment, AddAttachmentRequest, AuditNote, ExceptionReason
} from '../models/interfaces';

@Injectable({ providedIn: 'root' })
export class ApiService {
  private baseUrl = '/api';

  constructor(private http: HttpClient) {}

  private getHeaders(): HttpHeaders {
    const token = localStorage.getItem('token');
    return new HttpHeaders({ 'Content-Type': 'application/json', ...(token ? { 'X-User-Id': token } : {}) });
  }

  login(req: LoginRequest): Observable<LoginResponse> {
    return this.http.post<ApiResponse<LoginResponse>>(`${this.baseUrl}/auth/login`, req).pipe(
      map(res => { if (!res.success || !res.data) throw new Error(res.error || '登录失败'); return res.data; })
    );
  }

  getMe(): Observable<User> {
    return this.http.get<ApiResponse<User>>(`${this.baseUrl}/auth/me`, { headers: this.getHeaders() }).pipe(
      map(res => { if (!res.success || !res.data) throw new Error(res.error || '获取用户信息失败'); return res.data; })
    );
  }

  listRecords(params: { status?: string; role?: string; due_status?: string; keyword?: string }): Observable<MeterReadingRecord[]> {
    return this.http.get<ApiResponse<MeterReadingRecord[]>>(`${this.baseUrl}/records`, { headers: this.getHeaders(), params }).pipe(
      map(res => { if (!res.success || !res.data) throw new Error(res.error || '获取记录失败'); return res.data; })
    );
  }

  getRecord(id: number): Observable<RecordDetail> {
    return this.http.get<ApiResponse<RecordDetail>>(`${this.baseUrl}/records/${id}`, { headers: this.getHeaders() }).pipe(
      map(res => { if (!res.success || !res.data) throw new Error(res.error || '获取记录详情失败'); return res.data; })
    );
  }

  createRecord(req: CreateRecordRequest): Observable<MeterReadingRecord> {
    return this.http.post<ApiResponse<MeterReadingRecord>>(`${this.baseUrl}/records`, req, { headers: this.getHeaders() }).pipe(
      map(res => { if (!res.success || !res.data) throw new Error(res.error || '创建记录失败'); return res.data; })
    );
  }

  updateRecord(id: number, req: UpdateRecordRequest): Observable<MeterReadingRecord> {
    return this.http.put<ApiResponse<MeterReadingRecord>>(`${this.baseUrl}/records/${id}`, req, { headers: this.getHeaders() }).pipe(
      map(res => { if (!res.success || !res.data) throw new Error(res.error || '更新记录失败'); return res.data; })
    );
  }

  processRecord(id: number, req: ProcessRecordRequest): Observable<MeterReadingRecord> {
    return this.http.post<ApiResponse<MeterReadingRecord>>(`${this.baseUrl}/records/${id}/process`, req, { headers: this.getHeaders() }).pipe(
      map(res => { if (!res.success || !res.data) throw new Error(res.error || '处理记录失败'); return res.data; })
    );
  }

  returnRecord(id: number, req: ReturnRecordRequest): Observable<MeterReadingRecord> {
    return this.http.post<ApiResponse<MeterReadingRecord>>(`${this.baseUrl}/records/${id}/return`, req, { headers: this.getHeaders() }).pipe(
      map(res => { if (!res.success || !res.data) throw new Error(res.error || '退回记录失败'); return res.data; })
    );
  }

  completeMaterials(id: number, req: UpdateRecordRequest): Observable<MeterReadingRecord> {
    return this.http.post<ApiResponse<MeterReadingRecord>>(`${this.baseUrl}/records/${id}/complete-materials`, req, { headers: this.getHeaders() }).pipe(
      map(res => { if (!res.success || !res.data) throw new Error(res.error || '补齐材料失败'); return res.data; })
    );
  }

  batchProcess(req: BatchProcessRequest): Observable<BatchProcessResponse> {
    return this.http.post<ApiResponse<BatchProcessResponse>>(`${this.baseUrl}/records/batch-process`, req, { headers: this.getHeaders() }).pipe(
      map(res => { if (!res.success || !res.data) throw new Error(res.error || '批量处理失败'); return res.data; })
    );
  }

  addAttachment(recordId: number, req: AddAttachmentRequest): Observable<Attachment> {
    return this.http.post<ApiResponse<Attachment>>(`${this.baseUrl}/records/${recordId}/attachments`, req, { headers: this.getHeaders() }).pipe(
      map(res => { if (!res.success || !res.data) throw new Error(res.error || '添加附件失败'); return res.data; })
    );
  }

  addAuditNote(recordId: number, content: string): Observable<AuditNote> {
    return this.http.post<ApiResponse<AuditNote>>(`${this.baseUrl}/records/${recordId}/audit-notes`, { content }, { headers: this.getHeaders() }).pipe(
      map(res => { if (!res.success || !res.data) throw new Error(res.error || '添加备注失败'); return res.data; })
    );
  }

  addExceptionReason(recordId: number, reason: string): Observable<ExceptionReason> {
    return this.http.post<ApiResponse<ExceptionReason>>(`${this.baseUrl}/records/${recordId}/exception-reasons`, { reason }, { headers: this.getHeaders() }).pipe(
      map(res => { if (!res.success || !res.data) throw new Error(res.error || '添加异常原因失败'); return res.data; })
    );
  }

  getStatsOverview(): Observable<StatsOverview> {
    return this.http.get<ApiResponse<StatsOverview>>(`${this.baseUrl}/stats/overview`, { headers: this.getHeaders() }).pipe(
      map(res => { if (!res.success || !res.data) throw new Error(res.error || '获取统计失败'); return res.data; })
    );
  }

  getDueWarnings(): Observable<DueWarningItem[]> {
    return this.http.get<ApiResponse<DueWarningItem[]>>(`${this.baseUrl}/stats/due-warnings`, { headers: this.getHeaders() }).pipe(
      map(res => { if (!res.success || !res.data) throw new Error(res.error || '获取预警失败'); return res.data; })
    );
  }
}
