import { writable, derived } from 'svelte/store';
import api from '../utils/api';
import { RECORD_STATUS } from '../utils/role';
import { getDueStatus } from '../utils/date';

function extractPayload(response) {
  if (response && typeof response === 'object' && 'data' in response) {
    return response.data;
  }
  return response;
}

function syncRecordFields(existing, updated) {
  if (!updated) return existing;
  const fields = [
    'status', 'version', 'next_handler_role', 'current_handler',
    'anomaly_reason', 'anomaly_handler_role',
    'handler_name', 'handler_role', 'is_overdue'
  ];
  const merged = { ...existing };
  for (const f of fields) {
    if (updated[f] !== undefined) {
      merged[f] = updated[f];
    }
  }
  return merged;
}

function createRecordsStore() {
  const { subscribe, set, update } = writable({
    list: [],
    total: 0,
    page: 1,
    pageSize: 10,
    detail: null,
    queue: {
      normal: [],
      warning: [],
      overdue: [],
      stats: {}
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
        const payload = extractPayload(response);
        const list = Array.isArray(payload?.list) ? payload.list : [];
        update(state => ({
          ...state,
          list,
          total: typeof payload?.total === 'number' ? payload.total : list.length,
          page: typeof payload?.page === 'number' ? payload.page : (params.page || 1),
          pageSize: typeof payload?.pageSize === 'number' ? payload.pageSize : (params.pageSize || 10),
          loading: false
        }));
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
        const record = extractPayload(response);
        update(state => {
          const newList = state.list.map(r =>
            r.id === id ? syncRecordFields(r, record) : r
          );
          return { ...state, list: newList, detail: record, loading: false };
        });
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
        const data = extractPayload(response);

        const queue = {
          normal: data.normal?.list || [],
          warning: data.warning?.list || [],
          overdue: data.overdue?.list || [],
          stats: data.stats || {}
        };

        const allQueueRecords = [
          ...queue.normal,
          ...queue.warning,
          ...queue.overdue
        ];

        update(state => {
          const mergedList = state.list.map(r => {
            const qr = allQueueRecords.find(q => q.id === r.id);
            return qr ? syncRecordFields(r, qr) : r;
          });
          return { ...state, list: mergedList, queue, loading: false };
        });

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
        const newRecord = extractPayload(response);
        update(state => ({
          ...state,
          list: newRecord ? [newRecord, ...state.list] : state.list,
          total: state.total + 1,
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
        const updatedRecord = extractPayload(response);
        update(state => ({
          ...state,
          list: state.list.map(r => r.id === id ? syncRecordFields(r, updatedRecord) : r),
          detail: state.detail?.id === id ? syncRecordFields(state.detail, updatedRecord) : state.detail,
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
        const updatedRecord = extractPayload(response);
        update(state => ({
          ...state,
          list: state.list.map(r => r.id === id ? syncRecordFields(r, updatedRecord) : r),
          detail: state.detail?.id === id ? syncRecordFields(state.detail, updatedRecord) : state.detail,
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
        const payload = extractPayload(response);
        const results = payload?.results || [];

        update(state => ({
          ...state,
          list: state.list.map(r => {
            const result = results.find(res => res.id === r.id && res.success);
            return result ? syncRecordFields(r, result) : r;
          }),
          detail: (() => {
            if (!state.detail) return state.detail;
            const result = results.find(res => res.id === state.detail.id && res.success);
            return result ? syncRecordFields(state.detail, result) : state.detail;
          })(),
          loading: false
        }));

        return payload;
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
        return extractPayload(response);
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
