import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import {
  DeliveryOrder,
  AuditTrail,
  Attachment,
  ImportRecord,
  ImportDetail,
  BatchProcessItem,
  BatchProcessResult,
  User
} from '../models';

export interface DeliveryDetailResponse {
  order: DeliveryOrder;
  attachments: Attachment[];
  auditTrails: AuditTrail[];
}

export interface ImportDetailResponse {
  record: ImportRecord;
  details: ImportDetail[];
}

export interface BatchProcessResponse {
  results: BatchProcessResult[];
  total: number;
  success: number;
  failed: number;
}

export interface ValidateResponse {
  canArchive: boolean;
  issues: string[];
}

@Injectable({ providedIn: 'root' })
export class DeliveryService {
  constructor(private http: HttpClient) {}

  getDeliveryOrders(status?: string, priority?: string, handler?: string): Observable<DeliveryOrder[]> {
    let params = new HttpParams();
    if (status) params = params.set('status', status);
    if (priority) params = params.set('priority', priority);
    if (handler) params = params.set('handler', handler);
    return this.http.get<DeliveryOrder[]>('/api/delivery-orders', { params });
  }

  getDeliveryOrder(id: string): Observable<DeliveryDetailResponse> {
    return this.http.get<DeliveryDetailResponse>(`/api/delivery-orders/${id}`);
  }

  updateDeliveryOrder(id: string, data: any): Observable<DeliveryOrder> {
    return this.http.put<DeliveryOrder>(`/api/delivery-orders/${id}`, data);
  }

  transitionStatus(id: string, data: any): Observable<DeliveryOrder> {
    return this.http.post<DeliveryOrder>(`/api/delivery-orders/${id}/transition`, data);
  }

  validateBeforeArchive(id: string): Observable<ValidateResponse> {
    return this.http.get<ValidateResponse>(`/api/delivery-orders/${id}/validate`);
  }

  uploadAttachment(id: string, data: any): Observable<Attachment> {
    return this.http.post<Attachment>(`/api/delivery-orders/${id}/attachments`, data);
  }

  deleteAttachment(id: string, attachmentId: string): Observable<any> {
    return this.http.delete(`/api/delivery-orders/${id}/attachments/${attachmentId}`);
  }

  getAuditTrails(id: string): Observable<AuditTrail[]> {
    return this.http.get<AuditTrail[]>(`/api/delivery-orders/${id}/audit-trails`);
  }

  addAuditRemark(id: string, remark: string): Observable<any> {
    return this.http.post(`/api/delivery-orders/${id}/audit-remarks`, { remark });
  }

  batchProcess(items: BatchProcessItem[], targetStatus: string, data: any = {}): Observable<BatchProcessResponse> {
    return this.http.post<BatchProcessResponse>('/api/batch-process', {
      items,
      targetStatus,
      ...data
    });
  }

  batchImport(fileName: string, rows: any[]): Observable<ImportDetailResponse> {
    return this.http.post<ImportDetailResponse>('/api/batch-import', { fileName, rows });
  }

  getImportRecords(): Observable<ImportRecord[]> {
    return this.http.get<ImportRecord[]>('/api/import-records');
  }

  getImportRecordDetails(id: string): Observable<ImportDetailResponse> {
    return this.http.get<ImportDetailResponse>(`/api/import-records/${id}`);
  }

  retryImport(id: string, corrections?: any[]): Observable<ImportDetailResponse> {
    return this.http.post<ImportDetailResponse>(`/api/import-records/${id}/retry`, { corrections });
  }

  getUsers(): Observable<User[]> {
    return this.http.get<User[]>('/api/users');
  }
}
