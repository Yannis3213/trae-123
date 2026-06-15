import { create } from 'zustand';
import * as api from './api';

const useStore = create((set, get) => ({
  currentUser: null,
  applications: [],
  selectedApp: null,
  alerts: { normal: 0, warning: 0, overdue: 0 },
  alertsByRole: { manager: { normal: 0, warning: 0, overdue: 0 }, supervisor: { normal: 0, warning: 0, overdue: 0 }, president: { normal: 0, warning: 0, overdue: 0 } },
  stats: {},
  filters: { status: '', search: '', alertType: '' },
  batchResults: null,
  showCreateModal: false,

  login: async (username, password) => {
    const data = await api.login(username, password);
    localStorage.setItem('token', data.token);
    set({ currentUser: data.user });
    get().fetchAllData();
  },

  loginByRole: async (role) => {
    const data = await api.loginByRole(role);
    localStorage.setItem('token', data.token);
    set({ currentUser: data.user });
    get().fetchAllData();
  },

  logout: () => {
    localStorage.removeItem('token');
    set({ currentUser: null, applications: [], selectedApp: null, alerts: { normal: 0, warning: 0, overdue: 0 }, stats: {}, batchResults: null });
  },

  fetchAllData: async () => {
    await Promise.all([
      get().fetchApplications(),
      get().fetchAlerts(),
      get().fetchStats(),
    ]);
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
    set((state) => ({ applications: [data, ...state.applications], showCreateModal: false }));
    get().fetchAlerts();
    get().fetchStats();
    return data;
  },

  updateStatus: async (id, statusData) => {
    await api.updateStatus(id, statusData);
    const detail = await api.getApplication(id);
    set((state) => ({
      applications: state.applications.map((a) => (a.id === id ? { ...a, status: detail.status, version: detail.version, current_role: detail.current_role, current_handler: detail.current_handler, abnormal_reason: detail.abnormal_reason, updated_at: detail.updated_at, alert_type: detail.alert_type } : a)),
      selectedApp: state.selectedApp && state.selectedApp.id === id ? detail : state.selectedApp,
    }));
    get().fetchAlerts();
    get().fetchStats();
    return detail;
  },

  batchUpdate: async (ids, targetStatus) => {
    const apps = get().applications.filter((a) => ids.includes(a.id));
    const items = apps.map((app) => ({
      application_id: app.id,
      status: targetStatus,
      version: app.version,
    }));
    const data = await api.batchUpdate({ items });
    const results = Array.isArray(data) ? data : data.results || [];
    set({ batchResults: results });
    await get().fetchApplications();
    const selectedApp = get().selectedApp;
    if (selectedApp && ids.includes(selectedApp.id)) {
      await get().fetchApplication(selectedApp.id);
    }
    get().fetchAlerts();
    get().fetchStats();
    return results;
  },

  fetchAlerts: async () => {
    const data = await api.getAlerts();
    const alerts = { normal: 0, warning: 0, overdue: 0 };
    const alertsByRole = { manager: { normal: 0, warning: 0, overdue: 0 }, supervisor: { normal: 0, warning: 0, overdue: 0 }, president: { normal: 0, warning: 0, overdue: 0 } };
    if (data && typeof data === 'object') {
      alerts.normal = (data.normal || []).length;
      alerts.warning = (data.warning || []).length;
      alerts.overdue = (data.overdue || []).length;
      if (data.by_role) {
        for (const role of ['manager', 'supervisor', 'president']) {
          if (data.by_role[role]) {
            alertsByRole[role].normal = (data.by_role[role].normal || []).length;
            alertsByRole[role].warning = (data.by_role[role].warning || []).length;
            alertsByRole[role].overdue = (data.by_role[role].overdue || []).length;
          }
        }
      }
    }
    set({ alerts, alertsByRole });
  },

  fetchStats: async () => {
    const data = await api.getStats();
    set({ stats: data });
  },

  updateEvidence: async (appId, evidenceType, data) => {
    const selectedApp = get().selectedApp;
    const version = selectedApp && selectedApp.id === appId ? selectedApp.version : undefined;
    if (version === undefined) {
      throw new Error('缺少申请版本号，请刷新页面后重试');
    }
    await api.updateEvidence(appId, evidenceType, data, version);
    const detail = await api.getApplication(appId);
    if (selectedApp && selectedApp.id === appId) {
      set({ selectedApp: detail });
    }
    set((state) => ({
      applications: state.applications.map((a) =>
        a.id === appId
          ? { ...a, version: detail.version, status: detail.status, alert_type: detail.alert_type, abnormal_reason: detail.abnormal_reason, current_role: detail.current_role, current_handler: detail.current_handler, updated_at: detail.updated_at }
          : a
      ),
    }));
    get().fetchStats();
    get().fetchAlerts();
    return detail;
  },

  setFilter: (key, value) => {
    set((state) => ({
      filters: { ...state.filters, [key]: value },
    }));
  },

  uploadAttachment: async (appId, attData) => {
    await api.uploadAttachment(appId, attData);
    const detail = await api.getApplication(appId);
    const selectedApp = get().selectedApp;
    if (selectedApp && selectedApp.id === appId) {
      set({ selectedApp: detail });
    }
    return detail;
  },

  setShowCreateModal: (show) => set({ showCreateModal: show }),

  setBatchResults: (results) => set({ batchResults: results }),
}));

export default useStore;
