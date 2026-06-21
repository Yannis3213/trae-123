import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '@environments/environment';
import {
  User, WorkOrder, WorkOrderCreate, WorkOrderUpdate, WorkOrderListResponse,
  OperationLog, Appeal, AppealCreate, AppealUpdate, Statistics,
  WorkOrderStatus, Priority, AbnormalType, AppealStatus, Role
} from './models';

@Injectable({ providedIn: 'root' })
export class ApiService {
  constructor(private http: HttpClient) {}

  getUsers(role?: Role): Observable<User[]> {
    let params = new HttpParams();
    if (role) params = params.set('role', role);
    return this.http.get<User[]>(`${environment.apiBaseUrl}/users`, { params });
  }

  getStatistics(): Observable<Statistics> {
    return this.http.get<Statistics>(`${environment.apiBaseUrl}/statistics`);
  }

  createWorkOrder(order: WorkOrderCreate): Observable<WorkOrder> {
    return this.http.post<WorkOrder>(`${environment.apiBaseUrl}/work-orders`, order);
  }

  getWorkOrders(params: {
    page?: number;
    page_size?: number;
    status?: WorkOrderStatus;
    priority?: Priority;
    assigned_to_id?: number;
    created_by_id?: number;
    abnormal_type?: AbnormalType;
    deadline_from?: string;
    deadline_to?: string;
    keyword?: string;
  }): Observable<WorkOrderListResponse> {
    let httpParams = new HttpParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') {
        httpParams = httpParams.set(key, value.toString());
      }
    });
    return this.http.get<WorkOrderListResponse>(`${environment.apiBaseUrl}/work-orders`, { params: httpParams });
  }

  getWorkOrder(id: number): Observable<WorkOrder> {
    return this.http.get<WorkOrder>(`${environment.apiBaseUrl}/work-orders/${id}`);
  }

  updateWorkOrder(id: number, update: WorkOrderUpdate): Observable<WorkOrder> {
    return this.http.put<WorkOrder>(`${environment.apiBaseUrl}/work-orders/${id}`, update);
  }

  submitForReview(id: number): Observable<WorkOrder> {
    return this.http.post<WorkOrder>(`${environment.apiBaseUrl}/work-orders/${id}/submit-review`, {});
  }

  reviewWorkOrder(id: number, data: { approved: boolean; review_comment: string }): Observable<WorkOrder> {
    return this.http.post<WorkOrder>(`${environment.apiBaseUrl}/work-orders/${id}/review`, data);
  }

  getWorkOrderLogs(id: number): Observable<OperationLog[]> {
    return this.http.get<OperationLog[]>(`${environment.apiBaseUrl}/work-orders/${id}/logs`);
  }

  createAppeal(appeal: AppealCreate): Observable<Appeal> {
    return this.http.post<Appeal>(`${environment.apiBaseUrl}/appeals`, appeal);
  }

  getAppeals(params?: { status?: AppealStatus; work_order_id?: number }): Observable<Appeal[]> {
    let httpParams = new HttpParams();
    if (params) {
      Object.entries(params).forEach(([key, value]) => {
        if (value !== undefined && value !== null) {
          httpParams = httpParams.set(key, value.toString());
        }
      });
    }
    return this.http.get<Appeal[]>(`${environment.apiBaseUrl}/appeals`, { params: httpParams });
  }

  getAppeal(id: number): Observable<Appeal> {
    return this.http.get<Appeal>(`${environment.apiBaseUrl}/appeals/${id}`);
  }

  updateAppeal(id: number, update: AppealUpdate): Observable<Appeal> {
    return this.http.put<Appeal>(`${environment.apiBaseUrl}/appeals/${id}`, update);
  }
}
