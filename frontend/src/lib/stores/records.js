import { writable, derived } from 'svelte/store';
import api from '../utils/api';
import { RECORD_STATUS } from '../utils/role';
import { getDueStatus } from '../utils/date';

function createRecordsStore() {
  const { subscribe, set, update } = writable({
    list: [],
    detail: null,
    queue: {
      normal: [],
      warning: [],
      overdue: []
    },
    loading: false,
    error: null,
    filters: {
      status: null,
      search: '',
      sortBy: 'created_at',
      sortOrder: 'desc'
    }
  });

  const filteredRecords = derived(
    [{ subscribe }, state => state],
    ($store) => {
      let records = [...$store.list];
      
      if ($store.filters.status) {
        records = records.filter(r => r.status === $store.filters.status);
      }
      
      if ($store.filters.search) {
        const searchLower = $store.filters.search.toLowerCase();
        records = records.filter(r => 
          r.patient_name?.toLowerCase().includes(searchLower) ||
          r.patient_id_card?.toLowerCase().includes(searchLower) ||
          r.record_no?.toLowerCase().includes(searchLower) ||
          r.id?.toString().includes(searchLower)
        );
      }
      
      records.sort((a, b) => {
        const aVal = a[$store.filters.sortBy];
        const bVal = b[$store.filters.sortBy];
        const order = $store.filters.sortOrder === 'asc' ? 1 : -1;
        
        if (!aVal) return order;
        if (!bVal) return -order;
        
        return aVal > bVal ? order : -order;
      });
      
      return records;
    }
  );

  return {
    subscribe,
    filteredRecords,

    fetchRecords: async (params = {}) => {
      update(state => ({ ...state, loading: true, error: null }));
      try {
        const response = await api.get('/records', { params });
        update(state => ({ ...state, list: response.data || response, loading: false }));
        return response;
      } catch (error) {
        const errorMessage = error.message || '获取记录失败';
        update(state => ({ ...state, loading: false, error: errorMessage }));
        throw error;
      }
    },

    fetchRecordDetail: async (id) => {
      update(state => ({ ...state, loading: true, error: null, detail: null }));
      try {
        const response = await api.get(`/records/${id}`);
        update(state => ({ ...state, detail: response.data || response, loading: false }));
        return response;
      } catch (error) {
        const errorMessage = error.message || '获取记录详情失败';
        update(state => ({ ...state, loading: false, error: errorMessage }));
        throw error;
      }
    },

    fetchQueue: async () => {
      update(state => ({ ...state, loading: true, error: null }));
      try {
        const response = await api.get('/dashboard/queue');
        const data = response.data || response;
        
        const queue = {
          normal: data.normal?.list || [],
          warning: data.warning?.list || [],
          overdue: data.overdue?.list || [],
          stats: data.stats || {}
        };
        
        update(state => ({ ...state, queue, loading: false }));
        return queue;
      } catch (error) {
        const errorMessage = error.message || '获取预警队列失败';
        update(state => ({ ...state, loading: false, error: errorMessage }));
        throw error;
      }
    },

    createRecord: async (recordData) => {
      update(state => ({ ...state, loading: true, error: null }));
      try {
        const response = await api.post('/records', recordData);
        update(state => ({ 
          ...state, 
          list: [response.data || response, ...state.list],
          loading: false 
        }));
        return response;
      } catch (error) {
        const errorMessage = error.message || '创建记录失败';
        update(state => ({ ...state, loading: false, error: errorMessage }));
        throw error;
      }
    },

    updateRecord: async (id, recordData) => {
      update(state => ({ ...state, loading: true, error: null }));
      try {
        const response = await api.put(`/records/${id}`, recordData);
        const updatedRecord = response.data || response;
        update(state => ({
          ...state,
          list: state.list.map(r => r.id === id ? updatedRecord : r),
          detail: state.detail?.id === id ? updatedRecord : state.detail,
          loading: false
        }));
        return response;
      } catch (error) {
        const errorMessage = error.message || '更新记录失败';
        update(state => ({ ...state, loading: false, error: errorMessage }));
        throw error;
      }
    },

    processRecord: async (id, action, processData) => {
      update(state => ({ ...state, loading: true, error: null }));
      try {
        const response = await api.post(`/records/${id}/process`, { action, ...processData });
        const updatedRecord = response.data || response;
        update(state => ({
          ...state,
          list: state.list.map(r => r.id === id ? updatedRecord : r),
          detail: state.detail?.id === id ? updatedRecord : state.detail,
          loading: false
        }));
        return response;
      } catch (error) {
        const errorMessage = error.message || '处理记录失败';
        update(state => ({ ...state, loading: false, error: errorMessage }));
        throw error;
      }
    },

    batchProcess: async (actions) => {
      update(state => ({ ...state, loading: true, error: null }));
      try {
        const response = await api.post('/records/batch', { actions });
        const resultData = response.data || response;
        const results = resultData.results || [];
        
        update(state => ({
          ...state,
          list: state.list.map(r => {
            const result = results.find(res => res.id === r.id && res.success);
            if (result) {
              return {
                ...r,
                status: result.status || r.status,
                version: result.version || r.version,
                next_handler_role: result.next_handler_role !== undefined ? result.next_handler_role : r.next_handler_role,
                current_handler: result.current_handler !== undefined ? result.current_handler : r.current_handler,
                anomaly_reason: result.anomaly_reason !== undefined ? result.anomaly_reason : r.anomaly_reason,
                anomaly_handler_role: result.anomaly_handler_role !== undefined ? result.anomaly_handler_role : r.anomaly_handler_role
              };
            }
            return r;
          }),
          loading: false
        }));
        
        return resultData;
      } catch (error) {
        const errorMessage = error.message || '批量处理失败';
        update(state => ({ ...state, loading: false, error: errorMessage }));
        throw error;
      }
    },

    uploadAttachment: async (recordId, file) => {
      return await records.uploadAttachmentWithType(recordId, file, 'registration');
    },

    uploadAttachmentWithType: async (recordId, file, evidenceType) => {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('evidence_type', evidenceType);
      
      try {
        const response = await api.post(`/records/${recordId}/attachments`, formData, {
          headers: { 'Content-Type': 'multipart/form-data' }
        });
        return response;
      } catch (error) {
        throw error;
      }
    },

    deleteAttachment: async (recordId, attachmentId) => {
      try {
        const response = await api.delete(`/records/${recordId}/attachments/${attachmentId}`);
        return response;
      } catch (error) {
        throw error;
      }
    },

    fetchAuditTrail: async (recordId) => {
      try {
        const response = await api.get(`/records/${recordId}/audit`);
        return response.data || response;
      } catch (error) {
        throw error;
      }
    },

    setFilters: (filters) => {
      update(state => ({
        ...state,
        filters: { ...state.filters, ...filters }
      }));
    },

    setStatusFilter: (status) => {
      update(state => ({
        ...state,
        filters: { ...state.filters, status }
      }));
    },

    setSearch: (search) => {
      update(state => ({
        ...state,
        filters: { ...state.filters, search }
      }));
    },

    setSort: (sortBy, sortOrder) => {
      update(state => ({
        ...state,
        filters: { ...state.filters, sortBy, sortOrder }
      }));
    },

    clearDetail: () => {
      update(state => ({ ...state, detail: null }));
    },

    clearError: () => {
      update(state => ({ ...state, error: null }));
    }
  };
}

export const records = createRecordsStore();
