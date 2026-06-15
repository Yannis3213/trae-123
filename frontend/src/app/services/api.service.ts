import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Observable } from 'rxjs';
import { AuthState } from './auth.state';
import { ApiResponse, User, SupplyRequest, OfficeSupply, DashboardStats, BatchResult } from '../types';

export const API_BASE = 'http://localhost:8009';

@Injectable({ providedIn: 'root' })
export class ApiService {
  constructor(private http: HttpClient, private auth: AuthState) {}

  private headers(): HttpHeaders {
    const h = new HttpHeaders({ 'Content-Type': 'application/json' });
    const uid = this.auth.getUserId();
    if (uid) return h.set('X-User-Id', uid);
    return h;
  }

  private get<T>(url: string, params?: Record<string, any>): Observable<ApiResponse<T>> {
    let u = API_BASE + url;
    if (params) {
      const q = new URLSearchParams();
      Object.entries(params).forEach(([k, v]) => {
        if (v !== undefined && v !== null && v !== '') q.append(k, String(v));
      });
      const qs = q.toString();
      if (qs) u += '?' + qs;
    }
    return this.http.get<ApiResponse<T>>(u, { headers: this.headers() });
  }

  private post<T>(url: string, body?: any): Observable<ApiResponse<T>> {
    return this.http.post<ApiResponse<T>>(API_BASE + url, body, { headers: this.headers() });
  }

  login(username: string, password: string) {
    return this.post<User>('/api/auth/login', { username, password });
  }
  loginRole(role: string) {
    return this.post<User>('/api/auth/login-role', { role });
  }
  me() {
    return this.get<User>('/api/auth/me');
  }

  listSupplies(params?: any) {
    return this.get<OfficeSupply[]>('/api/office-supplies', params);
  }

  listRequests(params?: any) {
    return this.get<SupplyRequest[]>('/api/supply-requests', params);
  }
  getRequest(id: string) {
    return this.get<SupplyRequest>('/api/supply-requests/' + id);
  }
  createRequest(body: any) {
    return this.post<{ id: string; request_no: string }>('/api/supply-requests', body);
  }
  reviewRequest(id: string, body: any) {
    return this.post<SupplyRequest>('/api/supply-requests/' + id + '/review', body);
  }
  deductStock(id: string, body: any) {
    return this.post<SupplyRequest>('/api/supply-requests/' + id + '/deduct-stock', body);
  }
  batchProcess(body: any) {
    return this.post<BatchResult>('/api/supply-requests/batch', body);
  }
  processingRecords(id: string) {
    return this.get<any[]>('/api/supply-requests/' + id + '/processing-records');
  }
  fixMaterial(id: string, body: any) {
    return this.post<SupplyRequest>('/api/supply-requests/' + id + '/fix-material', body);
  }
  resetDeadline(id: string, body: any) {
    return this.post<SupplyRequest>('/api/supply-requests/' + id + '/reset-deadline', body);
  }
  addNote(id: string, body: any) {
    return this.post<any>('/api/supply-requests/' + id + '/add-note', body);
  }
  clearException(id: string, body: any) {
    return this.post<SupplyRequest>('/api/supply-requests/' + id + '/clear-exception', body);
  }

  dashboardStats() {
    return this.get<DashboardStats>('/api/stats/dashboard');
  }
  supplyUsage() {
    return this.get<OfficeSupply[]>('/api/stats/supply-usage');
  }
}
