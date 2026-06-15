import { create } from 'zustand';
import * as api from './api';

const useStore = create((set, get) => ({
  currentUser: null,
  applications: [],
  selectedApp: null,
  alerts: { normal: 0, warning: 0, overdue: 0 },
  stats: {},
  filters: { status: '', search: '', alertType: '' },
  batchResults: null,

  login: async (username, password) => {
    const data = await api.login(username, password);
    localStorage.setItem('token', data.token);
    set({ currentUser: data.user });
  },

  logout: () => {
    localStorage.removeItem('token');
    set({ currentUser: null, applications: [], selectedApp: null, alerts: { normal: 0, warning: 0, overdue: 0 }, stats: {}, batchResults: null });
  },

  fetchApplications: async () => {
    const filters = get().filters;
    const params = {};
    if (filters.status) params.status = filters.status;
    if (filters.alertType) params.alert_type = filters.alertType;
    const data = await api.getApplications(params);
    set({ applications: Array.isArray(data) ? data : data.items || [] });
  },

  fetchApplication: async (id) => {
    const data = await api.getApplication(id);
    set({ selectedApp: data });
  },

  createApplication: async (appData) => {
    const data = await api.createApplication(appData);
    set((state) => ({ applications: [data, ...state.applications] }));
    return data;
  },

  updateStatus: async (id, statusData) => {
    const data = await api.updateStatus(id, statusData);
    set((state) => ({
      applications: state.applications.map((a) => (a.id === id ? data : a)),
      selectedApp: state.selectedApp && state.selectedApp.id === id ? data : state.selectedApp,
    }));
    return data;
  },

  batchUpdate: async (ids, targetStatus) => {
    const user = get().currentUser;
    const apps = get().applications.filter((a) => ids.includes(a.id));
    const items = apps.map((app) => ({
      application_id: app.id,
      status: targetStatus,
      version: app.version,
    }));
    const data = await api.batchUpdate({ items });
    set({ batchResults: Array.isArray(data) ? data : data.results || [] });
    await get().fetchApplications();
    return data;
  },

  fetchAlerts: async () => {
    const data = await api.getAlerts();
    const alerts = { normal: 0, warning: 0, overdue: 0 };
    if (data && typeof data === 'object') {
      alerts.normal = (data.normal || []).length;
      alerts.warning = (data.warning || []).length;
      alerts.overdue = (data.overdue || []).length;
    }
    set({ alerts });
  },

  fetchStats: async () => {
    const data = await api.getStats();
    set({ stats: data });
  },

  setFilter: (key, value) => {
    set((state) => ({
      filters: { ...state.filters, [key]: value },
    }));
  },

  switchRole: (role) => {
    const user = get().currentUser;
    if (user) {
      set({ currentUser: { ...user, role } });
    }
  },
}));

export default useStore;
