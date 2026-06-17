import { apiClient } from './api-client';
import type {
  ServiceOrder,
  ServiceOrderDetail,
  PaginatedResponse,
  Attachment,
  ProcessRecord,
  AuditNote,
  BatchImportResult,
  OfflineLedger,
  BatchDetailResponse,
} from '../types';

export interface OrderListParams {
  status?: string;
  search?: string;
  page?: number;
  page_size?: number;
}

export const orderApi = {
  getList(params: OrderListParams = {}): Promise<PaginatedResponse<ServiceOrder>> {
    const query = new URLSearchParams();
    if (params.status) query.set('status', params.status);
    if (params.search) query.set('search', params.search);
    if (params.page) query.set('page', String(params.page));
    if (params.page_size) query.set('page_size', String(params.page_size));
    const queryStr = query.toString();
    return apiClient.get<PaginatedResponse<ServiceOrder>>(
      `/orders${queryStr ? `?${queryStr}` : ''}`
    );
  },

  getDetail(id: number): Promise<ServiceOrderDetail> {
    return apiClient.get<ServiceOrderDetail>(`/orders/${id}`);
  },

  create(data: Partial<ServiceOrder>, operator?: string, operatorRole?: string): Promise<ServiceOrder> {
    return apiClient.post<ServiceOrder>('/orders', { ...data, operator, operator_role: operatorRole });
  },

  update(id: number, data: Partial<ServiceOrder>, operator?: string, operatorRole?: string): Promise<ServiceOrder> {
    return apiClient.put<ServiceOrder>(`/orders/${id}`, { ...data, operator, operator_role: operatorRole });
  },

  submit(id: number, remark?: string, operator?: string, operatorRole?: string): Promise<ServiceOrder> {
    return apiClient.post<ServiceOrder>(`/orders/${id}/submit`, { remark, operator, operator_role: operatorRole });
  },

  verifyPass(id: number, remark?: string, operator?: string, operatorRole?: string): Promise<ServiceOrder> {
    return apiClient.post<ServiceOrder>(`/orders/${id}/verify-pass`, { remark, operator, operator_role: operatorRole });
  },

  verifyReject(id: number, rejectReason: string, remark?: string, operator?: string, operatorRole?: string): Promise<ServiceOrder> {
    return apiClient.post<ServiceOrder>(`/orders/${id}/verify-reject`, {
      reject_reason: rejectReason,
      remark,
      operator,
      operator_role: operatorRole,
    });
  },

  approvePass(id: number, remark?: string, operator?: string, operatorRole?: string): Promise<ServiceOrder> {
    return apiClient.post<ServiceOrder>(`/orders/${id}/approve-pass`, { remark, operator, operator_role: operatorRole });
  },

  approveReject(id: number, rejectReason: string, remark?: string, operator?: string, operatorRole?: string): Promise<ServiceOrder> {
    return apiClient.post<ServiceOrder>(`/orders/${id}/approve-reject`, {
      reject_reason: rejectReason,
      remark,
      operator,
      operator_role: operatorRole,
    });
  },

  correct(id: number, correctContent: string, remark?: string, operator?: string, operatorRole?: string): Promise<ServiceOrder> {
    return apiClient.post<ServiceOrder>(`/orders/${id}/correct`, {
      correct_content: correctContent,
      remark,
      operator,
      operator_role: operatorRole,
    });
  },

  batchAction(ids: number[], action: string, remark?: string, operator?: string, operatorRole?: string): Promise<{
    success_count: number;
    fail_count: number;
    failures: { id: number; reason: string }[];
  }> {
    return apiClient.post('/orders/batch-action', { ids, action, remark, operator, operator_role: operatorRole });
  },

  getAttachments(id: number): Promise<Attachment[]> {
    return apiClient.get<Attachment[]>(`/orders/${id}/attachments`);
  },

  uploadAttachment(id: number, file: File, type: string, operator?: string, operatorRole?: string, remark?: string): Promise<Attachment> {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('type_', type);
    if (operator) formData.append('operator', operator);
    if (operatorRole) formData.append('operator_role', operatorRole);
    if (remark) formData.append('remark', remark);
    return apiClient.upload<Attachment>(`/orders/${id}/attachments`, formData);
  },

  deleteAttachment(id: number): Promise<{ success: boolean }> {
    return apiClient.delete<{ success: boolean }>(`/attachments/${id}`);
  },

  getRecords(id: number): Promise<ProcessRecord[]> {
    return apiClient.get<ProcessRecord[]>(`/orders/${id}/records`);
  },

  getAuditNotes(id: number): Promise<AuditNote[]> {
    return apiClient.get<AuditNote[]>(`/orders/${id}/audit-notes`);
  },

  addAuditNote(id: number, content: string, operator?: string, operatorRole?: string): Promise<AuditNote> {
    return apiClient.post<AuditNote>(`/orders/${id}/audit-notes`, { content, operator, operator_role: operatorRole });
  },
};

export const importApi = {
  batchImport(file: File, source: string, batchNo?: string): Promise<BatchImportResult> {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('source', source);
    if (batchNo) formData.append('batch_no', batchNo);
    return apiClient.upload<BatchImportResult>('/import/batch', formData);
  },
};

export const ledgerApi = {
  getList(params: { page?: number; page_size?: number; batch_no?: string; source?: string } = {}): Promise<PaginatedResponse<OfflineLedger>> {
    const query = new URLSearchParams();
    if (params.page) query.set('page', String(params.page));
    if (params.page_size) query.set('page_size', String(params.page_size));
    if (params.batch_no) query.set('batch_no', params.batch_no);
    if (params.source) query.set('source', params.source);
    const queryStr = query.toString();
    return apiClient.get<PaginatedResponse<OfflineLedger>>(
      `/ledger${queryStr ? `?${queryStr}` : ''}`
    );
  },

  getBatchDetail(batchNo: string): Promise<BatchDetailResponse> {
    return apiClient.get(`/ledger/${batchNo}`);
  },
};
