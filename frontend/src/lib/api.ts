import type {
  Bill,
  BillStats,
  Evidence,
  ExceptionRecord,
  AuditLogEntry,
  BatchImportResult,
  User,
  BillsResponse,
  BillDetailResponse,
  StatsResponse,
  LoginResponse,
  EvidenceResponse,
  ExceptionsResponse,
  AuditsResponse,
  StatusUpdateResponse,
  BatchImportResponse,
} from "./types";

const API_BASE = "http://localhost:8006/api";

interface ApiRequestOptions extends RequestInit {
  headers?: Record<string, string>;
  skipContentType?: boolean;
}

async function request<T>(
  endpoint: string,
  options: ApiRequestOptions = {}
): Promise<T> {
  const token = localStorage.getItem("auth_token");
  const headers: Record<string, string> = {};

  if (!options.skipContentType) {
    headers["Content-Type"] = "application/json";
  }
  Object.assign(headers, options.headers || {});

  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  const response = await fetch(`${API_BASE}${endpoint}`, {
    ...options,
    headers,
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.message || `HTTP error! status: ${response.status}`);
  }

  return response.json();
}

export const api = {
  auth: {
    login(username: string, password: string): Promise<LoginResponse> {
      return request("/auth/login", {
        method: "POST",
        body: JSON.stringify({ username, password }),
      });
    },

    logout(): Promise<void> {
      localStorage.removeItem("auth_token");
      localStorage.removeItem("auth_user");
      return Promise.resolve();
    },

    getCurrentUser(): Promise<{ user: User; current_role: string; current_role_name: string }> {
      return request("/auth/me");
    },
  },

  bills: {
    list(params?: { status?: string; role?: string; search?: string }): Promise<BillsResponse> {
      const query = new URLSearchParams();
      if (params?.status) query.append("status", params.status);
      if (params?.role) query.append("role", params.role);
      if (params?.search) query.append("search", params.search);

      return request(`/legal-bills?${query.toString()}`);
    },

    get(id: string): Promise<BillDetailResponse> {
      return request(`/legal-bills/${id}`);
    },

    create(data: Partial<Bill>): Promise<{ bill_id: number; message: string; current_role: string; current_role_name: string }> {
      return request("/legal-bills", {
        method: "POST",
        body: JSON.stringify(data),
      });
    },

    updateStatus(
      id: string,
      data: {
        status: string;
        remark?: string;
      }
    ): Promise<StatusUpdateResponse> {
      return request(`/legal-bills/${id}/status`, {
        method: "PUT",
        body: JSON.stringify(data),
      });
    },

    stats(): Promise<StatsResponse> {
      return request("/dashboard/stats");
    },

    batchImport(bills: Partial<Bill>[], batchNo?: string): Promise<BatchImportResponse> {
      return request("/legal-bills/batch-import", {
        method: "POST",
        body: JSON.stringify({ bills, batch_no: batchNo }),
      });
    },
  },

  evidence: {
    list(billId: string): Promise<EvidenceResponse> {
      return request(`/legal-bills/${billId}/evidence`);
    },

    add(
      billId: string,
      data: {
        type: string;
        description: string;
        stage: string;
        difference?: string;
        file_name?: string;
        file?: File;
      }
    ): Promise<{ evidence: Evidence; message: string; current_role: string; current_role_name: string }> {
      if (data.file) {
        const formData = new FormData();
        formData.append("type", data.type);
        formData.append("description", data.description);
        formData.append("stage", data.stage);
        if (data.difference) formData.append("difference", data.difference);
        if (data.file_name) formData.append("file_name", data.file_name);
        formData.append("file", data.file);
        return request(`/legal-bills/${billId}/evidence`, {
          method: "POST",
          body: formData as unknown as BodyInit,
          skipContentType: true,
        });
      }
      return request(`/legal-bills/${billId}/evidence`, {
        method: "POST",
        body: JSON.stringify({
          type: data.type,
          description: data.description,
          stage: data.stage,
          difference: data.difference || "",
          file_name: data.file_name || "",
        }),
      });
    },
  },

  exceptions: {
    list(billId: string): Promise<ExceptionsResponse> {
      return request(`/legal-bills/${billId}/exceptions`);
    },

    add(
      billId: string,
      data: {
        field: string;
        original_value: string;
        corrected_value: string;
        reason: string;
        stage: string;
      }
    ): Promise<{ exception: ExceptionRecord; message: string; current_role: string; current_role_name: string }> {
      return request(`/legal-bills/${billId}/exceptions`, {
        method: "POST",
        body: JSON.stringify(data),
      });
    },
  },

  audit: {
    list(billId: string): Promise<AuditsResponse> {
      return request(`/legal-bills/${billId}/audits`);
    },
  },
};
