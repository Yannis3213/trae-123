import { create } from 'zustand';
import { TestDriveApplication, QueueStats, MonthlyBoardItem, BatchResult } from '../types';
import { applicationApi, queueApi } from '../api/client';

interface ApplicationState {
  applications: TestDriveApplication[];
  selectedApplication: TestDriveApplication | null;
  queueStats: QueueStats | null;
  monthlyBoard: MonthlyBoardItem[];
  loading: boolean;
  error: string | null;
  batchResult: BatchResult | null;
  selectedIds: Set<string>;

  fetchApplications: (queue?: string, status?: string) => Promise<void>;
  fetchApplication: (id: string) => Promise<TestDriveApplication>;
  createApplication: (data: any) => Promise<void>;
  updateStatus: (id: string, data: any) => Promise<void>;
  batchProcess: (data: any) => Promise<BatchResult>;
  rectifyApplication: (id: string, data: any) => Promise<void>;
  addAuditNote: (id: string, data: any) => Promise<void>;
  fetchQueueStats: () => Promise<void>;
  fetchMonthlyBoard: () => Promise<void>;
  setSelectedApplication: (app: TestDriveApplication | null) => void;
  toggleSelected: (id: string) => void;
  clearSelected: () => void;
  selectAll: (ids: string[]) => void;
  clearBatchResult: () => void;
  clearError: () => void;
}

export const useApplicationStore = create<ApplicationState>((set, get) => ({
  applications: [],
  selectedApplication: null,
  queueStats: null,
  monthlyBoard: [],
  loading: false,
  error: null,
  batchResult: null,
  selectedIds: new Set(),

  fetchApplications: async (queue?: string, status?: string) => {
    set({ loading: true, error: null });
    try {
      const data = await applicationApi.list(queue, status);
      set({ applications: data as TestDriveApplication[], loading: false });
    } catch (e: any) {
      set({ error: e.message, loading: false });
    }
  },

  fetchApplication: async (id: string) => {
    set({ loading: true, error: null });
    try {
      const data = await applicationApi.get(id);
      set({ selectedApplication: data as TestDriveApplication, loading: false });
      return data as TestDriveApplication;
    } catch (e: any) {
      set({ error: e.message, loading: false });
      throw e;
    }
  },

  createApplication: async (data: any) => {
    set({ loading: true, error: null });
    try {
      await applicationApi.create(data);
      set({ loading: false });
      await get().fetchApplications();
    } catch (e: any) {
      set({ error: e.message, loading: false });
      throw e;
    }
  },

  updateStatus: async (id: string, data: any) => {
    set({ loading: true, error: null });
    try {
      const updated = await applicationApi.updateStatus(id, data);
      set({ loading: false });
      await Promise.all([
        get().fetchApplications(),
        get().fetchQueueStats(),
        get().fetchMonthlyBoard(),
        get().fetchApplication(id),
      ]);
      return updated;
    } catch (e: any) {
      set({ loading: false });
      await Promise.all([
        get().fetchApplications(),
        get().fetchQueueStats(),
        get().fetchMonthlyBoard(),
      ]);
      set({ error: e.message });
      throw e;
    }
  },

  batchProcess: async (data: any) => {
    set({ loading: true, error: null });
    try {
      const result = await applicationApi.batchProcess(data);
      set({ batchResult: result as BatchResult, loading: false });
      await get().fetchApplications();
      await get().fetchQueueStats();
      return result as BatchResult;
    } catch (e: any) {
      set({ error: e.message, loading: false });
      throw e;
    }
  },

  rectifyApplication: async (id: string, data: any) => {
    set({ loading: true, error: null });
    try {
      await applicationApi.rectify(id, data);
      set({ loading: false });
      await Promise.all([
        get().fetchApplications(),
        get().fetchQueueStats(),
        get().fetchMonthlyBoard(),
        get().fetchApplication(id),
      ]);
    } catch (e: any) {
      set({ error: e.message, loading: false });
      throw e;
    }
  },

  addAuditNote: async (id: string, data: any) => {
    set({ loading: true, error: null });
    try {
      await applicationApi.addNote(id, data);
      set({ loading: false });
      await get().fetchApplication(id);
    } catch (e: any) {
      set({ error: e.message, loading: false });
      throw e;
    }
  },

  fetchQueueStats: async () => {
    try {
      const data = await queueApi.getStats();
      set({ queueStats: data as QueueStats });
    } catch (e: any) {
      console.error('Failed to fetch queue stats:', e);
    }
  },

  fetchMonthlyBoard: async () => {
    try {
      const data = await queueApi.getMonthlyBoard();
      set({ monthlyBoard: data as MonthlyBoardItem[] });
    } catch (e: any) {
      console.error('Failed to fetch monthly board:', e);
    }
  },

  setSelectedApplication: (app: TestDriveApplication | null) => {
    set({ selectedApplication: app });
  },

  toggleSelected: (id: string) => {
    const { selectedIds } = get();
    const newSet = new Set(selectedIds);
    if (newSet.has(id)) {
      newSet.delete(id);
    } else {
      newSet.add(id);
    }
    set({ selectedIds: newSet });
  },

  clearSelected: () => {
    set({ selectedIds: new Set() });
  },

  selectAll: (ids: string[]) => {
    set({ selectedIds: new Set(ids) });
  },

  clearBatchResult: () => {
    set({ batchResult: null });
  },

  clearError: () => {
    set({ error: null });
  },
}));
