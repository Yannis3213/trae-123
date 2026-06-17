import { Injectable } from '@angular/core';
import {
  HttpClient,
  HttpHeaders,
  HttpErrorResponse,
} from '@angular/common/http';
import { Observable, throwError, BehaviorSubject, tap, catchError } from 'rxjs';
import {
  UserInfo,
  ResignForm,
  ResignFormDetail,
  FormStats,
  ListResponse,
  Attachment,
  ProcessRecord,
  AuditNote,
  ExceptionReason,
  BatchRecord,
  BatchDetail,
  BatchImportItem,
  RetryBatchItemResponse,
} from './models';
import { Router } from '@angular/router';

const API_BASE = '/api';

@Injectable({ providedIn: 'root' })
export class ApiService {
  private currentUserSubject = new BehaviorSubject<UserInfo | null>(null);
  public currentUser$ = this.currentUserSubject.asObservable();

  constructor(private http: HttpClient, private router: Router) {
    const saved = localStorage.getItem('resign_user');
    if (saved) {
      try {
        this.currentUserSubject.next(JSON.parse(saved));
      } catch {}
    }
  }

  getToken(): string | null {
    return localStorage.getItem('resign_token');
  }

  getCurrentUser(): UserInfo | null {
    return this.currentUserSubject.value;
  }

  private authHeaders(): HttpHeaders {
    const token = this.getToken();
    return new HttpHeaders({
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    });
  }

  private handleError = (err: HttpErrorResponse) => {
    if (err.status === 401) {
      localStorage.removeItem('resign_token');
      localStorage.removeItem('resign_user');
      this.currentUserSubject.next(null);
      this.router.navigate(['/login']);
    }
    return throwError(() => err);
  };

  login(username: string, password: string): Observable<any> {
    return this.http
      .post(`${API_BASE}/auth/login`, { username, password })
      .pipe(
        tap((res: any) => {
          localStorage.setItem('resign_token', res.token);
          localStorage.setItem('resign_user', JSON.stringify(res.user));
          this.currentUserSubject.next(res.user);
        }),
        catchError(this.handleError)
      );
  }

  logout(): void {
    localStorage.removeItem('resign_token');
    localStorage.removeItem('resign_user');
    this.currentUserSubject.next(null);
    this.router.navigate(['/login']);
  }

  me(): Observable<UserInfo> {
    return this.http
      .get<UserInfo>(`${API_BASE}/auth/me`, { headers: this.authHeaders() })
      .pipe(catchError(this.handleError));
  }

  listForms(params: any = {}): Observable<ListResponse<ResignForm>> {
    const qs = new URLSearchParams(params).toString();
    return this.http
      .get<ListResponse<ResignForm>>(`${API_BASE}/forms?${qs}`, {
        headers: this.authHeaders(),
      })
      .pipe(catchError(this.handleError));
  }

  getStats(): Observable<FormStats> {
    return this.http
      .get<FormStats>(`${API_BASE}/forms/stats`, {
        headers: this.authHeaders(),
      })
      .pipe(catchError(this.handleError));
  }

  createForm(data: any): Observable<ResignForm> {
    return this.http
      .post<ResignForm>(`${API_BASE}/forms`, data, {
        headers: this.authHeaders(),
      })
      .pipe(catchError(this.handleError));
  }

  getFormDetail(id: number | string): Observable<ResignFormDetail> {
    return this.http
      .get<ResignFormDetail>(`${API_BASE}/forms/${id}`, {
        headers: this.authHeaders(),
      })
      .pipe(catchError(this.handleError));
  }

  updateStatus(id: number, action: string, remark?: string): Observable<ResignForm> {
    return this.http
      .patch<ResignForm>(
        `${API_BASE}/forms/${id}/status`,
        { action, remark },
        { headers: this.authHeaders() }
      )
      .pipe(catchError(this.handleError));
  }

  submitSupplement(id: number, remark: string, attachments: any[] = []): Observable<ResignForm> {
    return this.http
      .put<ResignForm>(
        `${API_BASE}/forms/${id}/supplement`,
        { remark, attachments },
        { headers: this.authHeaders() }
      )
      .pipe(catchError(this.handleError));
  }

  listAttachments(id: number): Observable<Attachment[]> {
    return this.http
      .get<Attachment[]>(`${API_BASE}/forms/${id}/attachments`, {
        headers: this.authHeaders(),
      })
      .pipe(catchError(this.handleError));
  }

  listProcessRecords(id: number): Observable<ProcessRecord[]> {
    return this.http
      .get<ProcessRecord[]>(`${API_BASE}/forms/${id}/process-records`, {
        headers: this.authHeaders(),
      })
      .pipe(catchError(this.handleError));
  }

  listAuditNotes(id: number): Observable<AuditNote[]> {
    return this.http
      .get<AuditNote[]>(`${API_BASE}/forms/${id}/audit-notes`, {
        headers: this.authHeaders(),
      })
      .pipe(catchError(this.handleError));
  }

  addAuditNote(id: number, note: string): Observable<AuditNote> {
    return this.http
      .post<AuditNote>(
        `${API_BASE}/forms/${id}/audit-notes`,
        { note },
        { headers: this.authHeaders() }
      )
      .pipe(catchError(this.handleError));
  }

  listExceptions(id: number): Observable<ExceptionReason[]> {
    return this.http
      .get<ExceptionReason[]>(`${API_BASE}/forms/${id}/exceptions`, {
        headers: this.authHeaders(),
      })
      .pipe(catchError(this.handleError));
  }

  resolveException(id: number, exId: number): Observable<ExceptionReason> {
    return this.http
      .patch<ExceptionReason>(
        `${API_BASE}/forms/${id}/exceptions/${exId}/resolve`,
        {},
        { headers: this.authHeaders() }
      )
      .pipe(catchError(this.handleError));
  }

  batchImport(items: BatchImportItem[]): Observable<BatchRecord> {
    return this.http
      .post<BatchRecord>(
        `${API_BASE}/forms/batch`,
        { items },
        { headers: this.authHeaders() }
      )
      .pipe(catchError(this.handleError));
  }

  getBatchDetail(batchId: string): Observable<BatchDetail> {
    return this.http
      .get<BatchDetail>(`${API_BASE}/forms/batch/${batchId}`, {
        headers: this.authHeaders(),
      })
      .pipe(catchError(this.handleError));
  }

  getBatchAuditNotes(batchId: string): Observable<AuditNote[]> {
    return this.http
      .get<AuditNote[]>(`${API_BASE}/forms/batch/${batchId}/audit-notes`, {
        headers: this.authHeaders(),
      })
      .pipe(catchError(this.handleError));
  }

  retryBatchItem(batchId: string, itemId: number, body?: any): Observable<RetryBatchItemResponse> {
    return this.http
      .post<RetryBatchItemResponse>(`${API_BASE}/forms/batch/${batchId}/items/${itemId}/retry`, body || {}, {
        headers: this.authHeaders(),
      })
      .pipe(catchError(this.handleError));
  }
}
