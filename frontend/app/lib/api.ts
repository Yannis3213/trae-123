import type {
  LoginRequest,
  LoginResponse,
  UserInfo,
  Receivable,
  PaginatedResponse,
  StatisticsResponse,
  StatusUpdateRequest,
  BatchStatusUpdateRequest,
  BatchStatusUpdateResponse,
  PermissionInfoResponse,
  BatchImport,
  BatchItem,
  BatchImportRequest,
  AuditTrail,
} from "./types";

const API_BASE_URL = "http://localhost:8007/api";

function getToken(): string | null {
  if (typeof window !== "undefined") {
    return localStorage.getItem("token");
  }
  return null;
}

export function setToken(token: string) {
  if (typeof window !== "undefined") {
    localStorage.setItem("token", token);
  }
}

export function clearToken() {
  if (typeof window !== "undefined") {
    localStorage.removeItem("token");
  }
}

async function request<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string>),
  };

  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers,
  });

  if (!response.ok) {
    const errorText = await response.text().catch(() => "");
    throw new Error(
      `Request failed: ${response.status} ${response.statusText} - ${errorText}`
    );
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return response.json();
}

export const authApi = {
  login(data: LoginRequest): Promise<LoginResponse> {
    return request<LoginResponse>("/auth/login", {
      method: "POST",
      body: JSON.stringify(data),
    });
  },

  getCurrentUser(): Promise<UserInfo> {
    return request<UserInfo>("/auth/me");
  },
};

export const receivablesApi = {
  list(params: {
    page?: number;
    page_size?: number;
    status?: string;
    keyword?: string;
    customer_name?: string;
    receivable_type?: string;
  } = {}): Promise<PaginatedResponse<Receivable>> {
    const searchParams = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== "") {
        searchParams.append(key, String(value));
      }
    });
    const queryString = searchParams.toString();
    return request<PaginatedResponse<Receivable>>(
      `/receivables/${queryString ? "?" + queryString : ""}`
    );
  },

  get(id: string): Promise<Receivable> {
    return request<Receivable>(`/receivables/${id}`);
  },

  create(data: {
    customer_name: string;
    amount: number;
    due_date: string;
    customer_id?: string;
    currency?: string;
    contract_no?: string;
    invoice_no?: string;
    receivable_type?: string;
    business_unit?: string;
    remark?: string;
  }): Promise<Receivable> {
    return request<Receivable>("/receivables/", {
      method: "POST",
      body: JSON.stringify(data),
    });
  },

  updateStatus(
    id: string,
    data: StatusUpdateRequest
  ): Promise<Receivable> {
    return request<Receivable>(`/receivables/${id}/status`, {
      method: "PUT",
      body: JSON.stringify(data),
    });
  },

  statistics(): Promise<StatisticsResponse> {
    return request<StatisticsResponse>("/receivables/statistics");
  },

  batchUpdateStatus(
    data: BatchStatusUpdateRequest
  ): Promise<BatchStatusUpdateResponse> {
    return request<BatchStatusUpdateResponse>("/receivables/batch-status", {
      method: "POST",
      body: JSON.stringify(data),
    });
  },

  getPermissions(): Promise<PermissionInfoResponse> {
    return request<PermissionInfoResponse>("/receivables/permissions");
  },
};

export const batchApi = {
  import(data: BatchImportRequest): Promise<BatchImport> {
    return request<BatchImport>("/batch/import", {
      method: "POST",
      body: JSON.stringify(data),
    });
  },

  results(params: {
    page?: number;
    page_size?: number;
  } = {}): Promise<PaginatedResponse<BatchImport>> {
    const searchParams = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined) {
        searchParams.append(key, String(value));
      }
    });
    const queryString = searchParams.toString();
    return request<PaginatedResponse<BatchImport>>(
      `/batch/results${queryString ? "?" + queryString : ""}`
    );
  },

  detail(
    id: string,
    params: {
      page?: number;
      page_size?: number;
      status?: string;
    } = {}
  ): Promise<PaginatedResponse<BatchItem>> {
    const searchParams = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== "") {
        searchParams.append(key, String(value));
      }
    });
    const queryString = searchParams.toString();
    return request<PaginatedResponse<BatchItem>>(
      `/batch/${id}/items${queryString ? "?" + queryString : ""}`
    );
  },
};

export const auditApi = {
  getTrail(
    receivableId: string,
    params: {
      page?: number;
      page_size?: number;
    } = {}
  ): Promise<PaginatedResponse<AuditTrail>> {
    const searchParams = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined) {
        searchParams.append(key, String(value));
      }
    });
    const queryString = searchParams.toString();
    return request<PaginatedResponse<AuditTrail>>(
      `/audit/${receivableId}${queryString ? "?" + queryString : ""}`
    );
  },
};
