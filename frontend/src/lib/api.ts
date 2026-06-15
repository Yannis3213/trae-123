import type {
  ApiResponse,
  EventItem,
  EventListParams,
  EventListResponse,
  ImportMode,
  ImportPreviewResult,
  ImportHistory,
  ActionData,
  ImportRecord,
} from './types';
import { getCurrentUser } from './auth';

const API_BASE = 'http://localhost:8009/api';

const mockEvents: EventItem[] = [
  {
    id: '1',
    event_no: 'EV-2025-00001',
    patient_name: '张三',
    patient_id: 'P00001',
    department: '内科',
    event_type: 'adverse',
    event_level: 'important',
    status: 'pending_assign',
    description: '患者输液过程中出现过敏反应',
    created_at: '2025-06-10 10:30:00',
    updated_at: '2025-06-10 10:30:00',
    created_by: '张秘书',
    missing_materials: true,
    conflict_reason: '缺少过敏史记录',
    timeline: [
      {
        id: 't1',
        action: '创建事件单',
        operator: '张秘书',
        operator_role: '科室秘书',
        timestamp: '2025-06-10 10:30:00',
        remark: '初始录入',
      },
    ],
  },
  {
    id: '2',
    event_no: 'EV-2025-00002',
    patient_name: '李四',
    patient_id: 'P00002',
    department: '外科',
    event_type: 'report',
    event_level: 'critical',
    status: 'assigned',
    description: '手术中器械清点异常',
    created_at: '2025-06-08 14:20:00',
    updated_at: '2025-06-09 09:15:00',
    created_by: '王秘书',
    assigned_to: '李医生',
    is_overdue: true,
    overdue_days: 3,
    timeline: [
      {
        id: 't1',
        action: '创建事件单',
        operator: '王秘书',
        operator_role: '科室秘书',
        timestamp: '2025-06-08 14:20:00',
        remark: '手术不良事件上报',
      },
      {
        id: 't2',
        action: '转办',
        operator: '李医生',
        operator_role: '质控医生',
        timestamp: '2025-06-09 09:15:00',
        remark: '安排专人调查处理',
      },
    ],
  },
  {
    id: '3',
    event_no: 'EV-2025-00003',
    patient_name: '王五',
    patient_id: 'P00003',
    department: '儿科',
    event_type: 'rectification',
    event_level: 'general',
    status: 'visited',
    description: '患者家属投诉护理态度问题',
    created_at: '2025-06-12 16:45:00',
    updated_at: '2025-06-13 11:00:00',
    created_by: '赵秘书',
    assigned_to: '李医生',
    timeline: [
      {
        id: 't1',
        action: '创建事件单',
        operator: '赵秘书',
        operator_role: '科室秘书',
        timestamp: '2025-06-12 16:45:00',
        remark: '投诉事件记录',
      },
      {
        id: 't2',
        action: '转办',
        operator: '李医生',
        operator_role: '质控医生',
        timestamp: '2025-06-13 08:30:00',
        remark: '转护理部处理',
      },
      {
        id: 't3',
        action: '回访',
        operator: '李医生',
        operator_role: '质控医生',
        timestamp: '2025-06-13 11:00:00',
        remark: '已与家属沟通，家属表示理解',
      },
    ],
    attachments: [
      {
        id: 'a1',
        name: '回访记录.pdf',
        url: '#',
        uploaded_at: '2025-06-13 11:05:00',
        uploaded_by: '李医生',
      },
    ],
  },
  {
    id: '4',
    event_no: 'EV-2025-00004',
    patient_name: '赵六',
    patient_id: 'P00004',
    department: '内科',
    event_type: 'adverse',
    event_level: 'important',
    status: 'returned',
    description: '患者用药错误',
    created_at: '2025-06-11 09:00:00',
    updated_at: '2025-06-12 15:30:00',
    created_by: '张秘书',
    return_reason: '描述不详细，缺少具体用药名称和剂量',
    has_conflict: true,
    conflict_reason: '有新的更新，请刷新后查看',
    timeline: [
      {
        id: 't1',
        action: '创建事件单',
        operator: '张秘书',
        operator_role: '科室秘书',
        timestamp: '2025-06-11 09:00:00',
      },
      {
        id: 't2',
        action: '退回',
        operator: '王主任',
        operator_role: '医务部主任',
        timestamp: '2025-06-12 15:30:00',
        remark: '描述不详细，缺少具体用药名称和剂量',
      },
    ],
  },
  {
    id: '5',
    event_no: 'EV-2025-00005',
    patient_name: '孙七',
    patient_id: 'P00005',
    department: '骨科',
    event_type: 'rectification',
    event_level: 'general',
    status: 'archived',
    description: '康复训练指导不到位',
    created_at: '2025-06-01 08:00:00',
    updated_at: '2025-06-05 17:00:00',
    created_by: '刘秘书',
    assigned_to: '李医生',
    timeline: [
      {
        id: 't1',
        action: '创建事件单',
        operator: '刘秘书',
        operator_role: '科室秘书',
        timestamp: '2025-06-01 08:00:00',
      },
      {
        id: 't2',
        action: '转办',
        operator: '李医生',
        operator_role: '质控医生',
        timestamp: '2025-06-01 10:00:00',
      },
      {
        id: 't3',
        action: '回访',
        operator: '李医生',
        operator_role: '质控医生',
        timestamp: '2025-06-03 14:00:00',
        remark: '已重新安排康复指导师',
      },
      {
        id: 't4',
        action: '复核归档',
        operator: '王主任',
        operator_role: '医务部主任',
        timestamp: '2025-06-05 17:00:00',
        remark: '整改措施到位，同意归档',
      },
    ],
    attachments: [
      {
        id: 'a1',
        name: '整改报告.pdf',
        url: '#',
        uploaded_at: '2025-06-03 14:30:00',
        uploaded_by: '李医生',
      },
    ],
  },
];

const mockImportHistory: ImportHistory[] = [
  {
    id: 'imp-1',
    filename: 'events_20250610.csv',
    imported_at: '2025-06-10 14:30:00',
    imported_by: '张秘书',
    total: 10,
    success: 8,
    failed: 2,
    mode: 'add',
    records: [
      {
        event_no: 'EV-2025-00001',
        status: 'success',
      },
      {
        event_no: 'EV-2025-00002',
        status: 'failed',
        message: '缺少必要字段：患者ID',
      },
    ],
  },
];

function getAuthHeaders(): Record<string, string> {
  const user = getCurrentUser();
  return {
    'Content-Type': 'application/json',
    'Authorization': user ? `Bearer ${user.id}` : '',
  };
}

async function request<T>(url: string, options: RequestInit = {}): Promise<ApiResponse<T>> {
  try {
    const response = await fetch(`${API_BASE}${url}`, {
      ...options,
      headers: {
        ...getAuthHeaders(),
        ...options.headers,
      },
    });
    return await response.json();
  } catch {
    return {
      code: 500,
      message: '网络请求失败，请检查后端服务是否启动',
      data: null as unknown as T,
    };
  }
}

export const api = {
  async getEvents(params: EventListParams = {}): Promise<ApiResponse<EventListResponse>> {
    const searchParams = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null) {
        searchParams.append(key, String(value));
      }
    });

    try {
      const response = await request<EventListResponse>(`/events?${searchParams.toString()}`);
      if (response.code === 200 && response.data) {
        return response;
      }
    } catch {}

    let filtered = [...mockEvents];
    if (params.status) {
      filtered = filtered.filter((e) => e.status === params.status);
    }
    if (params.department) {
      filtered = filtered.filter((e) => e.department === params.department);
    }
    if (params.event_type) {
      filtered = filtered.filter((e) => e.event_type === params.event_type);
    }

    return {
      code: 200,
      message: 'success',
      data: {
        items: filtered,
        total: filtered.length,
        page: params.page || 1,
        page_size: params.page_size || 10,
      },
    };
  },

  async getEvent(id: string): Promise<ApiResponse<EventItem>> {
    try {
      const response = await request<EventItem>(`/events/${id}`);
      if (response.code === 200 && response.data) {
        return response;
      }
    } catch {}

    const event = mockEvents.find((e) => e.id === id);
    if (event) {
      return { code: 200, message: 'success', data: event };
    }
    return { code: 404, message: '事件单不存在', data: null as unknown as EventItem };
  },

  async createEvent(data: Partial<EventItem>): Promise<ApiResponse<EventItem>> {
    try {
      const response = await request<EventItem>('/events', {
        method: 'POST',
        body: JSON.stringify(data),
      });
      if (response.code === 200 && response.data) {
        return response;
      }
    } catch {}

    const newEvent: EventItem = {
      id: String(Date.now()),
      event_no: `EV-2025-${String(mockEvents.length + 1).padStart(5, '0')}`,
      patient_name: data.patient_name || '',
      patient_id: data.patient_id || '',
      department: data.department || '',
      event_type: data.event_type || 'adverse',
      event_level: data.event_level || 'general',
      status: 'pending_assign',
      description: data.description || '',
      created_at: new Date().toISOString().replace('T', ' ').slice(0, 19),
      updated_at: new Date().toISOString().replace('T', ' ').slice(0, 19),
      created_by: getCurrentUser()?.name || '',
      timeline: [
        {
          id: String(Date.now()),
          action: '创建事件单',
          operator: getCurrentUser()?.name || '',
          operator_role: getCurrentUser()?.role || '',
          timestamp: new Date().toISOString().replace('T', ' ').slice(0, 19),
        },
      ],
    };
    mockEvents.unshift(newEvent);
    return { code: 200, message: '创建成功', data: newEvent };
  },

  async updateEventStatus(
    id: string,
    action: string,
    data: ActionData,
  ): Promise<ApiResponse<EventItem>> {
    try {
      const response = await request<EventItem>(`/events/${id}/action`, {
        method: 'POST',
        body: JSON.stringify({ action, ...data }),
      });
      if (response.code === 200 && response.data) {
        return response;
      }
    } catch {}

    const event = mockEvents.find((e) => e.id === id);
    if (!event) {
      return { code: 404, message: '事件单不存在', data: null as unknown as EventItem };
    }

    const statusMap: Record<string, EventItem['status']> = {
      assign: 'assigned',
      visit: 'visited',
      archive: 'archived',
      return: 'returned',
    };

    if (action === 'return') {
      event.return_reason = data.reason;
    }

    event.status = statusMap[action] || event.status;
    event.updated_at = new Date().toISOString().replace('T', ' ').slice(0, 19);
    event.missing_materials = false;

    event.timeline = event.timeline || [];
    event.timeline.push({
      id: String(Date.now()),
      action: getActionName(action),
      operator: getCurrentUser()?.name || '',
      operator_role: getCurrentUser()?.role || '',
      timestamp: new Date().toISOString().replace('T', ' ').slice(0, 19),
      remark: data.remark,
      evidence: data.evidence,
    });

    return { code: 200, message: '操作成功', data: event };
  },

  async batchAction(ids: string[], action: string, data: ActionData): Promise<ApiResponse<string[]>> {
    try {
      const response = await request<string[]>('/events/batch', {
        method: 'POST',
        body: JSON.stringify({ ids, action, ...data }),
      });
      if (response.code === 200) {
        return response;
      }
    } catch {}

    for (const id of ids) {
      await this.updateEventStatus(id, action, data);
    }
    return { code: 200, message: '批量操作成功', data: ids };
  },

  async previewImport(file: File, mode: ImportMode): Promise<ApiResponse<ImportPreviewResult>> {
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('mode', mode);
      const response = await request<ImportPreviewResult>('/import/preview', {
        method: 'POST',
        body: formData,
        headers: {},
      });
      if (response.code === 200 && response.data) {
        return response;
      }
    } catch {}

    return {
      code: 200,
      message: 'success',
      data: {
        success: 5,
        failed: 2,
        conflict: 1,
        preview: [
          { event_no: 'EV-2025-00006', status: 'success' },
          { event_no: 'EV-2025-00007', status: 'success' },
          { event_no: 'EV-2025-00008', status: 'failed', message: '患者信息不完整' },
          { event_no: 'EV-2025-00009', status: 'conflict', message: '事件单号已存在' },
        ],
      },
    };
  },

  async confirmImport(file: File, mode: ImportMode): Promise<ApiResponse<ImportHistory>> {
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('mode', mode);
      const response = await request<ImportHistory>('/import', {
        method: 'POST',
        body: formData,
        headers: {},
      });
      if (response.code === 200 && response.data) {
        return response;
      }
    } catch {}

    const history: ImportHistory = {
      id: `imp-${Date.now()}`,
      filename: file.name,
      imported_at: new Date().toISOString().replace('T', ' ').slice(0, 19),
      imported_by: getCurrentUser()?.name || '',
      total: 8,
      success: 5,
      failed: 2,
      mode,
      records: [],
    };
    mockImportHistory.unshift(history);
    return { code: 200, message: '导入完成', data: history };
  },

  async getImportHistory(): Promise<ApiResponse<ImportHistory[]>> {
    try {
      const response = await request<ImportHistory[]>('/import/history');
      if (response.code === 200 && response.data) {
        return response;
      }
    } catch {}

    return { code: 200, message: 'success', data: mockImportHistory };
  },

  async retryImport(historyId: string, recordIndex: number): Promise<ApiResponse<ImportRecord>> {
    try {
      const response = await request<ImportRecord>(`/import/${historyId}/retry/${recordIndex}`, {
        method: 'POST',
      });
      if (response.code === 200 && response.data) {
        return response;
      }
    } catch {}

    const history = mockImportHistory.find((h) => h.id === historyId);
    if (!history) {
      return { code: 404, message: '导入记录不存在', data: null as unknown as ImportRecord };
    }

    const record = history.records[recordIndex];
    if (!record) {
      return { code: 404, message: '记录不存在', data: null as unknown as ImportRecord };
    }

    record.status = 'success';
    history.success++;
    history.failed--;

    return { code: 200, message: '重试成功', data: record };
  },

  async retryBatchImport(historyId: string): Promise<ApiResponse<string[]>> {
    try {
      const response = await request<string[]>(`/import/${historyId}/retry`, {
        method: 'POST',
      });
      if (response.code === 200) {
        return response;
      }
    } catch {}

    const history = mockImportHistory.find((h) => h.id === historyId);
    if (!history) {
      return { code: 404, message: '导入记录不存在', data: [] };
    }

    const retriedIds: string[] = [];
    history.records.forEach((record) => {
      if (record.status === 'failed') {
        record.status = 'success';
        history.success++;
        history.failed--;
        retriedIds.push(record.event_no);
      }
    });

    return { code: 200, message: '批量重试成功', data: retriedIds };
  },

  getDepartments(): string[] {
    return ['内科', '外科', '儿科', '妇产科', '骨科', '神经科', '心血管科', '急诊科', 'ICU', '其他'];
  },

  getEventTypes(): { value: EventItem['event_type']; label: string }[] {
    return [
      { value: 'adverse', label: '不良事件' },
      { value: 'report', label: '事件上报' },
      { value: 'rectification', label: '整改追踪' },
    ];
  },

  getEventLevels(): { value: EventItem['event_level']; label: string }[] {
    return [
      { value: 'general', label: '一般' },
      { value: 'important', label: '重要' },
      { value: 'critical', label: '严重' },
    ];
  },
};

function getActionName(action: string): string {
  const names: Record<string, string> = {
    assign: '转办',
    visit: '回访',
    archive: '复核归档',
    return: '退回',
    supplement: '补正材料',
  };
  return names[action] || action;
}

export function getStatusLabel(status: EventItem['status']): string {
  const labels: Record<EventItem['status'], string> = {
    pending_assign: '待分派',
    assigned: '已转办',
    visited: '已回访',
    returned: '已退回',
    archived: '已归档',
  };
  return labels[status] || status;
}

export function getStatusColor(status: EventItem['status']): string {
  const colors: Record<EventItem['status'], string> = {
    pending_assign: 'bg-orange-100 text-orange-800',
    assigned: 'bg-blue-100 text-blue-800',
    visited: 'bg-green-100 text-green-800',
    returned: 'bg-red-100 text-red-800',
    archived: 'bg-gray-100 text-gray-800',
  };
  return colors[status] || 'bg-gray-100 text-gray-800';
}

export function getEventTypeLabel(type: EventItem['event_type']): string {
  const labels: Record<EventItem['event_type'], string> = {
    adverse: '不良事件',
    report: '事件上报',
    rectification: '整改追踪',
  };
  return labels[type] || type;
}

export function getEventLevelLabel(level: EventItem['event_level']): string {
  const labels: Record<EventItem['event_level'], string> = {
    general: '一般',
    important: '重要',
    critical: '严重',
  };
  return labels[level] || level;
}

export function getEventLevelColor(level: EventItem['event_level']): string {
  const colors: Record<EventItem['event_level'], string> = {
    general: 'bg-gray-100 text-gray-800',
    important: 'bg-yellow-100 text-yellow-800',
    critical: 'bg-red-100 text-red-800',
  };
  return colors[level] || 'bg-gray-100 text-gray-800';
}

export const CSV_TEMPLATE = `event_no,patient_name,patient_id,department,event_type,event_level,description,created_at
EV-2025-00001,张三,P00001,内科,adverse,important,患者输液过程中出现过敏反应,2025-06-10 10:30:00
`;
