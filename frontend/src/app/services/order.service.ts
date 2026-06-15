import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { EquipmentOrder, ApiResponse, PageResult, OrderQueryParams, EquipmentItem } from '../models';

@Injectable({
  providedIn: 'root'
})
export class OrderService {
  constructor(private http: HttpClient) {}

  getOrders(params: OrderQueryParams): Observable<ApiResponse<PageResult<EquipmentOrder>>> {
    let httpParams = new HttpParams();
    Object.keys(params).forEach(key => {
      const value = params[key as keyof OrderQueryParams];
      if (value !== undefined && value !== null && value !== '') {
        httpParams = httpParams.set(key, String(value));
      }
    });
    return this.http.get<ApiResponse<PageResult<EquipmentOrder>>>('/api/orders', { params: httpParams });
  }

  getOrderDetail(id: number | string): Observable<ApiResponse<EquipmentOrder>> {
    return this.http.get<ApiResponse<EquipmentOrder>>(`/api/orders/${id}`);
  }

  createOrder(data: any): Observable<ApiResponse<{ id: number; order_no: string }>> {
    return this.http.post<ApiResponse<{ id: number; order_no: string }>>('/api/orders', data);
  }

  updateOrder(id: number, data: any): Observable<ApiResponse> {
    return this.http.put<ApiResponse>(`/api/orders/${id}`, data);
  }

  performAction(
    id: number, 
    action: string, 
    opinion?: string, 
    version?: number,
    extra?: {
      return_status?: string;
      acceptance_result?: string;
      loss_confirmation?: string;
      has_loss?: number;
      loss_amount?: number;
      items?: EquipmentItem[];
      evidence?: string[];
    }
  ): Observable<ApiResponse<any>> {
    const body: any = {
      action,
      opinion,
      version
    };
    
    if (extra) {
      Object.assign(body, extra);
    }
    
    return this.http.post<ApiResponse<any>>(`/api/orders/${id}/action`, body);
  }

  batchAction(
    ids: number[], 
    action: string, 
    opinion?: string,
    extra?: {
      return_status?: string;
      acceptance_result?: string;
      loss_confirmation?: string;
      has_loss?: number;
      loss_amount?: number;
      evidence?: string[];
    }
  ): Observable<ApiResponse<any>> {
    const body: any = {
      ids,
      action,
      opinion
    };
    
    if (extra) {
      Object.assign(body, extra);
    }
    
    return this.http.post<ApiResponse<any>>('/api/orders/batch/action', body);
  }

  getStats(): Observable<ApiResponse<any>> {
    return this.http.get<ApiResponse<any>>('/api/orders/stats/summary');
  }

  importOrders(orders: any[], source?: string, remark?: string): Observable<ApiResponse<any>> {
    return this.http.post<ApiResponse<any>>('/api/import/equipment-orders', {
      orders,
      source,
      batchRemark: remark
    });
  }

  getImportBatches(params?: any): Observable<ApiResponse<PageResult<any>>> {
    let httpParams = new HttpParams();
    if (params) {
      Object.keys(params).forEach(key => {
        if (params[key] !== undefined && params[key] !== null && params[key] !== '') {
          httpParams = httpParams.set(key, params[key]);
        }
      });
    }
    return this.http.get<ApiResponse<PageResult<any>>>('/api/import/batches', { params: httpParams });
  }

  getBatchOrders(batchNo: string): Observable<ApiResponse<any>> {
    return this.http.get<ApiResponse<any>>(`/api/import/batches/${batchNo}/orders`);
  }
}
