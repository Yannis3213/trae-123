import type {
  InspectionForm,
  InspectionDetail,
  Notification,
  BatchResult,
  User,
  FormStatus,
  InspectionItem,
  SupplementRecord,
  StatusLog,
  AnomalyRecord,
  ItemGroup,
  StatisticsResponse,
} from "./types";

const BASE_URL = "http://localhost:8004";

function getToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem("token");
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string>),
  };
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }
  const res = await fetch(`${BASE_URL}${path}`, { ...options, headers });
  if (res.status === 401) {
    if (typeof window !== "undefined") {
      localStorage.removeItem("token");
      localStorage.removeItem("user");
      window.location.href = "/";
    }
    throw new Error("Unauthorized");
  }
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || body.message || `请求失败: ${res.status}`);
  }
  return res.json();
}

function camelUser(u: any): User {
  return {
    id: u.id,
    username: u.username,
    role: u.role,
    displayName: u.display_name,
    createdAt: u.created_at,
  };
}

function camelForm(f: any): InspectionForm {
  return {
    id: f.id,
    formNo: f.form_no,
    stationName: f.station_name,
    pileId: f.pile_id,
    pileType: f.pile_type,
    inspectorId: f.inspector_id,
    status: f.status as FormStatus,
    priority: f.priority,
    version: f.version ?? 1,
    previousHandlerResult: f.previous_handler_result ?? null,
    reviewConclusion: f.review_conclusion ?? null,
    anomalyStopReason: f.anomaly_stop_reason ?? null,
    createdAt: f.created_at,
    updatedAt: f.updated_at,
  };
}

function camelItem(i: any): InspectionItem {
  return {
    id: i.id,
    formId: i.form_id,
    itemName: i.item_name,
    itemCategory: i.item_category,
    checkResult: i.check_result ?? null,
    checkValue: i.check_value ?? null,
    standardValue: i.standard_value ?? null,
    isAbnormal: i.is_abnormal === 1 || i.is_abnormal === true,
    remark: i.remark ?? null,
    originalItemId: i.original_item_id ?? null,
    isSupplement: i.is_supplement === 1 || i.is_supplement === true,
    createdAt: i.created_at,
  };
}

function camelItemGroup(g: any): ItemGroup {
  return {
    original: camelItem(g.original),
    supplements: g.supplements ? g.supplements.map(camelItem) : [],
  };
}

function camelSupplement(s: any): SupplementRecord {
  return {
    id: s.id,
    formId: s.form_id,
    itemId: s.item_id ?? null,
    supplementType: s.supplement_type,
    originalValue: s.original_value ?? null,
    supplementValue: s.supplement_value ?? null,
    supplementReason: s.supplement_reason,
    operatorId: s.operator_id,
    createdAt: s.created_at,
  };
}

function camelLog(l: any): StatusLog {
  return {
    id: l.id,
    formId: l.form_id,
    fromStatus: l.from_status as FormStatus,
    toStatus: l.to_status as FormStatus,
    operatorId: l.operator_id,
    operatorName: l.operator_name,
    actionType: l.action_type,
    actionRemark: l.action_remark ?? null,
    createdAt: l.created_at,
  };
}

function camelAnomaly(a: any): AnomalyRecord {
  return {
    id: a.id,
    formId: a.form_id,
    anomalyType: a.anomaly_type,
    anomalyReason: a.anomaly_reason,
    handlerId: a.handler_id,
    handlerResult: a.handler_result ?? null,
    createdAt: a.created_at,
  };
}

function camelNotification(n: any): Notification {
  return {
    id: n.id,
    formId: n.form_id,
    userId: n.user_id,
    message: n.message,
    isRead: n.is_read === 1 || n.is_read === true,
    createdAt: n.created_at,
  };
}

function camelBatchResult(r: any): BatchResult {
  let err: string | null = r.error ?? null;
  if (err && err.startsWith("BadRequest: ")) err = err.slice("BadRequest: ".length);
  if (err && err.startsWith("Conflict: ")) err = err.slice("Conflict: ".length);
  if (err && err.startsWith("Forbidden: ")) err = "unauthorized";
  return {
    id: r.id,
    success: r.success,
    error: err as any,
  };
}

export async function login(username: string, password: string): Promise<{ token: string; user: User }> {
  const res = await request<any>("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ username, password }),
  });
  return { token: res.token, user: camelUser(res.user) };
}

export async function fetchForms(params?: Record<string, string>): Promise<{ list: InspectionForm[]; total: number }> {
  const qs = params ? "?" + new URLSearchParams(params).toString() : "";
  const res = await request<any>(`/api/inspections${qs}`);
  return {
    list: res.list.map(camelForm),
    total: res.total,
  };
}

export async function fetchFormDetail(id: number): Promise<InspectionDetail> {
  const res = await request<any>(`/api/inspections/${id}`);
  return {
    form: camelForm(res.form),
    items: res.items.map(camelItemGroup),
    supplements: res.supplements.map((p: any) => camelSupplement(p.supplement || p)),
    statusHistory: res.status_history.map(camelLog),
    anomalyRecords: res.anomaly_records.map(camelAnomaly),
  };
}

export async function submitAction(
  id: number,
  action: string,
  data?: Record<string, unknown>,
  version?: number
): Promise<{ success: boolean; form: InspectionForm }> {
  const res = await request<any>(`/api/inspections/${id}/action`, {
    method: "POST",
    body: JSON.stringify({ action, data, version }),
  });
  return { success: res.success, form: camelForm(res.form) };
}

export async function batchAction(
  ids: number[],
  action: string,
  data?: Record<string, unknown>,
  versions?: Record<number, number>
): Promise<{ results: BatchResult[] }> {
  const res = await request<any>("/api/inspections/batch", {
    method: "POST",
    body: JSON.stringify({ ids, action, data, versions }),
  });
  return { results: res.results.map(camelBatchResult) };
}

export async function addSupplement(
  id: number,
  supplementType: string,
  itemId: number | null,
  supplementValue: string,
  supplementReason: string
): Promise<{ success: boolean }> {
  return request<any>(`/api/inspections/${id}/supplement`, {
    method: "POST",
    body: JSON.stringify({
      supplement_type: supplementType,
      item_id: itemId,
      supplement_value: supplementValue,
      supplement_reason: supplementReason,
    }),
  });
}

export async function fetchNotifications(): Promise<{ list: Notification[] }> {
  const res = await request<any>("/api/notifications");
  return { list: res.list.map(camelNotification) };
}

export async function markNotificationRead(id: number): Promise<{ success: boolean }> {
  return request<any>(`/api/notifications/${id}/read`, { method: "PUT" });
}

export async function fetchStatistics(): Promise<StatisticsResponse> {
  const res = await request<any>("/api/statistics");
  return {
    byStatus: res.by_status,
    byStation: res.by_station,
    recentAnomalies: res.recent_anomalies.map(camelAnomaly),
  };
}

export async function exportCsv(params?: Record<string, string>): Promise<Blob> {
  const token = getToken();
  const headers: Record<string, string> = {};
  if (token) headers["Authorization"] = `Bearer ${token}`;
  const qs = params ? "?" + new URLSearchParams(params).toString() : "";
  const res = await fetch(`${BASE_URL}/api/export${qs}`, { headers });
  if (!res.ok) throw new Error("导出失败");
  return res.blob();
}
