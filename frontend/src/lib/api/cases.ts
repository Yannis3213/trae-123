import { api } from './client';
import type { ClaimCase, CreateCaseRequest, AuditRequest, CaseFilter, BatchResult, User, ProcessRecord, ExceptionReason, Priority } from '$lib/types';

function priorityToLower(priority: string): string {
  return priority.toLowerCase();
}

function priorityToUpper(priority: string): Priority {
  return priority.toUpperCase() as Priority;
}

function convertCasePriority(c: any): ClaimCase {
  if (c && c.priority) {
    c.priority = priorityToUpper(c.priority);
  }
  return c as ClaimCase;
}

export const authApi = {
  login(username: string): Promise<User> {
    return api.post('/api/auth/login', { username });
  },

  logout(): Promise<void> {
    return Promise.resolve();
  },

  getCurrentUser(): Promise<User> {
    return api.get('/api/auth/me');
  }
};

export const caseApi = {
  list(params?: CaseFilter & { page?: number; pageSize?: number }): Promise<{ list: ClaimCase[]; total: number; page: number; pageSize: number }> {
    const queryParams: Record<string, string | undefined> = {};
    if (params?.status) queryParams.status = params.status;
    if (params?.priority) queryParams.priority = priorityToLower(params.priority);
    if (params?.registrar) queryParams.handler = params.registrar;
    if (params?.deadlineFrom) queryParams.deadlineFrom = params.deadlineFrom;
    if (params?.deadlineTo) queryParams.deadlineTo = params.deadlineTo;
    if (params?.page !== undefined) queryParams.page = String(params.page);
    if (params?.pageSize !== undefined) queryParams.pageSize = String(params.pageSize);
    
    return api.get('/api/claims/', queryParams).then((result: any) => {
      result.list = result.list.map(convertCasePriority);
      return result;
    });
  },

  get(id: string): Promise<ClaimCase> {
    return api.get(`/api/claims/${id}`).then(convertCasePriority);
  },

  create(data: CreateCaseRequest): Promise<ClaimCase> {
    const payload = {
      title: data.reportContent?.slice(0, 50) || data.customerName + '的理赔申请',
      customerName: data.customerName,
      insuranceType: data.insuranceType,
      claimAmount: data.claimAmount,
      priority: priorityToLower(data.priority),
      deadline: data.deadline
    };
    return api.post('/api/claims/', payload).then(convertCasePriority);
  },

  submitSupplement(id: string, data: { supplementNote: string; supplementAttachment?: string; version?: number }): Promise<ClaimCase> {
    const payload = {
      supplementNotes: data.supplementNote,
      version: data.version || 1
    };
    return api.put(`/api/claims/${id}/supplement`, payload).then(convertCasePriority);
  },

  audit(id: string, data: AuditRequest & { version?: number }): Promise<ClaimCase> {
    const payload = {
      action: data.passed ? 'approve' : 'return',
      version: data.version || 1,
      remark: data.note,
      payoutAmount: data.payoutAmount
    };
    return api.put(`/api/claims/${id}/audit`, payload).then(convertCasePriority);
  },

  review(id: string, data: { passed: boolean; note?: string; payoutAmount?: number; version?: number }): Promise<ClaimCase> {
    const payload = {
      action: data.passed ? 'archive' : 'return',
      version: data.version || 1,
      remark: data.note,
      payoutAmount: data.payoutAmount
    };
    return api.put(`/api/claims/${id}/review`, payload).then(convertCasePriority);
  },

  getWarningQueue(): Promise<{ normal: ClaimCase[]; approaching: ClaimCase[]; overdue: ClaimCase[] }> {
    return api.get('/api/claims/warning-queue').then((result: any) => {
      if (result.normal) result.normal = result.normal.map(convertCasePriority);
      if (result.approaching) result.approaching = result.approaching.map(convertCasePriority);
      if (result.overdue) result.overdue = result.overdue.map(convertCasePriority);
      return result;
    });
  },

  getQueue(): Promise<ClaimCase[]> {
    return api.get('/api/claims/queue').then((result: any[]) => {
      return result.map(convertCasePriority);
    });
  },

  getStats(): Promise<Record<string, number>> {
    return api.get('/api/claims/stats');
  },

  batchAdvanceOverdue(): Promise<BatchResult[]> {
    return api.post('/api/claims/batch-advance-overdue', {}).then((results: any[]) => {
      return results.map((r: any) => ({
        id: String(r.id),
        caseNo: r.caseNo || '',
        success: r.success,
        message: r.message
      }));
    });
  },

  batchAudit(ids: string[], passed: boolean, note?: string, payoutAmount?: number): Promise<BatchResult[]> {
    const caseIds = ids.map(id => Number(id));
    return api.post('/api/claims/batch-process', {
      caseIds,
      action: passed ? 'approve' : 'return',
      remark: note,
      payoutAmount: payoutAmount
    }).then((result: any) => {
      const failedIds = new Set(result.failedCases.map((fc: any) => String(fc.id)));
      const successResults: BatchResult[] = ids
        .filter(id => !failedIds.has(id))
        .map(id => ({
          id,
          caseNo: '',
          success: true,
          message: passed ? '核验通过' : '已退回'
        }));
      
      const failedResults: BatchResult[] = result.failedCases.map((fc: any) => ({
        id: String(fc.id),
        caseNo: '',
        success: false,
        message: fc.reason
      }));

      return [...successResults, ...failedResults];
    });
  },

  getRecords(id: string): Promise<ProcessRecord[]> {
    return api.get(`/api/claims/${id}/records`);
  },

  getExceptions(id: string): Promise<ExceptionReason[]> {
    return api.get(`/api/claims/${id}/exceptions`);
  },

  addNote(id: string, note: string): Promise<void> {
    return api.post(`/api/claims/${id}/notes`, { note });
  }
};
