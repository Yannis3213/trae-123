// API 请求封装 + 类型定义（Preact/Fresh 版本）
import { getAuthToken, clearAuth } from "./auth.ts";

export const API_BASE_URL = "http://localhost:8004";

export type OrderStatus = "待分派" | "已转办" | "已回访";
export type OrderType = "正常" | "缺材料" | "逾期" | "退回补正" | "状态冲突";
export type UserRole = "库管员" | "仓储主管" | "运营经理";

export const STATUS_COLORS: Record<OrderStatus, string> = {
  "待分派": "bg-blue-50 text-blue-700 border-blue-200",
  "已转办": "bg-purple-50 text-purple-700 border-purple-200",
  "已回访": "bg-green-50 text-green-700 border-green-200",
};

export const TYPE_COLORS: Record<OrderType, string> = {
  "正常": "bg-green-50 text-green-700 border-green-200",
  "缺材料": "bg-amber-50 text-amber-700 border-amber-200",
  "逾期": "bg-red-50 text-red-700 border-red-200",
  "退回补正": "bg-indigo-50 text-indigo-700 border-indigo-200",
  "状态冲突": "bg-orange-50 text-orange-700 border-orange-200",
};

export const IMPORT_STATUS_COLORS: Record<string, string> = {
  success: "bg-green-100 text-green-800 border-green-300",
  partial: "bg-amber-100 text-amber-800 border-amber-300",
  failed: "bg-red-100 text-red-800 border-red-300",
  processing: "bg-blue-100 text-blue-800 border-blue-300",
};

export interface CurrentUser {
  id: number;
  username: string;
  real_name: string;
  role: UserRole;
}

export interface ReturnOrder {
  id: number;
  order_no: string;
  order_type: OrderType;
  status: OrderStatus;
  version: number;
  customer_name: string;
  product_name: string;
  product_sku: string;
  quantity: number;
  current_handler?: CurrentUser | null;
  created_at: string;
  updated_at: string;
}

export interface ProcessingTrack {
  id: number;
  from_status: OrderStatus;
  to_status: OrderStatus;
  handler_id: number;
  handler_name: string;
  handler_role: UserRole;
  action: string;
  comment?: string | null;
  processed_at: string;
}

export interface Attachment {
  id: number;
  file_name: string;
  file_size: number;
  uploaded_at: string;
}

export interface ReturnOrderDetail extends ReturnOrder {
  return_reason?: string | null;
  warehouse_entry_evidence?: string | null;
  quality_evidence?: string | null;
  location_evidence?: string | null;
  location_code?: string | null;
  quality_result?: string | null;
  tracks: ProcessingTrack[];
  attachments: Attachment[];
  import_error?: string | null;
  corrected_from_import_detail_id?: number | null;
  corrected_from_batch_no?: string | null;
  corrected_from_row_number?: number | null;
}

export interface CorrectedOrder {
  id: number;
  order_no: string;
  status: string;
  order_type: string;
  created_at: string;
}

export interface ImportDetail {
  id: number;
  row_number: number;
  order_no: string;
  success: boolean;
  error_message?: string | null;
  order_id?: number | null;
  customer_name?: string | null;
  product_name?: string | null;
  product_sku?: string | null;
  quantity?: number | null;
  return_reason?: string | null;
  order_type?: string | null;
  corrected_by_name?: string | null;
  corrected_at?: string | null;
}

export interface ImportDetailFull {
  id: number;
  batch_import_id: number;
  batch_no: string;
  row_number: number;
  order_no: string;
  success: boolean;
  error_message?: string | null;
  order_id?: number | null;
  customer_name?: string | null;
  product_name?: string | null;
  product_sku?: string | null;
  quantity?: number | null;
  return_reason?: string | null;
  order_type?: string | null;
  raw_data?: string | null;
  corrected_by_id?: number | null;
  corrected_by_name?: string | null;
  corrected_at?: string | null;
  corrected_orders: CorrectedOrder[];
}

export interface BatchImport {
  id: number;
  batch_no: string;
  file_name: string;
  total_count: number;
  success_count: number;
  failed_count: number;
  status: string;
  imported_by_name: string;
  imported_at: string;
}

export interface BatchImportFull extends BatchImport {
  details: ImportDetail[];
}

export interface OrderStatistics {
  total: number;
  by_status: Record<string, number>;
  by_type: Record<string, number>;
}

export interface ApiResponse<T> {
  success: boolean;
  message?: string;
  data: T;
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export async function apiRequest<T>(
  url: string,
  options: {
    method?: string;
    body?: BodyInit | null;
    headers?: Record<string, string>;
  } = {}
): Promise<ApiResponse<T>> {
  const token = getAuthToken();
  const headers: Record<string, string> = {
    Accept: "application/json",
    ...(options.headers || {}),
  };

  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  if (
    options.body &&
    typeof options.body === "string" &&
    !headers["Content-Type"]
  ) {
    headers["Content-Type"] = "application/json";
  }

  const fullUrl = url.startsWith("http") ? url : `${API_BASE_URL}${url}`;
  const res = await fetch(fullUrl, {
    method: options.method || "GET",
    headers,
    body: options.body || undefined,
  });

  let data: any;
  try {
    data = await res.json();
  } catch {
    data = { success: false, message: `HTTP ${res.status}` };
  }

  if (res.status === 401) {
    clearAuth();
    if (typeof window !== "undefined") {
      window.location.href = "/login";
    }
    throw new ApiError(data?.message || "登录已过期，请重新登录", 401);
  }

  if (res.status === 403) {
    throw new ApiError(data?.detail || data?.message || "无权限操作", 403);
  }

  if (res.status === 409) {
    throw new ApiError(data?.detail || data?.message || "状态冲突，请刷新后重试", 409);
  }

  if (!res.ok && res.status >= 400) {
    throw new ApiError(
      data?.detail || data?.message || `请求失败 (HTTP ${res.status})`,
      res.status
    );
  }

  return data as ApiResponse<T>;
}
