import type {
  LoginRequest,
  User,
  ServiceTicket,
  TicketListParams,
  CreateTicketRequest,
  UpdateTicketRequest,
  ProcessTicketRequest,
  VerifyTicketRequest,
  ReturnTicketRequest,
  CorrectTicketRequest,
  AuditTrail,
  BatchImportRequest,
  BatchImportResult,
  BatchImport,
  RetryBatchRequest,
} from './types';

const BASE_URL = '/api';

function getHeaders(): Record<string, string> {
  return {
    'Content-Type': 'application/json',
  };
}

async function request<T>(
  url: string,
  options: RequestInit = {}
): Promise<T> {
  const fullUrl = `${BASE_URL}${url}`;
  const config: RequestInit = {
    ...options,
    headers: {
      ...getHeaders(),
      ...(options.headers || {}),
    },
  };

  try {
    const response = await fetch(fullUrl, config);

    if (!response.ok) {
      let errorMessage = `HTTP ${response.status}: ${response.statusText}`;
      try {
        const errorData = await response.json();
        if (errorData.error || errorData.message) {
          errorMessage = errorData.error || errorData.message;
        }
      } catch {
        try {
          const text = await response.text();
          if (text) {
            errorMessage = text;
          }
        } catch {
        }
      }
      throw new Error(errorMessage);
    }

    if (response.status === 204) {
      return undefined as T;
    }

    const contentType = response.headers.get('content-type');
    if (contentType && contentType.includes('application/json')) {
      return (await response.json()) as T;
    }
    return (await response.text()) as unknown as T;
  } catch (error) {
    if (error instanceof Error) {
      throw error;
    }
    throw new Error('Network request failed');
  }
}

function buildQueryString(params: Record<string, unknown>): string {
  const searchParams = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') {
      searchParams.append(key, String(value));
    }
  });
  const qs = searchParams.toString();
  return qs ? `?${qs}` : '';
}

export const apiClient = {
  login(data: LoginRequest): Promise<User> {
    return request<User>('/auth/login', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  getUsers(): Promise<User[]> {
    return request<User[]>('/users');
  },

  getTickets(params?: TicketListParams): Promise<ServiceTicket[]> {
    const qs = params ? buildQueryString(params as Record<string, unknown>) : '';
    return request<ServiceTicket[]>(`/tickets${qs}`);
  },

  getTicket(id: string): Promise<ServiceTicket> {
    return request<ServiceTicket>(`/tickets/${id}`);
  },

  createTicket(data: CreateTicketRequest): Promise<ServiceTicket> {
    return request<ServiceTicket>('/tickets', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  updateTicket(id: string, data: UpdateTicketRequest): Promise<ServiceTicket> {
    return request<ServiceTicket>(`/tickets/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },

  processTicket(id: string, data: ProcessTicketRequest): Promise<ServiceTicket[]> {
    return request<ServiceTicket[]>(`/tickets/${id}/process`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },

  verifyTicket(id: string, data: VerifyTicketRequest): Promise<ServiceTicket> {
    return request<ServiceTicket>(`/tickets/${id}/verify`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },

  returnTicket(id: string, data: ReturnTicketRequest): Promise<ServiceTicket> {
    return request<ServiceTicket>(`/tickets/${id}/return`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },

  correctTicket(id: string, data: CorrectTicketRequest): Promise<ServiceTicket> {
    return request<ServiceTicket>(`/tickets/${id}/correct`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },

  archiveTicket(id: string): Promise<ServiceTicket> {
    return request<ServiceTicket>(`/tickets/${id}/archive`, {
      method: 'PUT',
    });
  },

  getAuditTrail(id: string): Promise<AuditTrail[]> {
    return request<AuditTrail[]>(`/tickets/${id}/audit`);
  },

  batchImport(data: BatchImportRequest): Promise<BatchImportResult> {
    return request<BatchImportResult>('/batch-import', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  getBatchImports(): Promise<BatchImport[]> {
    return request<BatchImport[]>('/batch-import');
  },

  getBatchImport(id: string): Promise<BatchImportResult> {
    return request<BatchImportResult>(`/batch-import/${id}`);
  },

  retryBatchItem(batchId: string, itemId: string, data: RetryBatchRequest): Promise<BatchImportResult> {
    return request<BatchImportResult>(`/batch-import/${batchId}/retry/${itemId}`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  retryBatchAll(batchId: string, data: RetryBatchRequest): Promise<BatchImportResult> {
    return request<BatchImportResult>(`/batch-import/${batchId}/retry-all`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },
};
