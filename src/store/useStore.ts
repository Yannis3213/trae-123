import { create } from 'zustand';
import * as api from '../api/client.js';
import type { LossRecord, LossRecordDetail, WarningItem, BatchResult } from '../../shared/types.js';

interface StoreState {
  user: { id: string; username: string; displayName: string; role: string } | null;
  records: LossRecord[];
  myRecordsCount: number;
  currentRecord: LossRecordDetail | null;
  warnings: { normal: WarningItem[]; nearExpiry: WarningItem[]; overdue: WarningItem[] } | null;
  myWarnings: { normal: WarningItem[]; nearExpiry: WarningItem[]; overdue: WarningItem[] } | null;
  stats: any;
  selectedIds: string[];
  filters: { status?: string; module?: string; keyword?: string; group?: string; queue?: string };
  batchResults: BatchResult[] | null;
  showBatchModal: boolean;
  errorMsg: string | null;
  loading: boolean;
  setUser: (user: any) => void;
  clearUser: () => void;
  setFilters: (f: any) => void;
  refreshAll: () => Promise<void>;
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
  myRecordsCount: 0,
  currentRecord: null,
  warnings: null,
  myWarnings: null,
  stats: null,
  selectedIds: [],
  filters: { queue: 'all' },
  batchResults: null,
  showBatchModal: false,
  errorMsg: null,
  loading: false,

  setUser: (user) => set({ user }),
  clearUser: () => set({ user: null, records: [], myRecordsCount: 0, currentRecord: null, warnings: null, myWarnings: null, stats: null }),
  setFilters: (f) => {
    const newFilters = { ...get().filters, ...f };
    if (newFilters.queue !== get().filters.queue) {
      set({ selectedIds: [] });
    }
    set({ filters: newFilters });
  },
  setError: (msg) => set({ errorMsg: msg }),
  clearSelectedIds: () => set({ selectedIds: [] }),
  setBatchResults: (results, show) => set({ batchResults: results, showBatchModal: show }),

  refreshAll: async () => {
    set({ loading: true });
    try {
      const { filters } = get();
      const [records, myRecords, stats, warnings, myWarnings] = await Promise.all([
        api.getRecords(filters),
        api.getRecords({ ...filters, queue: 'mine' }),
        api.getStats(filters.queue === 'mine' ? 'mine' : 'all'),
        api.getWarnings('all'),
        api.getWarnings('mine'),
      ]);
      set({
        records,
        myRecordsCount: myRecords.length,
        stats,
        warnings,
        myWarnings,
        loading: false,
      });
    } catch (e: any) {
      set({ loading: false, errorMsg: e.message || '刷新失败' });
    }
  },

  fetchRecords: async () => {
    set({ loading: true });
    try {
      const { filters } = get();
      const [records, myRecords] = await Promise.all([
        api.getRecords(filters),
        api.getRecords({ ...filters, queue: 'mine' }),
      ]);
      set({ records, myRecordsCount: myRecords.length, loading: false });
    } catch (e: any) {
      set({ loading: false, errorMsg: e.message || '加载列表失败' });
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
      const [warnings, myWarnings] = await Promise.all([
        api.getWarnings('all'),
        api.getWarnings('mine'),
      ]);
      set({ warnings, myWarnings });
    } catch (e: any) {
      set({ errorMsg: e.message || '加载预警失败' });
    }
  },

  fetchStats: async () => {
    try {
      const { filters } = get();
      const raw = await api.getStats(filters.queue === 'mine' ? 'mine' : 'all');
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
      await Promise.all([
        get().fetchRecord(id),
        get().refreshAll(),
      ]);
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
      await Promise.all([
        get().fetchRecord(id),
        get().refreshAll(),
      ]);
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
      await Promise.all([
        get().fetchRecord(id),
        get().refreshAll(),
      ]);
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
      await Promise.all([
        get().fetchRecord(id),
        get().refreshAll(),
      ]);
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
      await Promise.all([
        get().fetchRecord(id),
        get().refreshAll(),
      ]);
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
      await Promise.all([
        get().fetchRecord(id),
        get().refreshAll(),
      ]);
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
      await get().refreshAll();
    } catch (e: any) {
      set({ errorMsg: e.message || '批量处理失败' });
    }
  },
}));

export default useStore;
