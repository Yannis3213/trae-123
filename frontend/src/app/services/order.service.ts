import { Injectable } from '@angular/core';
import { HttpClient, HttpParams, HttpResponse } from '@angular/common/http';
import { Observable } from 'rxjs';
import { API_BASE } from './auth.service';
import {
  ShippingOrder, OrderDetailResponse, AuditLog, BatchResult,
  BatchDetailResponse, Statistics, PageResult
} from '../models';

export interface OrderQuery {
  page?: number;
  pageSize?: number;
  status?: string;
  keyword?: string;
  customerName?: string;
  startDate?: string;
  endDate?: string;
  handler?: string;
}

export interface CreateOrderReq {
  orderDate: string;
  customerName: string;
  customerContact: string;
  customerPhone: string;
  goodsName: string;
  goodsWeight: string;
  goodsVolume: string;
  goodsQuantity: number;
  shipFrom: string;
  shipTo: string;
  planShipDate: string;
  planArriveDate: string;
  freightFee: string;
  paymentMethod: string;
  delegateRemark: string;
}

export interface UpdateDispatchReq {
  vehiclePlate: string;
  driverName: string;
  driverPhone: string;
  vehicleType: string;
  loadWeight: string;
  dispatchDate: string;
  dispatchRemark: string;
  actualShipDate: string;
}

export interface UpdateReceiptReq {
  actualArriveDate: string;
  signDate: string;
  signPerson: string;
  signPhone: string;
  signStatus: string;
  signRemark: string;
  receiptNo: string;
  receiptStatus: string;
}

export interface SupplementReq extends CreateOrderReq {
  remark: string;
}

export interface StatusReq {
  action: string;
  auditRemark?: string;
}

export interface BatchReq {
  orderIds: number[];
  action: string;
  auditRemark?: string;
}

@Injectable({ providedIn: 'root' })
export class OrderService {
  constructor(private http: HttpClient) {}

  listOrders(q: OrderQuery): Observable<PageResult<ShippingOrder>> {
    let params = new HttpParams();
    Object.entries(q).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') {
        params = params.set(k, String(v));
      }
    });
    return this.http.get<PageResult<ShippingOrder>>(`${API_BASE}/orders`, { params });
  }

  getOrder(id: number): Observable<OrderDetailResponse> {
    return this.http.get<OrderDetailResponse>(`${API_BASE}/orders/${id}`);
  }

  getAuditLogs(id: number): Observable<{ list: AuditLog[] }> {
    return this.http.get<{ list: AuditLog[] }>(`${API_BASE}/orders/${id}/audit-logs`);
  }

  createOrder(req: CreateOrderReq): Observable<ShippingOrder> {
    return this.http.post<ShippingOrder>(`${API_BASE}/orders`, req);
  }

  updateDelegate(id: number, req: CreateOrderReq): Observable<ShippingOrder> {
    return this.http.put<ShippingOrder>(`${API_BASE}/orders/${id}/delegate`, req);
  }

  updateDispatch(id: number, req: UpdateDispatchReq): Observable<ShippingOrder> {
    return this.http.put<ShippingOrder>(`${API_BASE}/orders/${id}/dispatch`, req);
  }

  updateReceipt(id: number, req: UpdateReceiptReq): Observable<ShippingOrder> {
    return this.http.put<ShippingOrder>(`${API_BASE}/orders/${id}/receipt`, req);
  }

  addSupplement(id: number, req: SupplementReq): Observable<ShippingOrder> {
    return this.http.post<ShippingOrder>(`${API_BASE}/orders/${id}/supplement`, req);
  }

  changeStatus(id: number, req: StatusReq): Observable<ShippingOrder> {
    return this.http.post<ShippingOrder>(`${API_BASE}/orders/${id}/status`, req);
  }

  batchOperation(req: BatchReq): Observable<any> {
    return this.http.post<any>(`${API_BASE}/orders/batch`, req);
  }

  getStatistics(): Observable<Statistics> {
    return this.http.get<Statistics>(`${API_BASE}/orders/statistics`);
  }

  exportCSV(q: OrderQuery, ids?: number[]): Observable<HttpResponse<Blob>> {
    let params = new HttpParams();
    Object.entries(q).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') {
        params = params.set(k, String(v));
      }
    });
    if (ids && ids.length) {
      params = params.set('ids', ids.join(','));
    }
    return this.http.get(`${API_BASE}/orders/export`, {
      params,
      observe: 'response',
      responseType: 'blob'
    });
  }

  getBatchResults(page = 1, pageSize = 20): Observable<PageResult<BatchResult>> {
    const params = new HttpParams().set('page', String(page)).set('pageSize', String(pageSize));
    return this.http.get<PageResult<BatchResult>>(`${API_BASE}/orders/batch-results`, { params });
  }

  getBatchDetail(id: number): Observable<BatchDetailResponse> {
    return this.http.get<BatchDetailResponse>(`${API_BASE}/orders/batch-results/${id}`);
  }
}
