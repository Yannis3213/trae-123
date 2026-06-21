import { create } from 'zustand';
import type { User, KnowledgeOrder, BatchAdvanceResponse, BatchItemResult } from '../types';

interface AppState {
  user: User | null;
  setUser: (u: User | null) => void;

  orderMap: Record<string, KnowledgeOrder>;
  setOrders: (list: KnowledgeOrder[]) => void;
  upsertOrder: (o: KnowledgeOrder) => void;

  lastBatch: BatchAdvanceResponse | null;
  setLastBatch: (b: BatchAdvanceResponse | null) => void;
  batchDetails: BatchItemResult[];

  toast: { type: 'success' | 'error' | 'info'; message: string } | null;
  showToast: (type: 'success' | 'error' | 'info', message: string) => void;
  clearToast: () => void;

  pageTick: number;
  bumpTick: () => void;
}

export const useAppStore = create<AppState>((set, get) => ({
  user: null,
  setUser: (u) => set({ user: u }),

  orderMap: {},
  setOrders: (list) => {
    const m: Record<string, KnowledgeOrder> = { ...get().orderMap };
    list.forEach(o => { m[o.id] = o; });
    set({ orderMap: m });
  },
  upsertOrder: (o) => set({ orderMap: { ...get().orderMap, [o.id]: o } }),

  lastBatch: null,
  setLastBatch: (b) => set({ lastBatch: b, batchDetails: b ? b.results : [] }),
  batchDetails: [],

  toast: null,
  showToast: (type, message) => {
    set({ toast: { type, message } });
    setTimeout(() => get().clearToast(), 3500);
  },
  clearToast: () => set({ toast: null }),

  pageTick: 0,
  bumpTick: () => set({ pageTick: get().pageTick + 1 }),
}));
