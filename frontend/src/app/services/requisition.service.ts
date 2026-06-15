import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, forkJoin, map, of } from 'rxjs';
import {
  Requisition,
  RequisitionQuery,
  RequisitionListResponse,
  Statistics,
  BatchOperationResult,
  FeedStockInEvidence,
  BatchRequisitionEvidence,
  ConsumptionCheckEvidence,
  OperationTrace,
  ExceptionLog
} from '../models/requisition.model';

@Injectable({ providedIn: 'root' })
export class RequisitionService {
  private apiBase = '/api/requisitions';

  constructor(private http: HttpClient) {}

  getStatistics(): Observable<Statistics> {
    return this.http.get<{ code: number; message: string; data: Statistics }>(`${this.apiBase}/stats/summary`).pipe(
      map(res => res.data)
    );
  }

  getList(query: RequisitionQuery): Observable<RequisitionListResponse> {
    let params = new HttpParams()
      .set('page', query.page.toString())
      .set('pageSize', query.pageSize.toString());

    if (query.pendingArchive) {
      params = params.set('pendingArchive', 'true');
    } else if (query.status) {
      params = params.set('status', query.status);
    }
    if (query.warningLevel) {
      params = params.set('warningLevel', query.warningLevel);
    }
    if (query.responsiblePerson) {
      params = params.set('responsiblePerson', query.responsiblePerson);
    }
    if (query.keyword) {
      params = params.set('keyword', query.keyword);
    }

    return this.http.get<{ code: number; message: string; data: RequisitionListResponse }>(this.apiBase, { params }).pipe(
      map(res => res.data)
    );
  }

  getById(id: number): Observable<Requisition> {
    return this.http.get<{ code: number; message: string; data: Requisition }>(`${this.apiBase}/${id}`).pipe(
      map(res => res.data)
    );
  }

  getTraces(id: number): Observable<OperationTrace[]> {
    return this.http.get<{ code: number; message: string; data: OperationTrace[] }>(`${this.apiBase}/${id}/traces`).pipe(
      map(res => res.data)
    );
  }

  getExceptions(id: number): Observable<ExceptionLog[]> {
    return this.http.get<{ code: number; message: string; data: ExceptionLog[] }>(`${this.apiBase}/${id}/exceptions`).pipe(
      map(res => res.data)
    );
  }

  saveStockIn(id: number, data: Partial<FeedStockInEvidence>): Observable<FeedStockInEvidence> {
    return this.http.post<{ code: number; message: string; data: FeedStockInEvidence }>(`${this.apiBase}/${id}/stock-in`, data).pipe(
      map(res => res.data)
    );
  }

  saveBatchRequisition(id: number, data: Partial<BatchRequisitionEvidence>): Observable<BatchRequisitionEvidence> {
    return this.http.post<{ code: number; message: string; data: BatchRequisitionEvidence }>(`${this.apiBase}/${id}/batch-requisition`, data).pipe(
      map(res => res.data)
    );
  }

  saveConsumptionCheck(id: number, data: Partial<ConsumptionCheckEvidence>): Observable<ConsumptionCheckEvidence> {
    return this.http.post<{ code: number; message: string; data: ConsumptionCheckEvidence }>(`${this.apiBase}/${id}/consumption-check`, data).pipe(
      map(res => res.data)
    );
  }

  verify(id: number, passed: boolean, remark?: string): Observable<Requisition> {
    return this.http.post<{ code: number; message: string; data: Requisition }>(`${this.apiBase}/${id}/verify`, { passed, remark }).pipe(
      map(res => res.data)
    );
  }

  archive(id: number, remark?: string): Observable<Requisition> {
    return this.http.post<{ code: number; message: string; data: Requisition }>(`${this.apiBase}/${id}/archive`, { remark }).pipe(
      map(res => res.data)
    );
  }

  batchVerify(ids: number[], remark?: string): Observable<BatchOperationResult> {
    return this.http.post<{ code: number; message: string; data: BatchOperationResult }>(`${this.apiBase}/batch-verify`, { ids, remark }).pipe(
      map(res => res.data)
    );
  }

  batchArchive(ids: number[], remark?: string): Observable<BatchOperationResult> {
    return this.http.post<{ code: number; message: string; data: BatchOperationResult }>(`${this.apiBase}/batch-archive`, { ids, remark }).pipe(
      map(res => res.data)
    );
  }

  updateWarehouseEvidence(requisitionId: number, data: Partial<FeedStockInEvidence>): Observable<FeedStockInEvidence> {
    return this.saveStockIn(requisitionId, data);
  }

  updateRequisitionEvidence(requisitionId: number, data: Partial<BatchRequisitionEvidence>): Observable<BatchRequisitionEvidence> {
    return this.saveBatchRequisition(requisitionId, data);
  }

  updateVerificationEvidence(requisitionId: number, data: Partial<ConsumptionCheckEvidence>): Observable<ConsumptionCheckEvidence> {
    return this.saveConsumptionCheck(requisitionId, data);
  }

  checkEvidenceCompleteness(id: number): Observable<{ complete: boolean; missing: string[] }> {
    return this.getById(id).pipe(
      map(requisition => {
        const missing: string[] = [];
        if (!requisition.feedStockIn?.hasEvidence) {
          missing.push('饲料入库证据');
        }
        if (!requisition.batchRequisition?.hasEvidence) {
          missing.push('批次领用证据');
        }
        if (!requisition.consumptionCheck?.hasEvidence) {
          missing.push('消耗核对证据');
        }
        return { complete: missing.length === 0, missing };
      })
    );
  }

  getAllResponsiblePersons(): Observable<string[]> {
    const query: RequisitionQuery = { page: 1, pageSize: 100 };
    return this.getList(query).pipe(
      map(response => {
        const persons = [...new Set(response.list.map(r => r.responsiblePerson))];
        return persons;
      })
    );
  }
}
