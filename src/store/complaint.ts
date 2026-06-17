import { create } from 'zustand';

interface Complaint {
  id: number;
  complaint_no: string;
  tourist_name: string;
  tourist_phone: string | null;
  scenic_spot: string;
  complaint_type: string;
  complaint_content: string;
  status: string;
  priority: string;
  assigned_to: number | null;
  assigned_name: string | null;
  created_by: number;
  creator_name: string;
  version: number;
  created_at: string;
  updated_at: string;
  processing_records?: any[];
  attachments?: any[];
  audit_notes?: any[];
  exception_reasons: string[];
}

interface ComplaintState {
  complaints: Complaint[];
  total: number;
  page: number;
  pageSize: number;
  loading: boolean;
  currentComplaint: Complaint | null;
  setComplaints: (data: Complaint[], total: number, page: number, pageSize: number) => void;
  setCurrentComplaint: (complaint: Complaint | null) => void;
  setLoading: (loading: boolean) => void;
}

export const useComplaintStore = create<ComplaintState>((set) => ({
  complaints: [],
  total: 0,
  page: 1,
  pageSize: 20,
  loading: false,
  currentComplaint: null,
  setComplaints: (data, total, page, pageSize) => set({ complaints: data, total, page, pageSize }),
  setCurrentComplaint: (complaint) => set({ currentComplaint: complaint }),
  setLoading: (loading) => set({ loading }),
}));
