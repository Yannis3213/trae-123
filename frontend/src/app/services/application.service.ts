import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import {
  VisitApplication,
  OperationLog,
  MonthlyQueueItem,
  Statistics,
  UpdateStatusRequest,
  UpdateStatusResponse,
  ApplicationStatus
} from '../models';

@Injectable({ providedIn: 'root' })
export class ApplicationService {
  constructor(private http: HttpClient) {}

  getApplications(status?: ApplicationStatus[]): Observable<VisitApplication[]> {
    let params = new HttpParams();
    if (status && status.length > 0) {
      status.forEach(s => {
        params = params.append('status', s);
      });
    }
    return this.http.get<VisitApplication[]>(`${environment.apiBaseUrl}/applications`, { params });
  }

  getApplication(id: number): Observable<VisitApplication> {
    return this.http.get<VisitApplication>(`${environment.apiBaseUrl}/applications/${id}`);
  }

  createApplication(application: Partial<VisitApplication>): Observable<VisitApplication> {
    return this.http.post<VisitApplication>(`${environment.apiBaseUrl}/applications`, application);
  }

  updateApplicationStatus(id: number, request: UpdateStatusRequest): Observable<UpdateStatusResponse> {
    return this.http.patch<UpdateStatusResponse>(`${environment.apiBaseUrl}/applications/${id}/status`, request);
  }

  getApplicationLogs(id: number): Observable<OperationLog[]> {
    return this.http.get<OperationLog[]>(`${environment.apiBaseUrl}/applications/${id}/logs`);
  }

  getStatistics(): Observable<Statistics> {
    return this.http.get<Statistics>(`${environment.apiBaseUrl}/statistics`);
  }

  getMonthlyQueue(): Observable<MonthlyQueueItem[]> {
    return this.http.get<MonthlyQueueItem[]>(`${environment.apiBaseUrl}/monthly-queue`);
  }
}
