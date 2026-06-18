import { Injectable } from "@angular/core";
import { HttpClient } from "@angular/common/http";
import { Observable } from "rxjs";

@Injectable({ providedIn: "root" })
export class ApiService {
  private baseUrl = "/api";

  constructor(private http: HttpClient) {}

  login(username: string, password: string): Observable<any> {
    return this.http.post(`${this.baseUrl}/login`, { username, password });
  }

  getUsers(): Observable<any[]> {
    return this.http.get<any[]>(`${this.baseUrl}/users`);
  }

  listOrders(params: { customer?: string; status?: string; order_no?: string; import_source?: string } = {}): Observable<any[]> {
    const query: string[] = [];
    if (params.customer) query.push(`customer=${encodeURIComponent(params.customer)}`);
    if (params.status) query.push(`status=${params.status}`);
    if (params.order_no) query.push(`order_no=${encodeURIComponent(params.order_no)}`);
    if (params.import_source) query.push(`import_source=${params.import_source}`);
    const qs = query.length ? `?${query.join("&")}` : "";
    return this.http.get<any[]>(`${this.baseUrl}/orders${qs}`);
  }

  getOrder(id: number): Observable<any> {
    return this.http.get<any>(`${this.baseUrl}/orders/${id}`);
  }

  createOrder(order: any): Observable<any> {
    return this.http.post<any>(`${this.baseUrl}/orders`, order);
  }

  updateOrder(id: number, data: any): Observable<any> {
    return this.http.put<any>(`${this.baseUrl}/orders/${id}`, data);
  }

  batchImport(batchNo: string, orders: any[]): Observable<any> {
    return this.http.post<any>(`${this.baseUrl}/batch-import`, { batch_no: batchNo, orders });
  }

  getDiscrepancies(orderId?: number): Observable<any[]> {
    const qs = orderId ? `?order_id=${orderId}` : "";
    return this.http.get<any[]>(`${this.baseUrl}/discrepancies${qs}`);
  }

  resolveDiscrepancy(id: number): Observable<any> {
    return this.http.put<any>(`${this.baseUrl}/discrepancies/${id}/resolve`, {});
  }

  getOperationLogs(orderId?: number): Observable<any[]> {
    const qs = orderId ? `?order_id=${orderId}` : "";
    return this.http.get<any[]>(`${this.baseUrl}/operation-logs${qs}`);
  }

  getStatistics(): Observable<any> {
    return this.http.get<any>(`${this.baseUrl}/statistics`);
  }
}
