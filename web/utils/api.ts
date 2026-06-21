const API_BASE = "http://localhost:8002";

export interface ApiResponse<T> {
  data?: T;
  error?: string;
  success: boolean;
}

async function request<T>(
  endpoint: string,
  options: RequestInit = {}
): Promise<ApiResponse<T>> {
  const token = localStorage.getItem("token");
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string> || {}),
  };

  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  try {
    const response = await fetch(`${API_BASE}${endpoint}`, {
      ...options,
      headers,
    });

    if (response.status === 401) {
      localStorage.removeItem("token");
      localStorage.removeItem("user");
      window.location.href = "/login";
      return { success: false, error: "登录已过期，请重新登录" };
    }

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      return {
        success: false,
        error: errorData.detail || `HTTP ${response.status}`,
      };
    }

    const data = await response.json().catch(() => ({} as T));
    return { success: true, data };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : "网络请求失败",
    };
  }
}

export const api = {
  login: async (username: string, password: string) => {
    const formData = new FormData();
    formData.append("username", username);
    formData.append("password", password);

    const response = await fetch(`${API_BASE}/api/auth/login`, {
      method: "POST",
      body: formData,
    });

    if (!response.ok) {
      const error = await response.json().catch(() => ({}));
      throw new Error(error.detail || "登录失败");
    }

    return response.json();
  },

  getRoleInfo: () => request<{
    role: string;
    role_display: string;
    name: string;
    username: string;
  }>("/api/auth/role-info"),

  getTransferStatistics: () => request<{
    total: number;
    pending: number;
    accepted: number;
    passed: number;
    overdue: number;
    returned: number;
  }>("/api/transfers/statistics"),

  getTransfers: (params?: {
    page?: number;
    page_size?: number;
    keyword?: string;
    status?: string;
    is_overdue?: boolean;
    is_returned?: boolean;
    abnormal_type?: string;
  }) => {
    const query = new URLSearchParams();
    if (params?.page) query.append("page", params.page.toString());
    if (params?.page_size) query.append("page_size", params.page_size.toString());
    if (params?.keyword) query.append("keyword", params.keyword);
    if (params?.status) query.append("status", params.status);
    if (params?.is_overdue !== undefined) query.append("is_overdue", params.is_overdue.toString());
    if (params?.is_returned !== undefined) query.append("is_returned", params.is_returned.toString());
    if (params?.abnormal_type) query.append("abnormal_type", params.abnormal_type);

    return request(`/api/transfers?${query.toString()}`);
  },

  getAllTransfers: (params?: {
    page?: number;
    page_size?: number;
    keyword?: string;
    status?: string;
    is_overdue?: boolean;
    is_returned?: boolean;
  }) => {
    const query = new URLSearchParams();
    if (params?.page) query.append("page", params.page.toString());
    if (params?.page_size) query.append("page_size", params.page_size.toString());
    if (params?.keyword) query.append("keyword", params.keyword);
    if (params?.status) query.append("status", params.status);
    if (params?.is_overdue !== undefined) query.append("is_overdue", params.is_overdue.toString());
    if (params?.is_returned !== undefined) query.append("is_returned", params.is_returned.toString());

    return request(`/api/transfers/all?${query.toString()}`);
  },

  getTransfer: (id: number) => request(`/api/transfers/${id}`),

  acceptTransfer: (id: number) =>
    request(`/api/transfers/${id}/accept`, { method: "PUT" }),

  supplementTransfer: (id: number, data: {
    abnormal_reason?: string;
    evidence?: string;
    supplement_content?: string;
    remark?: string;
  }) =>
    request(`/api/transfers/${id}/supplement`, {
      method: "PUT",
      body: JSON.stringify(data),
    }),

  handleTransfer: (id: number, data: { remark?: string } = {}) =>
    request(`/api/transfers/${id}/handle`, {
      method: "PUT",
      body: JSON.stringify(data),
    }),

  returnTransfer: (id: number, data: {
    returned_reason?: string;
    remark?: string;
  }) =>
    request(`/api/transfers/${id}/return`, {
      method: "PUT",
      body: JSON.stringify(data),
    }),

  archiveTransfer: (id: number, data: { remark?: string } = {}) =>
    request(`/api/transfers/${id}/archive`, {
      method: "PUT",
      body: JSON.stringify(data),
    }),

  batchOperation: (data: {
    ids: number[];
    operation: string;
    remark?: string;
  }) =>
    request("/api/transfers/batch", {
      method: "POST",
      body: JSON.stringify(data),
    }),

  getTransferVersions: (id: number) =>
    request(`/api/transfers/${id}/versions`),

  getTransferAuditTrails: (id: number) =>
    request(`/api/audit/transfer/${id}`),

  getConsultations: (params?: {
    page?: number;
    page_size?: number;
    keyword?: string;
    has_abnormal?: boolean;
  }) => {
    const query = new URLSearchParams();
    if (params?.page) query.append("page", params.page.toString());
    if (params?.page_size) query.append("page_size", params.page_size.toString());
    if (params?.keyword) query.append("keyword", params.keyword);
    if (params?.has_abnormal !== undefined) query.append("has_abnormal", params.has_abnormal.toString());

    return request(`/api/consultations?${query.toString()}`);
  },

  getConsultation: (id: number) => request(`/api/consultations/${id}`),

  getConsultationTransfers: (id: number) =>
    request(`/api/consultations/${id}/transfers`),

  getConsultationAbnormal: (id: number) =>
    request(`/api/consultations/${id}/abnormal`),

  getPrescriptions: (params?: {
    page?: number;
    page_size?: number;
    keyword?: string;
    has_abnormal?: boolean;
  }) => {
    const query = new URLSearchParams();
    if (params?.page) query.append("page", params.page.toString());
    if (params?.page_size) query.append("page_size", params.page_size.toString());
    if (params?.keyword) query.append("keyword", params.keyword);
    if (params?.has_abnormal !== undefined) query.append("has_abnormal", params.has_abnormal.toString());

    return request(`/api/prescriptions?${query.toString()}`);
  },

  getPrescription: (id: number) => request(`/api/prescriptions/${id}`),

  getPrescriptionTransfers: (id: number) =>
    request(`/api/prescriptions/${id}/transfers`),

  getAbnormalLedger: (params?: {
    page?: number;
    page_size?: number;
    status?: string;
    abnormal_type?: string;
  }) => {
    const query = new URLSearchParams();
    if (params?.page) query.append("page", params.page.toString());
    if (params?.page_size) query.append("page_size", params.page_size.toString());
    if (params?.status) query.append("status", params.status);
    if (params?.abnormal_type) query.append("abnormal_type", params.abnormal_type);

    return request(`/api/audit/abnormal-ledger?${query.toString()}`);
  },

  markTransferOverdue: (id: number) =>
    request(`/api/transfers/${id}/mark-overdue`, { method: "PUT" }),
};

export function getRoleName(role: string): string {
  const map: Record<string, string> = {
    registrar: "处方流转登记员",
    auditor: "处方流转审核主管",
    reviewer: "中医馆复核负责人",
  };
  return map[role] || role;
}

export function getStatusColor(status: string): string {
  const map: Record<string, string> = {
    "待接单": "bg-yellow-100 text-yellow-800",
    "已接单": "bg-blue-100 text-blue-800",
    "验收通过": "bg-green-100 text-green-800",
  };
  return map[status] || "bg-gray-100 text-gray-800";
}

export function getOperationName(op: string): string {
  const map: Record<string, string> = {
    create: "创建",
    accept: "接单",
    supplement: "补正",
    handle: "办理",
    return: "退回",
    archive: "归档",
    update: "更新",
  };
  return map[op] || op;
}
