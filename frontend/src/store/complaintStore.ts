import { create } from 'zustand';
import type { Complaint, ComplaintStatus } from '@/lib/types';

interface ComplaintFilters {
  status: ComplaintStatus | '';
  date_from: string;
  date_to: string;
  batch_no: string;
}

interface ComplaintState {
  complaints: Complaint[];
  total: number;
  page: number;
  pageSize: number;
  filters: ComplaintFilters;
  selectedComplaint: Complaint | null;
  setComplaints: (complaints: Complaint[], total: number) => void;
  setPage: (page: number) => void;
  setFilters: (filters: Partial<ComplaintFilters>) => void;
  resetFilters: () => void;
  setSelectedComplaint: (complaint: Complaint | null) => void;
}

const defaultFilters: ComplaintFilters = {
  status: '',
  date_from: '',
  date_to: '',
  batch_no: '',
};

export const complaintStore = create<ComplaintState>()((set) => ({
  complaints: [],
  total: 0,
  page: 1,
  pageSize: 10,
  filters: { ...defaultFilters },
  selectedComplaint: null,
  setComplaints: (complaints, total) => set({ complaints, total }),
  setPage: (page) => set({ page }),
  setFilters: (filters) =>
    set((state) => ({ filters: { ...state.filters, ...filters }, page: 1 })),
  resetFilters: () => set({ filters: { ...defaultFilters }, page: 1 }),
  setSelectedComplaint: (complaint) => set({ selectedComplaint: complaint }),
}));
