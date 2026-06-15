import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import {
  BatchImportRequest,
  BatchImportResult,
  BatchProcessRequest,
  BatchProcessResult,
  CreateAttachmentRequest,
  CreateAuditNoteRequest,
  CreateExceptionRequest,
  CreateVisitRecordRequest,
  PaginatedResponse,
  StatisticsResponse,
  UpdateStatusRequest,
  VisitRecord,
  VisitRecordDetail,
  VisitRecordQuery,
  Attachment,
  AuditNote,
  ExceptionReason,
} from '../models/types';

@Injectable({ providedIn: 'root' })
export class VisitService {
  constructor(private http: HttpClient) {}

  list(query: VisitRecordQuery): Observable<PaginatedResponse<VisitRecord>> {
    let params = new HttpParams();
    Object.entries(query).forEach(([k, v]) => {
      if (v !== undefined && v !== null) {
        params = params.set(k, String(v));
      }
    });
    return this.http.get<PaginatedResponse<VisitRecord>>('/api/visit-records', { params });
  }

  create(req: CreateVisitRecordRequest): Observable<VisitRecord> {
    return this.http.post<VisitRecord>('/api/visit-records', req);
  }

  batchImport(req: BatchImportRequest): Observable<BatchImportResult> {
    return this.http.post<BatchImportResult>('/api/visit-records/batch-import', req);
  }

  batchProcess(req: BatchProcessRequest): Observable<BatchProcessResult> {
    return this.http.post<BatchProcessResult>('/api/visit-records/batch-process', req);
  }

  getDetail(id: string): Observable<VisitRecordDetail> {
    return this.http.get<VisitRecordDetail>(`/api/visit-records/${id}`);
  }

  updateStatus(id: string, req: UpdateStatusRequest): Observable<VisitRecord> {
    return this.http.post<VisitRecord>(`/api/visit-records/${id}/status`, req);
  }

  addAttachment(id: string, req: CreateAttachmentRequest): Observable<Attachment> {
    return this.http.post<Attachment>(`/api/visit-records/${id}/attachments`, req);
  }

  addAuditNote(id: string, req: CreateAuditNoteRequest): Observable<AuditNote> {
    return this.http.post<AuditNote>(`/api/visit-records/${id}/audit-notes`, req);
  }

  addException(id: string, req: CreateExceptionRequest): Observable<ExceptionReason> {
    return this.http.post<ExceptionReason>(`/api/visit-records/${id}/exceptions`, req);
  }

  statistics(): Observable<StatisticsResponse> {
    return this.http.get<StatisticsResponse>('/api/statistics');
  }
}
