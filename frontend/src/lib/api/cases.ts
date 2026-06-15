import { api } from './client';
import type {
  ClaimCase, CreateCaseRequest, CaseFilter, User, ProcessRecord, ExceptionReason,
  AttachmentInput, SupplementCaseRequest, AuditCaseRequest, ReviewCaseRequest,
  BatchProcessRequest, BatchResult, ClaimStats, WarningQueue, BatchProcessResponse
} from '$lib/types';

export const authApi = {
  login(username: string): Promise<User> {
    return api.post('/api/auth/login', { username });
  },

  logout(): Promise<void> {
    return Promise.resolve();
  },

  getUsers(): Promise<User[]> {
    return api.get('/api/users');
  }
};

export const caseApi = {
  list(params?: CaseFilter): Promise<{ list: ClaimCase[]; total: number; page: number; pageSize: number }> {
    const queryParams: Record<string, string | undefined> = {};
    if (params?.status) queryParams.status = params.status;
    if (params?.priority) queryParams.priority = params.priority;
    if (params?.handler) queryParams.handler = params.handler;
    if (params?.deadlineFrom) queryParams.deadlineFrom = params.deadlineFrom;
    if (params?.deadlineTo) queryParams.deadlineTo = params.deadlineTo;
    if (params?.page !== undefined) queryParams.page = String(params.page);
    if (params?.pageSize !== undefined) queryParams.pageSize = String(params.pageSize);

    return api.get('/api/claims/', queryParams);
  },

  get(id: string): Promise<ClaimCase> {
    return api.get(`/api/claims/${id}`);
  },

  create(data: CreateCaseRequest): Promise<ClaimCase> {
    const payload: any = {
      title: data.title,
      customerName: data.customerName,
      insuranceType: data.insuranceType,
      claimAmount: data.claimAmount,
      priority: data.priority,
      deadline: data.deadline,
      reportContent: data.reportContent
    };
    if (data.reportAttachments && data.reportAttachments.length > 0) {
      payload.reportAttachments = data.reportAttachments;
    }
    return api.post('/api/claims/', payload);
  },

  submitSupplement(id: string, data: SupplementCaseRequest): Promise<ClaimCase> {
    return api.put(`/api/claims/${id}/supplement`, data);
  },

  audit(id: string, data: AuditCaseRequest): Promise<ClaimCase> {
    return api.put(`/api/claims/${id}/audit`, data);
  },

  review(id: string, data: ReviewCaseRequest): Promise<ClaimCase> {
    return api.put(`/api/claims/${id}/review`, data);
  },

  getWarningQueue(): Promise<WarningQueue> {
    return api.get('/api/claims/warning-queue');
  },

  getQueue(): Promise<ClaimCase[]> {
    return api.get('/api/claims/queue');
  },

  getStats(): Promise<ClaimStats> {
    return api.get('/api/claims/stats');
  },

  batchAdvanceOverdue(): Promise<BatchProcessResponse> {
    return api.post('/api/claims/batch-advance-overdue', {});
  },

  batchProcess(data: BatchProcessRequest): Promise<BatchProcessResponse> {
    return api.post('/api/claims/batch-process', data);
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
