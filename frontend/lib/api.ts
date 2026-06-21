import type {
  User,
  HarvestRecord,
  OperationLog,
  ExceptionLog,
  Statistics,
  AppointmentData,
  WarehousingData,
  HandoverData,
} from "./types";

const API_BASE = "/api";

async function request<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });
  if (!res.ok) {
    const msg = await res.text().catch(() => "请求失败");
    throw new Error(`${res.status} ${msg}`);
  }
  const contentType = res.headers.get("content-type") || "";
  if (contentType.includes("application/json")) {
    return (await res.json()) as T;
  }
  return (await res.text()) as unknown as T;
}

export const api = {
  login: (username: string) =>
    request<{ user: User }>("/auth/login", {
      method: "POST",
      body: JSON.stringify({ username }),
    }),

  listUsers: (role?: string) =>
    request<User[]>(`/auth/users${role ? `?role=${encodeURIComponent(role)}` : ""}`),

  listRecords: (params: {
    responsible?: number;
    priority?: string;
    deadline_from?: string;
    deadline_to?: string;
    status?: string;
    keyword?: string;
    role?: string;
  } = {}) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== "") {
        qs.set(k, String(v));
      }
    });
    const q = qs.toString();
    return request<HarvestRecord[]>(`/harvest/${q ? `?${q}` : ""}`);
  },

  getRecord: (id: number) => request<HarvestRecord>(`/harvest/${id}`),

  getStatistics: () => request<Statistics>("/harvest/statistics"),

  createRecord: (data: {
    title: string;
    crop_type: string;
    field_name: string;
    acreage?: number;
    priority?: string;
    deadline: string;
    field_manager: number;
    appointment?: AppointmentData;
  }) =>
    request<HarvestRecord>("/harvest/", {
      method: "POST",
      body: JSON.stringify(data),
    }),

  updateRecord: (
    id: number,
    data: {
      title?: string;
      crop_type?: string;
      field_name?: string;
      acreage?: number;
      priority?: string;
      deadline?: string;
      agri_tech?: number;
      director?: number;
      appointment?: AppointmentData;
      warehousing?: WarehousingData;
      handover?: HandoverData;
      evidence_urls?: string[];
    },
    operator_id?: number
  ) => {
    const qs = operator_id ? `?operator_id=${operator_id}` : "";
    return request<HarvestRecord>(`/harvest/${id}${qs}`, {
      method: "PUT",
      body: JSON.stringify(data),
    });
  },

  processRecord: (
    id: number,
    data: {
      action: string;
      role: string;
      operator_id: number;
      appointment?: AppointmentData;
      warehousing?: WarehousingData;
      handover?: HandoverData;
      evidence_urls?: string[];
      exception_reason?: string;
      exception_stage?: string;
      notes?: string;
    }
  ) =>
    request<HarvestRecord>(`/harvest/${id}/process`, {
      method: "POST",
      body: JSON.stringify(data),
    }),

  bulkProcess: (data: {
    ids: number[];
    action: string;
    role: string;
    operator_id: number;
    evidence_urls?: string[];
    notes?: string;
  }) =>
    request<{ id: number; success: boolean; message?: string }[]>(
      "/harvest/bulk-process",
      {
        method: "POST",
        body: JSON.stringify(data),
      }
    ),

  getLogs: (id: number) =>
    request<{ operations: OperationLog[]; exceptions: ExceptionLog[] }>(
      `/harvest/${id}/logs`
    ),

  getAllOperations: (limit = 100) =>
    request<OperationLog[]>(`/logs/operations?limit=${limit}`),
};
