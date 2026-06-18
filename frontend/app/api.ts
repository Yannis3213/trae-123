export const API_BASE_URL = "http://localhost:8002/api";

export interface LoginResponse {
  accessToken: string;
  user: {
    id: string;
    username: string;
    name: string;
    role: string;
    title: string;
  };
}

export type InspectionStatus = "待审核" | "退回补正" | "审核通过" | "已同步";
export type WarningLevel = "正常" | "临期" | "逾期";
export type SourceModule = "温度巡检" | "偏差处置" | "温控巡检单登记";

export interface ProcessingRecord {
  id: string;
  sourceModule: SourceModule;
  fromStatus: InspectionStatus;
  toStatus: InspectionStatus;
  remark?: string;
  evidenceUrl?: string;
  abnormalReason?: string;
  operatorId: string;
  operatorName: string;
  createdAt: string;
}

export interface Attachment {
  id: string;
  fileName: string;
  fileType: string;
  fileUrl: string;
  sourceModule: SourceModule;
  uploadedBy?: string;
  createdAt: string;
}

export interface AuditNote {
  id: string;
  content: string;
  operatorId: string;
  operatorName: string;
  noteType: string;
  createdAt: string;
}

export interface InspectionOrder {
  id: string;
  orderNo: string;
  status: InspectionStatus;
  inspectionDate: string;
  warehouseName: string;
  temperatureZone: string;
  targetTemperature: number;
  actualTemperature?: number;
  abnormalReason?: string;
  warningLevel: WarningLevel;
  dueDate?: string;
  responsiblePerson?: string;
  hasEvidence: boolean;
  temperatureInspectionMatched: boolean;
  deviationHandlingMatched: boolean;
  registrationMatched: boolean;
  hasStatusConflict: boolean;
  correctionNote?: string;
  createdBy: { name: string; id: string };
  attachments: Attachment[];
  processingRecords: ProcessingRecord[];
  auditNotes: AuditNote[];
  createdAt: string;
}

export interface MyQueue {
  pending: InspectionOrder[];
  inProgress: InspectionOrder[];
  done: InspectionOrder[];
}

export interface StatusAction {
  targetStatus: string;
  label: string;
}

export interface Permissions {
  editableMatchingModules: string[];
  canSubmitCorrection: boolean;
  availableStatusActions: StatusAction[];
  viewOnlyReason: string;
}

export interface InspectionOrderDetailResponse {
  order: InspectionOrder;
  permissions: Permissions;
}

export async function apiRequest<T>(
  endpoint: string,
  token: string,
  options: RequestInit = {}
): Promise<T> {
  const res = await fetch(`${API_BASE_URL}${endpoint}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
      ...(options.headers || {}),
    },
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({ message: res.statusText }));
    const error = new Error(err.message || `请求失败: ${res.status}`) as Error & { status: number };
    error.status = res.status;
    throw error;
  }

  if (res.status === 204) return undefined as T;
  return res.json();
}

export async function loginApi(username: string, password: string): Promise<LoginResponse> {
  const res = await fetch(`${API_BASE_URL}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, password }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ message: res.statusText }));
    throw new Error(err.message || "登录失败");
  }
  return res.json();
}
