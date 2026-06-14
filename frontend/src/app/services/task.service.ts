import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import {
  RenewalTask,
  TaskListParams,
  TaskListResponse,
  TaskStats,
  AuditNote,
  Attachment,
  BatchImport,
  BatchSubmitItem,
  BatchResultItem,
  EvidenceItem,
  ApiResponse,
} from '../interfaces/task.interface';

@Injectable({
  providedIn: 'root',
})
export class TaskService {
  constructor(private http: HttpClient) {}

  getTasks(params?: TaskListParams): Observable<TaskListResponse> {
    let httpParams = new HttpParams();
    if (params) {
      Object.entries(params).forEach(([key, value]) => {
        if (value !== undefined && value !== null && value !== '') {
          httpParams = httpParams.set(key, String(value));
        }
      });
    }
    return this.http
      .get<ApiResponse<TaskListResponse>>('/api/tasks', { params: httpParams })
      .pipe(map((resp) => (resp as ApiResponse<TaskListResponse>).data));
  }

  getTaskStats(): Observable<TaskStats> {
    return this.http
      .get<ApiResponse<TaskStats>>('/api/tasks/stats')
      .pipe(map((resp) => (resp as ApiResponse<TaskStats>).data));
  }

  getTask(id: string): Observable<RenewalTask> {
    return this.http
      .get<ApiResponse<RenewalTask>>(`/api/tasks/${id}`)
      .pipe(map((resp) => (resp as ApiResponse<RenewalTask>).data));
  }

  createTask(task: Partial<RenewalTask>): Observable<RenewalTask> {
    return this.http
      .post<ApiResponse<RenewalTask>>('/api/tasks', task)
      .pipe(map((resp) => (resp as ApiResponse<RenewalTask>).data));
  }

  submitTask(
    id: string,
    body: {
      assigned_to: number;
      version: number;
      remark?: string;
      evidences?: EvidenceItem[];
    }
  ): Observable<RenewalTask> {
    return this.http
      .post<ApiResponse<RenewalTask>>(`/api/tasks/${id}/submit`, body)
      .pipe(map((resp) => (resp as ApiResponse<RenewalTask>).data));
  }

  verifyTask(
    id: string,
    body: {
      version: number;
      decision: 'pass' | 'reject';
      remark?: string;
      exception_type?: string;
      exception_reason?: string;
      evidences?: EvidenceItem[];
    }
  ): Observable<RenewalTask> {
    return this.http
      .put<ApiResponse<RenewalTask>>(`/api/tasks/${id}/verify`, body)
      .pipe(map((resp) => (resp as ApiResponse<RenewalTask>).data));
  }

  archiveTask(
    id: string,
    body: {
      version: number;
      decision: 'approve' | 'reject';
      audit_note: string;
      remark?: string;
      evidences?: EvidenceItem[];
    }
  ): Observable<RenewalTask> {
    return this.http
      .put<ApiResponse<RenewalTask>>(`/api/tasks/${id}/archive`, body)
      .pipe(map((resp) => (resp as ApiResponse<RenewalTask>).data));
  }

  resubmitTask(
    id: string,
    body: {
      version: number;
      remark?: string;
      evidences?: EvidenceItem[];
    }
  ): Observable<RenewalTask> {
    return this.http
      .put<ApiResponse<RenewalTask>>(`/api/tasks/${id}/resubmit`, body)
      .pipe(map((resp) => (resp as ApiResponse<RenewalTask>).data));
  }

  batchProcess(items: BatchSubmitItem[]): Observable<BatchResultItem[]> {
    return this.http
      .post<ApiResponse<BatchResultItem[]>>('/api/tasks/batch', { items })
      .pipe(map((resp) => (resp as ApiResponse<BatchResultItem[]>).data));
  }

  addNote(id: string, content: string): Observable<AuditNote> {
    return this.http
      .post<ApiResponse<AuditNote>>(`/api/tasks/${id}/notes`, { content })
      .pipe(map((resp) => (resp as ApiResponse<AuditNote>).data));
  }

  addAttachment(
    id: string,
    body: {
      file_name: string;
      file_path: string;
      file_type?: string;
      evidence_category: string;
    }
  ): Observable<Attachment> {
    return this.http
      .post<ApiResponse<Attachment>>(`/api/tasks/${id}/attachments`, body)
      .pipe(map((resp) => (resp as ApiResponse<Attachment>).data));
  }

  createBatch(body: {
    batch_no: string;
    source: string;
    file_name?: string;
    total_count?: number;
    difference_detail?: string;
  }): Observable<BatchImport> {
    return this.http
      .post<ApiResponse<BatchImport>>('/api/batches', body)
      .pipe(map((resp) => (resp as ApiResponse<BatchImport>).data));
  }
}
