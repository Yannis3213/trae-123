import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import type {
  CheckinRecord,
  BaggageItem,
  ProcessingRecord,
  Attachment,
  AuditNote,
  User,
} from '../models/checkin.model';

@Injectable({ providedIn: 'root' })
export class CheckinService {
  private baseUrl = '/api';

  constructor(private http: HttpClient) {}

  getRecords(params?: {
    role?: string;
    status?: string;
    keyword?: string;
  }): Observable<CheckinRecord[]> {
    const query = new URLSearchParams();
    if (params?.role) query.set('role', params.role);
    if (params?.status) query.set('status', params.status);
    if (params?.keyword) query.set('keyword', params.keyword);
    const qs = query.toString() ? `?${query.toString()}` : '';
    return this.http.get<CheckinRecord[]>(`${this.baseUrl}/checkin-records${qs}`);
  }

  getStats(role?: string): Observable<Record<string, number>> {
    const qs = role ? `?role=${role}` : '';
    return this.http.get<Record<string, number>>(`${this.baseUrl}/checkin-records/stats${qs}`);
  }

  getRecordDetail(id: number): Observable<{
    record: CheckinRecord;
    baggage: BaggageItem[];
    processingHistory: ProcessingRecord[];
    attachments: Attachment[];
    auditNotes: AuditNote[];
  }> {
    return this.http.get<any>(`${this.baseUrl}/checkin-records/${id}`);
  }

  createRecord(data: any): Observable<any> {
    return this.http.post(`${this.baseUrl}/checkin-records`, data);
  }

  correction(id: number, data: any): Observable<any> {
    return this.http.put(`${this.baseUrl}/checkin-records/${id}/correction`, data);
  }

  process(id: number, data: any): Observable<any> {
    return this.http.put(`${this.baseUrl}/checkin-records/${id}/process`, data);
  }

  review(id: number, data: any): Observable<any> {
    return this.http.put(`${this.baseUrl}/checkin-records/${id}/review`, data);
  }

  getHistory(id: number): Observable<any> {
    return this.http.get(`${this.baseUrl}/checkin-records/${id}/history`);
  }

  getAttachments(id: number): Observable<Attachment[]> {
    return this.http.get<Attachment[]>(`${this.baseUrl}/checkin-records/${id}/attachments`);
  }

  addAttachment(id: number, data: any): Observable<any> {
    return this.http.post(`${this.baseUrl}/checkin-records/${id}/attachments`, data);
  }

  deleteAttachment(id: number): Observable<any> {
    return this.http.delete(`${this.baseUrl}/attachments/${id}`);
  }

  getAuditNotes(id: number): Observable<AuditNote[]> {
    return this.http.get<AuditNote[]>(`${this.baseUrl}/checkin-records/${id}/audit-notes`);
  }

  addAuditNote(id: number, data: any): Observable<any> {
    return this.http.post(`${this.baseUrl}/checkin-records/${id}/audit-notes`, data);
  }

  getBaggage(id: number): Observable<BaggageItem[]> {
    return this.http.get<BaggageItem[]>(`${this.baseUrl}/checkin-records/${id}/baggage`);
  }

  getUsers(): Observable<User[]> {
    return this.http.get<User[]>(`${this.baseUrl}/users`);
  }

  getCurrentUser(): any {
    const saved = localStorage.getItem('checkin_user');
    return saved ? JSON.parse(saved) : null;
  }
}
