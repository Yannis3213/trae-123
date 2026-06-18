import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import {
  ApiResponse, InspectionOrder, AuditTrail, Attachment, Stats, BatchResult
} from '../models';

@Injectable({ providedIn: 'root' })
export class OrderService {
  constructor(private http: HttpClient) {}

  list(params: {
    page?: number;
    page_size?: number;
    business_line?: string;
    status?: string;
    keyword?: string;
    is_overdue?: number;
    lack_material?: number;
  } = {}): Observable<ApiResponse<InspectionOrder[]>> {
    let httpParams = new HttpParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== 'all' && v !== '') {
        httpParams = httpParams.append(k, String(v));
      }
    });
    return this.http.get<ApiResponse<InspectionOrder[]>>('/api/orders', { params: httpParams });
  }

  get(id: number): Observable<ApiResponse<InspectionOrder>> {
    return this.http.get<ApiResponse<InspectionOrder>>(`/api/orders/${id}`);
  }

  create(data: any): Observable<ApiResponse<{ id: number; order_no: string }>> {
    return this.http.post<ApiResponse<{ id: number; order_no: string }>>('/api/orders', data);
  }

  correct(id: number, data: any): Observable<ApiResponse<{ corrections: string[] }>> {
    return this.http.put<ApiResponse<{ corrections: string[] }>>(`/api/orders/${id}/correct`, data);
  }

  process(id: number, data: any): Observable<ApiResponse<{ new_status: string }>> {
    return this.http.put<ApiResponse<{ new_status: string }>>(`/api/orders/${id}/process`, data);
  }

  returnOrder(id: number, data: any): Observable<ApiResponse<{ new_status: string }>> {
    return this.http.put<ApiResponse<{ new_status: string }>>(`/api/orders/${id}/return`, data);
  }

  review(id: number, data: any): Observable<ApiResponse<{ new_status: string }>> {
    return this.http.put<ApiResponse<{ new_status: string }>>(`/api/orders/${id}/review`, data);
  }

  batchProcess(data: {
    ids: number[];
    target_status: string;
    comment?: string;
    skip_overdue_check?: boolean;
  }): Observable<ApiResponse<BatchResult>> {
    return this.http.post<ApiResponse<BatchResult>>('/api/orders/batch-process', data);
  }

  listAudits(id: number): Observable<ApiResponse<AuditTrail[]>> {
    return this.http.get<ApiResponse<AuditTrail[]>>(`/api/orders/${id}/audit-trails`);
  }

  statsOverview(): Observable<ApiResponse<Stats>> {
    return this.http.get<ApiResponse<Stats>>('/api/orders/stats/overview');
  }

  listBatchRecords(params: { page?: number; page_size?: number; rule_type?: string; batch_no?: string } = {}): Observable<ApiResponse<any[]>> {
    let httpParams = new HttpParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== 'all' && v !== '') {
        httpParams = httpParams.append(k, String(v));
      }
    });
    return this.http.get<ApiResponse<any[]>>('/api/orders/batch-records', { params: httpParams });
  }

  getBatchRecord(id: number): Observable<ApiResponse<any>> {
    return this.http.get<ApiResponse<any>>(`/api/orders/batch-records/${id}`);
  }
}
