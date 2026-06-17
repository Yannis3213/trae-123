import { create } from 'zustand';

export type ComplaintStatus = 'pending_submit' | 'submitted' | 'returned' | 'resubmitted' | 'completed';
export type ComplaintStage = 'complaint_acceptance' | 'liability_determination' | 'return_visit_closure';

export interface Attachment {
  id: string;
  complaintId: string;
  fileName: string;
  fileSize: number;
  fileType: string;
  filePath: string;
  uploadedBy: string;
  uploadedAt: string;
}

export interface ProcessRecord {
  id: string;
  complaintId: string;
  operatorId: string;
  operatorName: string;
  operatorRole: string;
  action: string;
  fromStage: string | null;
  toStage: string | null;
  fromStatus: string | null;
  toStatus: string | null;
  comment: string | null;
  createdAt: string;
}

export interface AuditNote {
  id: string;
  complaintId: string;
  authorId: string;
  authorName: string;
  authorRole: string;
  content: string;
  createdAt: string;
}

export interface Complaint {
  id: string;
  complaintNo: string;
  customerName: string;
  customerPhone: string;
  complaintContent: string;
  stage: ComplaintStage;
  status: ComplaintStatus;
  currentHandlerId: string;
  overdue: boolean;
  version: number;
  exceptionReason: string | null;
  responsiblePerson: string | null;
  responsibilityResult: string | null;
  rectificationPlan: string | null;
  visitResult: string | null;
  visitSatisfaction: string | null;
  createdAt: string;
  updatedAt: string;
  currentHandlerName?: string;
  currentHandlerRole?: string;
  attachments?: Attachment[];
  processRecords?: ProcessRecord[];
  auditNotes?: AuditNote[];
}

export interface ComplaintFilters {
  status?: string;
  stage?: string;
  keyword?: string;
  page?: number;
  page_size?: number;
}

interface ComplaintState {
  complaints: Complaint[];
  total: number;
  filters: ComplaintFilters;
  selectedId: string | null;
  detail: Complaint | null;
  loading: boolean;
  detailLoading: boolean;
  setFilters: (filters: Partial<ComplaintFilters>) => void;
  resetFilters: () => void;
  fetchComplaints: (filters?: ComplaintFilters) => Promise<void>;
  fetchComplaintDetail: (id: string) => Promise<void>;
  submitComplaint: (id: string) => Promise<void>;
  returnComplaint: (id: string, reason: string) => Promise<void>;
  correctComplaint: (id: string, data: { complaintContent?: string; customerPhone?: string }) => Promise<void>;
  resubmitComplaint: (id: string) => Promise<void>;
  approveToNextStage: (id: string) => Promise<void>;
  completeComplaint: (id: string) => Promise<void>;
  batchOperation: (ids: string[], action: string) => Promise<void>;
  setSelectedId: (id: string | null) => void;
  updateLiabilityDetermination: (id: string, data: { responsiblePerson: string; responsibilityResult: string; rectificationPlan: string }) => Promise<void>;
  updateReturnVisit: (id: string, data: { visitResult: string; visitSatisfaction: string }) => Promise<void>;
  addAuditNote: (id: string, content: string) => Promise<void>;
  uploadAttachment: (id: string, file: File) => Promise<void>;
}

const defaultFilters: ComplaintFilters = {
  status: '',
  stage: '',
  keyword: '',
  page: 1,
  page_size: 10,
};

function getAuthHeaders(): Record<string, string> {
  const token = localStorage.getItem('token');
  const headers: Record<string, string> = {};
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  return headers;
}

export const useComplaintStore = create<ComplaintState>((set, get) => ({
  complaints: [],
  total: 0,
  filters: { ...defaultFilters },
  selectedId: null,
  detail: null,
  loading: false,
  detailLoading: false,

  setFilters: (filters) => {
    set((state) => ({
      filters: { ...state.filters, ...filters, page: filters.page ?? 1 },
    }));
  },

  resetFilters: () => {
    set({ filters: { ...defaultFilters } });
  },

  fetchComplaints: async (filters) => {
    set({ loading: true });
    try {
      const f = filters || get().filters;
      const params = new URLSearchParams();
      if (f.status) params.set('status', f.status);
      if (f.stage) params.set('stage', f.stage);
      if (f.keyword) params.set('keyword', f.keyword);
      params.set('page', String(f.page || 1));
      params.set('page_size', String(f.page_size || 10));
      const res = await fetch(`/api/complaints?${params.toString()}`, {
        headers: { ...getAuthHeaders() },
      });
      if (!res.ok) throw new Error('获取投诉单列表失败');
      const data = await res.json();
      set({
        complaints: data.items || data,
        total: data.total || 0,
        loading: false,
      });
    } catch (e) {
      set({ loading: false });
      throw e;
    }
  },

  fetchComplaintDetail: async (id) => {
    set({ detailLoading: true });
    try {
      const res = await fetch(`/api/complaints/${id}`, {
        headers: { ...getAuthHeaders() },
      });
      if (!res.ok) throw new Error('获取投诉单详情失败');
      const data = await res.json();
      set({ detail: data, detailLoading: false });
    } catch (e) {
      set({ detailLoading: false });
      throw e;
    }
  },

  submitComplaint: async (id) => {
    const res = await fetch(`/api/complaints/${id}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
      body: JSON.stringify({ action: 'submit' }),
    });
    if (!res.ok) throw new Error('提交失败');
    await get().fetchComplaintDetail(id);
  },

  returnComplaint: async (id, reason) => {
    const res = await fetch(`/api/complaints/${id}/return`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
      body: JSON.stringify({ reason }),
    });
    if (!res.ok) throw new Error('退回失败');
    await get().fetchComplaintDetail(id);
  },

  correctComplaint: async (id, data) => {
    const res = await fetch(`/api/complaints/${id}/correct`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
      body: JSON.stringify(data),
    });
    if (!res.ok) throw new Error('补正失败');
    await get().fetchComplaintDetail(id);
  },

  resubmitComplaint: async (id) => {
    const res = await fetch(`/api/complaints/${id}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
      body: JSON.stringify({ action: 'submit' }),
    });
    if (!res.ok) throw new Error('重新提交失败');
    await get().fetchComplaintDetail(id);
  },

  approveToNextStage: async (id) => {
    const res = await fetch(`/api/complaints/${id}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
      body: JSON.stringify({ action: 'approve' }),
    });
    if (!res.ok) throw new Error('推进失败');
    await get().fetchComplaintDetail(id);
  },

  completeComplaint: async (id) => {
    const res = await fetch(`/api/complaints/${id}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
      body: JSON.stringify({ action: 'complete' }),
    });
    if (!res.ok) throw new Error('销项失败');
    await get().fetchComplaintDetail(id);
  },

  batchOperation: async (ids, action) => {
    const res = await fetch('/api/complaints/batch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
      body: JSON.stringify({ ids, action }),
    });
    if (!res.ok) throw new Error('批量操作失败');
    await get().fetchComplaints();
  },

  updateLiabilityDetermination: async (id, data) => {
    const res = await fetch(`/api/complaints/${id}/liability-determination`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
      body: JSON.stringify(data),
    });
    if (!res.ok) throw new Error('保存责任认定失败');
    await get().fetchComplaintDetail(id);
  },

  updateReturnVisit: async (id, data) => {
    const res = await fetch(`/api/complaints/${id}/return-visit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
      body: JSON.stringify(data),
    });
    if (!res.ok) throw new Error('保存回访信息失败');
    await get().fetchComplaintDetail(id);
  },

  addAuditNote: async (id, content) => {
    const res = await fetch(`/api/complaints/${id}/audit-notes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
      body: JSON.stringify({ content }),
    });
    if (!res.ok) throw new Error('添加备注失败');
    await get().fetchComplaintDetail(id);
  },

  uploadAttachment: async (id, file) => {
    const formData = new FormData();
    formData.append('file', file);
    const res = await fetch(`/api/complaints/${id}/attachments`, {
      method: 'POST',
      headers: { ...getAuthHeaders() },
      body: formData,
    });
    if (!res.ok) throw new Error('上传附件失败');
    await get().fetchComplaintDetail(id);
  },

  setSelectedId: (id) => set({ selectedId: id }),
}));
