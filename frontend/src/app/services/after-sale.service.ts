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

  submitOrder(id: number, version: number, remark?: string): Observable<AfterSaleOrder> {
    const body: ActionRequest = { version };
    if (remark) body.remark = remark;
    return this.http.post<AfterSaleOrder>(`${this.baseUrl}/${id}/submit`, body);
  }

  verifyFulfillment(id: number, version: number, remark?: string): Observable<AfterSaleOrder> {
    const body: ActionRequest = { version };
    if (remark) body.remark = remark;
    return this.http.post<AfterSaleOrder>(`${this.baseUrl}/${id}/verify-fulfillment`, body);
  }

  cityManagerConfirm(id: number, version: number, remark?: string): Observable<AfterSaleOrder> {
    const body: ActionRequest = { version };
    if (remark) body.remark = remark;
    return this.http.post<AfterSaleOrder>(`${this.baseUrl}/${id}/city-confirm`, body);
  }

  processOrder(id: number, version: number, remark?: string): Observable<AfterSaleOrder> {
    const body: ActionRequest = { version };
    if (remark) body.remark = remark;
    return this.http.post<AfterSaleOrder>(`${this.baseUrl}/${id}/process`, body);
  }

  returnOrder(id: number, version: number, data: ActionRequest): Observable<AfterSaleOrder> {
    const body: ActionRequest = { ...data, version };
    return this.http.post<AfterSaleOrder>(`${this.baseUrl}/${id}/return`, body);
  }

  archiveOrder(id: number, version: number, remark?: string): Observable<AfterSaleOrder> {
    const body: ActionRequest = { version };
    if (remark) body.remark = remark;
    return this.http.post<AfterSaleOrder>(`${this.baseUrl}/${id}/archive`, body);
  }

  batchProcess(items: Array<{ id: number; version: number }>, remark?: string): Observable<BatchResult> {
    const data: BatchActionRequest = {
      items: items.map((i) => ({ id: i.id, version: i.version })),
      remark,
    };
    return this.http.post<BatchResult>(`${this.baseUrl}/batch/process`, data);
  }

  batchReturn(items: Array<{ id: number; version: number }>, data: ActionRequest): Observable<BatchResult> {
    const payload: BatchActionRequest = {
      items: items.map((i) => ({ id: i.id, version: i.version })),
      remark: data.remark,
      missing_reason: data.missing_reason,
    };
    return this.http.post<BatchResult>(`${this.baseUrl}/batch/return`, payload);
  }
}
