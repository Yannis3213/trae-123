import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import {
  AfterSaleOrder,
  OrderDetailResponse,
  OrderListResponse,
  BatchResult,
  ActionRequest,
  BatchActionRequest,
  AfterSaleOrderCreate,
  AfterSaleOrderUpdate,
} from '../models/order';

@Injectable({ providedIn: 'root' })
export class AfterSaleService {
  private baseUrl = '/api/after-sale';

  constructor(private http: HttpClient) {}

  getOrders(params: {
    status?: string;
    type?: string;
    keyword?: string;
    exception?: string;
    page?: number;
    page_size?: number;
  }): Observable<OrderListResponse> {
    let httpParams = new HttpParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') {
        httpParams = httpParams.set(key, String(value));
      }
    });
    return this.http.get<OrderListResponse>(this.baseUrl + '/', { params: httpParams });
  }

  getOrderDetail(id: number): Observable<OrderDetailResponse> {
    return this.http.get<OrderDetailResponse>(`${this.baseUrl}/${id}`);
  }

  createOrder(data: AfterSaleOrderCreate): Observable<AfterSaleOrder> {
    return this.http.post<AfterSaleOrder>(this.baseUrl + '/', data);
  }

  updateOrder(id: number, data: AfterSaleOrderUpdate): Observable<AfterSaleOrder> {
    return this.http.put<AfterSaleOrder>(`${this.baseUrl}/${id}`, data);
  }

  submitOrder(id: number, remark?: string): Observable<AfterSaleOrder> {
    return this.http.post<AfterSaleOrder>(`${this.baseUrl}/${id}/submit`, { remark });
  }

  verifyFulfillment(id: number, remark?: string): Observable<AfterSaleOrder> {
    return this.http.post<AfterSaleOrder>(`${this.baseUrl}/${id}/verify-fulfillment`, { remark });
  }

  cityManagerConfirm(id: number, remark?: string): Observable<AfterSaleOrder> {
    return this.http.post<AfterSaleOrder>(`${this.baseUrl}/${id}/city-confirm`, { remark });
  }

  processOrder(id: number, remark?: string): Observable<AfterSaleOrder> {
    return this.http.post<AfterSaleOrder>(`${this.baseUrl}/${id}/process`, { remark });
  }

  returnOrder(id: number, data: ActionRequest): Observable<AfterSaleOrder> {
    return this.http.post<AfterSaleOrder>(`${this.baseUrl}/${id}/return`, data);
  }

  archiveOrder(id: number, remark?: string): Observable<AfterSaleOrder> {
    return this.http.post<AfterSaleOrder>(`${this.baseUrl}/${id}/archive`, { remark });
  }

  batchProcess(data: BatchActionRequest): Observable<BatchResult> {
    return this.http.post<BatchResult>(`${this.baseUrl}/batch/process`, data);
  }

  batchReturn(data: BatchActionRequest): Observable<BatchResult> {
    return this.http.post<BatchResult>(`${this.baseUrl}/batch/return`, data);
  }
}
