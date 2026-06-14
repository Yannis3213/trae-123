import { create } from 'zustand';
import type {
  User,
  LossRecord,
  LossRecordDetail,
  WarningItem,
  BatchResult,
} from '../../shared/types';
import * as api from '../api/client';

interface Filters {
  status?: string;
  module?: string;
  keyword?: string;
  group?: string;
}

interface AppState {
  user: User | null;
  records: LossRecord[];
  currentRecord: LossRecordDetail | null;
  warnings: { normal: WarningItem[]; nearExpiry: WarningItem[]; overdue: WarningItem[] } | null;
  stats: Record<string, number> | null;
  selectedIds: string[];
  filters: Filters;
  loading: boolean;
  error: string | null;

  setUser: (user: User) => void;
  clearUser: () => void;
  setRecords: (records: LossRecord[]) => void;
  fetchRecords: (filters?: Filters) => Promise<void>;
  fetchRecord: (id: string) => Promise<void>;
  fetchWarnings: () => Promise<void>;
  fetchStats: () => Promise<void>;
  toggleSelectId: (id: string) => void;
  clearSelectedIds: () => void;
  setFilters: (filters: Filters) => void;

  submitRecord: (id: string, version: number) => Promise<void>;
  approveRecord: (id: string, version: number, opinion: string, auditNote: string) => Promise<void>;
  rejectRecord: (id: string, version: number, opinion: string, auditNote: string) => Promise<void>;
  resubmitRecord: (id: string, version: number) => Promise<void>;
  archiveRecord: (id: string, version: number, opinion: string, auditNote: string) => Promise<void>;
  supplementRecord: (id: string, fileName: string, fileUrl: string) => Promise<void>;
  batchProcess: (ids: string[], action: string) => Promise<BatchResult[]>;
}

const useStore = create<AppState>((set, get) => ({
  user: null,
  records: [],
  currentRecord: null,
  warnings: null,
  stats: null,
  selectedIds: [],
  filters: {},
  loading: false,
  error: null,

  setUser: (user) => set({ user }),
  clearUser: () => set({ user: null, records: [], currentRecord: null, warnings: null, stats: null, selectedIds: [], filters: {} }),
  setRecords: (records) => set({ records }),

  fetchRecords: async (filters?: Filters) => {
    set({ loading: true, error: null });
    try {
      const f = filters ?? get().filters;
      const records = await api.getRecords(f);
      set({ records, loading: false });
    } catch (e: any) {
      set({ error: e.message, loading: false });
    }
  },

  fetchRecord: async (id) => {
    set({ loading: true, error: null });
    try {
      const record = await api.getRecord(id);
      set({ currentRecord: record, loading: false });
    } catch (e: any) {
      set({ error: e.message, loading: false });
    }
  },

  fetchWarnings: async () => {
    set({ loading: true, error: null });
    try {
      const warnings = await api.getWarnings();
      set({ warnings, loading: false });
    } catch (e: any) {
      set({ error: e.message, loading: false });
    }
  },

  fetchStats: async () => {
    try {
      const raw = await api.getStats();
      const stats = (raw as any)?.byStatus || raw;
      set({ stats });
    } catch {
    }
  },

  toggleSelectId: (id) => {
    const ids = get().selectedIds;
    set({
      selectedIds: ids.includes(id) ? ids.filter((i) => i !== id) : [...ids, id],
    });
  },

  clearSelectedIds: () => set({ selectedIds: [] }),

  setFilters: (filters) => {
    set({ filters });
    get().fetchRecords(filters);
  },

  submitRecord: async (id, version) => {
    set({ loading: true, error: null });
    try {
      await api.submitRecord(id, version);
      await get().fetchRecord(id);
      await get().fetchRecords();
    } catch (e: any) {
      set({ error: e.message, loading: false });
      throw e;
    }
  },

  approveRecord: async (id, version, opinion, auditNote) => {
    set({ loading: true, error: null });
    try {
      await api.approveRecord(id, version, opinion, auditNote);
      await get().fetchRecord(id);
      await get().fetchRecords();
    } catch (e: any) {
      set({ error: e.message, loading: false });
      throw e;
    }
  },

  rejectRecord: async (id, version, opinion, auditNote) => {
    set({ loading: true, error: null });
    try {
      await api.rejectRecord(id, version, opinion, auditNote);
      await get().fetchRecord(id);
      await get().fetchRecords();
    } catch (e: any) {
      set({ error: e.message, loading: false });
      throw e;
    }
  },

  resubmitRecord: async (id, version) => {
    set({ loading: true, error: null });
    try {
      await api.resubmitRecord(id, version);
      await get().fetchRecord(id);
      await get().fetchRecords();
    } catch (e: any) {
      set({ error: e.message, loading: false });
      throw e;
    }
  },

  archiveRecord: async (id, version, opinion, auditNote) => {
    set({ loading: true, error: null });
    try {
      await api.archiveRecord(id, version, opinion, auditNote);
      await get().fetchRecord(id);
      await get().fetchRecords();
    } catch (e: any) {
      set({ error: e.message, loading: false });
      throw e;
    }
  },

  supplementRecord: async (id, fileName, fileUrl) => {
    set({ loading: true, error: null });
    try {
      await api.supplementRecord(id, fileName, fileUrl);
      await get().fetchRecord(id);
    } catch (e: any) {
      set({ error: e.message, loading: false });
      throw e;
    }
  },

  batchProcess: async (ids, action) => {
    set({ loading: true, error: null });
    try {
      const results = await api.batchProcess(ids, action);
      await get().fetchRecords();
      set({ loading: false, selectedIds: [] });
      return results;
    } catch (e: any) {
      set({ error: e.message, loading: false });
      throw e;
    }
  },
}));

export default useStore;
