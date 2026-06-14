import { create } from 'zustand';
import * as api from '../api/client.js';
import type { LossRecord, LossRecordDetail, WarningItem, BatchResult } from '../../shared/types.js';

interface StoreState {
  user: { id: string; username: string; displayName: string; role: string } | null;
  records: LossRecord[];
  myRecords: LossRecord[];
  currentRecord: LossRecordDetail | null;
  warnings: { normal: WarningItem[]; nearExpiry: WarningItem[]; overdue: WarningItem[] } | null;
  stats: any;
  selectedIds: string[];
  filters: { status?: string; module?: string; keyword?: string; group?: string; queue?: string };
  batchResults: BatchResult[] | null;
  showBatchModal: boolean;
  errorMsg: string | null;
  setUser: (user: any) => void;
  clearUser: () => void;
  setFilters: (f: any) => void;
  fetchRecords: () => Promise<void>;
  fetchRecord: (id: string) => Promise<void>;
  fetchWarnings: () => Promise<void>;
  fetchStats: () => Promise<void>;
  toggleSelectId: (id: string, canSelect?: boolean) => void;
  selectAllMyActionable: () => void;
  clearSelectedIds: () => void;
  setBatchResults: (results: BatchResult[] | null, show: boolean) => void;
  setError: (msg: string | null) => void;
  submitRecord: (id: string, version: number) => Promise<boolean>;
  approveRecord: (id: string, version: number, opinion: string, auditNote: string) => Promise<boolean>;
  rejectRecord: (id: string, version: number, opinion: string, auditNote: string) => Promise<boolean>;
  resubmitRecord: (id: string, version: number) => Promise<boolean>;
  archiveRecord: (id: string, version: number, opinion: string, auditNote: string) => Promise<boolean>;
  supplementRecord: (id: string, fileName: string, fileUrl: string) => Promise<boolean>;
  batchProcess: (action: string) => Promise<void>;
}

export const useStore = create<StoreState>((set, get) => ({
  user: null,
  records: [],
  myRecords: [],
  currentRecord: null,
  warnings: null,
  stats: null,
  selectedIds: [],
  filters: { queue: 'all' },
  batchResults: null,
  showBatchModal: false,
  errorMsg: null,

  setUser: (user) => set({ user }),
  clearUser: () => set({ user: null, records: [], myRecords: [], currentRecord: null }),
  setFilters: (f) => set({ filters: { ...get().filters, ...f } }),
  setError: (msg) => set({ errorMsg: msg }),
  clearSelectedIds: () => set({ selectedIds: [] }),
  setBatchResults: (results, show) => set({ batchResults: results, showBatchModal: show }),

  fetchRecords: async () => {
    const { filters } = get();
    const query = new URLSearchParams();
    Object.entries(filters).forEach(([k, v]) => {
      if (v && v !== 'all') query.append(k, String(v));
    });
    try {
      const records = await api.getRecords(filters);
      const myQuery = new URLSearchParams(query);
      myQuery.set('queue', 'mine');
      const myRecords = await api.getRecords({ ...filters, queue: 'mine' });
      set({ records, myRecords });
    } catch (e: any) {
      set({ errorMsg: e.message || '加载列表失败' });
    }
  },

  fetchRecord: async (id) => {
    try {
      const detail = await api.getRecord(id);
      set({ currentRecord: detail });
    } catch (e: any) {
      set({ errorMsg: e.message || '加载详情失败', currentRecord: null });
    }
  },

  fetchWarnings: async () => {
    try {
      const w = await api.getWarnings();
      set({ warnings: w });
    } catch (e: any) {
      set({ errorMsg: e.message || '加载预警失败' });
    }
  },

  fetchStats: async () => {
    try {
      const raw = await api.getStats();
      set({ stats: raw });
    } catch {}
  },

  toggleSelectId: (id, canSelect = true) => {
    if (!canSelect) return;
    const { selectedIds } = get();
    if (selectedIds.includes(id)) {
      set({ selectedIds: selectedIds.filter(i => i !== id) });
    } else {
      set({ selectedIds: [...selectedIds, id] });
    }
  },

  selectAllMyActionable: () => {
    const { records } = get();
    const actionable = records.filter(r => r.isMyTask && r.canAct && !r.isOverdue).map(r => r.id);
    set({ selectedIds: actionable });
  },

  submitRecord: async (id, version) => {
    try {
      await api.submitRecord(id, version);
      set({ errorMsg: null });
      await get().fetchRecord(id);
      await get().fetchRecords();
      await get().fetchStats();
      return true;
    } catch (e: any) {
      set({ errorMsg: e.message || '提交失败' });
      await get().fetchRecord(id);
      return false;
    }
  },

  approveRecord: async (id, version, opinion, auditNote) => {
    try {
      await api.approveRecord(id, version, opinion, auditNote);
      set({ errorMsg: null });
      await get().fetchRecord(id);
      await get().fetchRecords();
      await get().fetchStats();
      return true;
    } catch (e: any) {
      set({ errorMsg: e.message || '审核失败' });
      await get().fetchRecord(id);
      return false;
    }
  },

  rejectRecord: async (id, version, opinion, auditNote) => {
    try {
      await api.rejectRecord(id, version, opinion, auditNote);
      set({ errorMsg: null });
      await get().fetchRecord(id);
      await get().fetchRecords();
      await get().fetchStats();
      return true;
    } catch (e: any) {
      set({ errorMsg: e.message || '退回失败' });
      await get().fetchRecord(id);
      return false;
    }
  },

  resubmitRecord: async (id, version) => {
    try {
      await api.resubmitRecord(id, version);
      set({ errorMsg: null });
      await get().fetchRecord(id);
      await get().fetchRecords();
      await get().fetchStats();
      return true;
    } catch (e: any) {
      set({ errorMsg: e.message || '重新提交失败' });
      await get().fetchRecord(id);
      return false;
    }
  },

  archiveRecord: async (id, version, opinion, auditNote) => {
    try {
      await api.archiveRecord(id, version, opinion, auditNote);
      set({ errorMsg: null });
      await get().fetchRecord(id);
      await get().fetchRecords();
      await get().fetchStats();
      return true;
    } catch (e: any) {
      set({ errorMsg: e.message || '归档失败' });
      await get().fetchRecord(id);
      return false;
    }
  },

  supplementRecord: async (id, fileName, fileUrl) => {
    try {
      await api.supplementRecord(id, fileName, fileUrl);
      set({ errorMsg: null });
      await get().fetchRecord(id);
      await get().fetchRecords();
      return true;
    } catch (e: any) {
      set({ errorMsg: e.message || '补正失败' });
      await get().fetchRecord(id);
      return false;
    }
  },

  batchProcess: async (action) => {
    const { selectedIds } = get();
    if (selectedIds.length === 0) {
      set({ errorMsg: '请先选择记录' });
      return;
    }
    try {
      const results = await api.batchProcess(selectedIds, action);
      set({ batchResults: results, showBatchModal: true, selectedIds: [], errorMsg: null });
      await get().fetchRecords();
      await get().fetchStats();
    } catch (e: any) {
      set({ errorMsg: e.message || '批量处理失败' });
    }
  },
}));

export default useStore;
