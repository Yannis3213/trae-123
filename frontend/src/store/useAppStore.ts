import { create } from 'zustand'
import type { RoleType } from '@/types'

interface AppState {
  currentRole: RoleType
  currentUserId: string
  currentUserName: string
  selectedOrderIds: string[]
  setRole: (role: RoleType) => void
  setSelectedOrderIds: (ids: string[]) => void
  toggleOrderSelection: (id: string) => void
  clearSelection: () => void
}

const roleDefaults: Record<RoleType, { userId: string; name: string }> = {
  inspector: { userId: 'inspector-001', name: '张巡检' },
  engineer: { userId: 'engineer-001', name: '李工程师' },
  manager: { userId: 'manager-001', name: '王负责人' },
}

export const useAppStore = create<AppState>((set) => ({
  currentRole: 'inspector',
  currentUserId: 'inspector-001',
  currentUserName: '张巡检',
  selectedOrderIds: [],
  setRole: (role) =>
    set({
      currentRole: role,
      currentUserId: roleDefaults[role].userId,
      currentUserName: roleDefaults[role].name,
      selectedOrderIds: [],
    }),
  setSelectedOrderIds: (ids) => set({ selectedOrderIds: ids }),
  toggleOrderSelection: (id) =>
    set((state) => ({
      selectedOrderIds: state.selectedOrderIds.includes(id)
        ? state.selectedOrderIds.filter((i) => i !== id)
        : [...state.selectedOrderIds, id],
    })),
  clearSelection: () => set({ selectedOrderIds: [] }),
}))
