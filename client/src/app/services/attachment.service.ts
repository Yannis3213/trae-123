import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { ApiResponse, Attachment } from '../models';

@Injectable({ providedIn: 'root' })
export class AttachmentService {
  constructor(private http: HttpClient) {}

  upload(orderId: number, file: File, stage: string = 'attachment'): Observable<ApiResponse<Attachment>> {
    const fd = new FormData();
    fd.append('file', file);
    fd.append('stage', stage);
    return this.http.post<ApiResponse<Attachment>>(`/api/attachments/upload/${orderId}`, fd);
  }

  listByOrder(orderId: number): Observable<ApiResponse<Attachment[]>> {
    return this.http.get<ApiResponse<Attachment[]>>(`/api/attachments/${orderId}`);
  }

  downloadUrl(id: number): string {
    return `/api/attachments/download/${id}`;
  }

  remove(id: number): Observable<ApiResponse<null>> {
    return this.http.delete<ApiResponse<null>>(`/api/attachments/${id}`);
  }
}
