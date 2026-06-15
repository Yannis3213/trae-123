import { create } from "zustand";
import type { UserInfo, UserRole, PermissionInfoResponse } from "./types";
import { authApi, receivablesApi, setToken, clearToken } from "./api";

interface AuthState {
  user: UserInfo | null;
  isLoading: boolean;
  error: string | null;
  login: (username: string, password: string) => Promise<void>;
  logout: () => void;
  fetchCurrentUser: () => Promise<void>;
  getRole: () => UserRole | null;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  isLoading: false,
  error: null,

  login: async (username: string, password: string) => {
    set({ isLoading: true, error: null });
    try {
      const response = await authApi.login({ username, password });
      setToken(response.token);
      set({ user: response.user as UserInfo, isLoading: false });
      usePermissionStore.getState().fetchPermissions();
    } catch (error) {
      set({
        error: error instanceof Error ? error.message : "登录失败",
        isLoading: false,
      });
      throw error;
    }
  },

  logout: () => {
    clearToken();
    set({ user: null });
    usePermissionStore.getState().clearPermissions();
  },

  fetchCurrentUser: async () => {
    set({ isLoading: true });
    try {
      const user = await authApi.getCurrentUser();
      set({ user: user as UserInfo, isLoading: false });
      usePermissionStore.getState().fetchPermissions();
    } catch (error) {
      clearToken();
      set({ user: null, isLoading: false });
      usePermissionStore.getState().clearPermissions();
    }
  },

  getRole: () => {
    return get().user?.role || null;
  },
}));

interface PermissionState {
  permissions: PermissionInfoResponse | null;
  isLoading: boolean;
  fetchPermissions: () => Promise<void>;
  clearPermissions: () => void;
}

export const usePermissionStore = create<PermissionState>((set) => ({
  permissions: null,
  isLoading: false,

  fetchPermissions: async () => {
    set({ isLoading: true });
    try {
      const permissions = await receivablesApi.getPermissions();
      set({ permissions, isLoading: false });
    } catch (error) {
      set({ permissions: null, isLoading: false });
    }
  },

  clearPermissions: () => {
    set({ permissions: null, isLoading: false });
  },
}));

interface UiState {
  sidebarOpen: boolean;
  toggleSidebar: () => void;
}

export const useUiStore = create<UiState>((set) => ({
  sidebarOpen: true,
  toggleSidebar: () =>
    set((state) => ({ sidebarOpen: !state.sidebarOpen })),
}));

export type ViewType = "receivable" | "registration" | "verification";

interface ReceivableFilterState {
  status: string;
  keyword: string;
  receivable_type: string;
  customer_name: string;
  setStatus: (status: string) => void;
  setKeyword: (keyword: string) => void;
  setReceivableType: (type: string) => void;
  setCustomerName: (name: string) => void;
  setFilters: (filters: Partial<ReceivableFilterState>) => void;
  resetFilters: () => void;
}

export const useReceivableFilterStore = create<ReceivableFilterState>((set) => ({
  status: "",
  keyword: "",
  receivable_type: "",
  customer_name: "",
  setStatus: (status) => set({ status }),
  setKeyword: (keyword) => set({ keyword }),
  setReceivableType: (receivable_type) => set({ receivable_type }),
  setCustomerName: (customer_name) => set({ customer_name }),
  setFilters: (filters) => set(filters),
  resetFilters: () =>
    set({
      status: "",
      keyword: "",
      receivable_type: "",
      customer_name: "",
    }),
}));

interface ReceivableSelectionState {
  selectedIds: string[];
  setSelectedIds: (ids: string[]) => void;
  toggleSelection: (id: string) => void;
  clearSelection: () => void;
  toggleAll: (ids: string[]) => void;
}

export const useReceivableSelectionStore = create<ReceivableSelectionState>((set, get) => ({
  selectedIds: [],
  setSelectedIds: (ids) => set({ selectedIds: ids }),
  toggleSelection: (id) => {
    const { selectedIds } = get();
    if (selectedIds.includes(id)) {
      set({ selectedIds: selectedIds.filter((i) => i !== id) });
    } else {
      set({ selectedIds: [...selectedIds, id] });
    }
  },
  clearSelection: () => set({ selectedIds: [] }),
  toggleAll: (ids) => {
    const { selectedIds } = get();
    const allSelected = ids.length > 0 && ids.every((id) => selectedIds.includes(id));
    if (allSelected) {
      set({ selectedIds: selectedIds.filter((id) => !ids.includes(id)) });
    } else {
      const newSelected = [...new Set([...selectedIds, ...ids])];
      set({ selectedIds: newSelected });
    }
  },
}));
