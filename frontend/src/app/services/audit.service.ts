import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { ApiResponse, PageResult } from '../models';

@Injectable({
  providedIn: 'root'
})
export class AuditService {
  constructor(private http: HttpClient) {}

  getAuditLogs(params?: any): Observable<ApiResponse<PageResult<any>>> {
    let httpParams = new HttpParams();
    if (params) {
      Object.keys(params).forEach(key => {
        if (params[key] !== undefined && params[key] !== null && params[key] !== '') {
          httpParams = httpParams.set(key, params[key]);
        }
      });
    }
    return this.http.get<ApiResponse<PageResult<any>>>('/api/audit/logs', { params: httpParams });
  }

  getExceptionLogs(params?: any): Observable<ApiResponse<PageResult<any>>> {
    let httpParams = new HttpParams();
    if (params) {
      Object.keys(params).forEach(key => {
        if (params[key] !== undefined && params[key] !== null && params[key] !== '') {
          httpParams = httpParams.set(key, params[key]);
        }
      });
    }
    return this.http.get<ApiResponse<PageResult<any>>>('/api/audit/exceptions', { params: httpParams });
  }

  resolveException(id: number, resolution: string): Observable<ApiResponse> {
    return this.http.post<ApiResponse>(`/api/audit/exceptions/${id}/resolve`, { resolution });
  }

  getStats(): Observable<ApiResponse<any>> {
    return this.http.get<ApiResponse<any>>('/api/audit/stats');
  }
}
