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

  create(data: Partial<ServiceOrder>): Promise<ServiceOrder> {
    return apiClient.post<ServiceOrder>('/orders', data);
  },

  update(id: number, data: Partial<ServiceOrder>): Promise<ServiceOrder> {
    return apiClient.put<ServiceOrder>(`/orders/${id}`, data);
  },

  submit(id: number, remark?: string): Promise<ServiceOrder> {
    return apiClient.post<ServiceOrder>(`/orders/${id}/submit`, { remark });
  },

  verifyPass(id: number, remark?: string): Promise<ServiceOrder> {
    return apiClient.post<ServiceOrder>(`/orders/${id}/verify-pass`, { remark });
  },

  verifyReject(id: number, rejectReason: string, remark?: string): Promise<ServiceOrder> {
    return apiClient.post<ServiceOrder>(`/orders/${id}/verify-reject`, {
      reject_reason: rejectReason,
      remark,
    });
  },

  approvePass(id: number, remark?: string): Promise<ServiceOrder> {
    return apiClient.post<ServiceOrder>(`/orders/${id}/approve-pass`, { remark });
  },

  approveReject(id: number, rejectReason: string, remark?: string): Promise<ServiceOrder> {
    return apiClient.post<ServiceOrder>(`/orders/${id}/approve-reject`, {
      reject_reason: rejectReason,
      remark,
    });
  },

  correct(id: number, correctContent: string, remark?: string): Promise<ServiceOrder> {
    return apiClient.post<ServiceOrder>(`/orders/${id}/correct`, {
      correct_content: correctContent,
      remark,
    });
  },

  batchAction(ids: number[], action: string, remark?: string): Promise<{
    success_count: number;
    fail_count: number;
    failures: { id: number; reason: string }[];
  }> {
    return apiClient.post('/orders/batch-action', { ids, action, remark });
  },

  getAttachments(id: number): Promise<Attachment[]> {
    return apiClient.get<Attachment[]>(`/orders/${id}/attachments`);
  },

  uploadAttachment(id: number, file: File, type: string): Promise<Attachment> {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('type', type);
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

  addAuditNote(id: number, content: string): Promise<AuditNote> {
    return apiClient.post<AuditNote>(`/orders/${id}/audit-notes`, { content });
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

  getBatchDetail(batchNo: string): Promise<{
    batch_info: OfflineLedger;
    orders: ServiceOrder[];
    diffs: { order_no: string; field_name: string; old_value: string; new_value: string }[];
    duplicates: { order_no: string; duplicate_reason: string }[];
  }> {
    return apiClient.get(`/ledger/${batchNo}`);
  },
};
