import { create } from 'zustand';
import {
  declarationApi,
  attachmentApi,
  auditApi,
  statsApi,
  type Declaration,
  type BatchItem,
  type BatchResult,
  type Stats,
  type AuditData,
  type AuditNote,
} from '@/lib/api';

interface Toast {
  id: number;
  type: 'success' | 'error';
  message: string;
}

type Scope = 'my' | 'all';

interface DeclarationState {
  list: Declaration[];
  currentDetail: Declaration | null;
  auditData: AuditData | null;
  stats: Stats | null;
  scope: Scope;
  filters: {
    status: string;
    overdue: string;
    keyword: string;
  };
  loading: boolean;
  detailLoading: boolean;
  toasts: Toast[];
  addToast: (type: 'success' | 'error', message: string) => void;
  removeToast: (id: number) => void;
  setScope: (scope: Scope) => void;
  setFilters: (filters: Partial<DeclarationState['filters']>) => void;
  fetchList: () => Promise<void>;
  fetchDetail: (id: number) => Promise<void>;
  createDeclaration: (data: { serial_no: string; title: string; type: string; deadline: string; required_attachments?: string[] }) => Promise<Declaration>;
  changeStatus: (id: number, data: { toStatus: string; version: number; remark?: string; reason?: string }) => Promise<void>;
  batchProcess: (items: BatchItem[]) => Promise<BatchResult[]>;
  batchOverdue: (items: { declarationId: number; version: number; toStatus: string }[]) => Promise<BatchResult[]>;
  addAttachment: (data: { declaration_id: number; file_name: string; file_type: string; file_size: number; category: string }) => Promise<void>;
  deleteAttachment: (id: number) => Promise<void>;
  fetchAudit: (declarationId: number) => Promise<void>;
  addAuditNote: (declarationId: string, content: string) => Promise<void>;
  fetchStats: () => Promise<void>;
}

let toastId = 0;

export const useDeclarationStore = create<DeclarationState>((set, get) => ({
  list: [],
  currentDetail: null,
  auditData: null,
  stats: null,
  scope: 'my',
  filters: { status: '', overdue: '', keyword: '' },
  loading: false,
  detailLoading: false,
  toasts: [],

  addToast: (type, message) => {
    const id = ++toastId;
    set((s) => ({ toasts: [...s.toasts, { id, type, message }] }));
    setTimeout(() => get().removeToast(id), 3000);
  },

  removeToast: (id) => {
    set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
  },

  setScope: (scope) => {
    set({ scope });
  },

  setFilters: (filters) => {
    set((s) => ({ filters: { ...s.filters, ...filters } }));
  },

  fetchList: async () => {
    set({ loading: true });
    try {
      const { filters, scope } = get();
      const list = await declarationApi.list({
        status: filters.status || undefined,
        overdue: filters.overdue || undefined,
        keyword: filters.keyword || undefined,
        scope: scope,
      });
      set({ list, loading: false });
    } catch {
      set({ loading: false });
      get().addToast('error', '获取申报单列表失败');
    }
  },

  fetchDetail: async (id) => {
    set({ detailLoading: true });
    try {
      const currentDetail = await declarationApi.detail(id);
      set({ currentDetail, detailLoading: false });
    } catch {
      set({ detailLoading: false });
      get().addToast('error', '获取申报单详情失败');
    }
  },

  createDeclaration: async (data) => {
    const decl = await declarationApi.create(data);
    get().addToast('success', '申报单创建成功');
    // 刷新列表 + 统计，让新申报单立即出现在登记 tab
    await Promise.all([get().fetchList(), get().fetchStats()]);
    return decl;
  },

  changeStatus: async (id, data) => {
    await declarationApi.changeStatus(id, data);
    get().addToast('success', '状态变更成功');
    // 并行刷新详情和列表，保证队列、详情、批量结果都显示最新数据
    await Promise.all([
      get().fetchDetail(id),
      get().fetchList(),
      get().fetchStats(),
    ]);
  },

  batchProcess: async (items) => {
    const results = await declarationApi.batch(items as any);
    return results;
  },

  batchOverdue: async (items) => {
    const results = await declarationApi.batchOverdue(items);
    return results;
  },

  addAttachment: async (data) => {
    await attachmentApi.create(data);
    get().addToast('success', '附件添加成功');
    await get().fetchDetail(data.declaration_id);
  },

  deleteAttachment: async (id) => {
    await attachmentApi.delete(id);
    get().addToast('success', '附件删除成功');
    const detail = get().currentDetail;
    if (detail) {
      await get().fetchDetail(detail.id);
    }
  },

  fetchAudit: async (declarationId) => {
    try {
      const auditData = await auditApi.get(declarationId);
      set({ auditData });
    } catch {
      get().addToast('error', '获取审计记录失败');
    }
  },

  addAuditNote: async (declarationId, content) => {
    try {
      await auditApi.addNote(declarationId, content);
      get().addToast('success', '备注添加成功');
      const detail = get().currentDetail;
      if (detail) {
        await get().fetchDetail(detail.id as any);
      }
    } catch {
      get().addToast('error', '添加备注失败');
    }
  },

  fetchStats: async () => {
    try {
      const stats = await statsApi.get();
      set({ stats });
    } catch {
      get().addToast('error', '获取统计数据失败');
    }
  },
}));
