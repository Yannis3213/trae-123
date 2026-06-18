import type {
  ProductionTicket,
  AuditLog,
  TicketListResponse,
  AuditLogListResponse,
  TicketQueryParams,
  TicketUpdateRequest,
  BatchUpdateRequest,
  BatchUpdateResult,
} from "~/types";

const API_BASE_URL = "http://localhost:8005/api";

interface ApiOptions {
  method?: string;
  headers?: Record<string, string>;
  body?: unknown;
}

async function apiRequest<T>(endpoint: string, options: ApiOptions = {}): Promise<T> {
  const { method = "GET", headers = {}, body } = options;

  const config: RequestInit = {
    method,
    headers: {
      "Content-Type": "application/json",
      ...headers,
    },
  };

  if (body && method !== "GET") {
    config.body = JSON.stringify(body);
  }

  const url = `${API_BASE_URL}${endpoint}`;
  const response = await fetch(url, config);

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(errorText || `API 请求失败: ${response.status}`);
  }

  return (await response.json()) as T;
}

export async function getTickets(
  params: TicketQueryParams = {}
): Promise<TicketListResponse> {
  const searchParams = new URLSearchParams();

  if (params.status) searchParams.set("status", params.status);
  if (params.process_module) searchParams.set("process_module", params.process_module);
  if (params.warning_level) searchParams.set("warning_level", params.warning_level);
  if (params.responsible_person)
    searchParams.set("responsible_person", params.responsible_person);
  if (params.correction_type)
    searchParams.set("correction_type", params.correction_type);
  if (params.last_correction_operator)
    searchParams.set("last_correction_operator", params.last_correction_operator);
  if (params.version_min != null)
    searchParams.set("version_min", params.version_min.toString());
  if (params.version_max != null)
    searchParams.set("version_max", params.version_max.toString());
  if (params.keyword) searchParams.set("keyword", params.keyword);
  if (params.page) searchParams.set("page", params.page.toString());
  if (params.page_size) searchParams.set("page_size", params.page_size.toString());

  const queryString = searchParams.toString();
  const endpoint = queryString ? `/tickets?${queryString}` : "/tickets";

  return apiRequest<TicketListResponse>(endpoint);
}

export async function getTicketDetail(id: string): Promise<ProductionTicket> {
  return apiRequest<ProductionTicket>(`/tickets/${id}`);
}

export async function updateTicket(
  id: string,
  data: TicketUpdateRequest
): Promise<ProductionTicket> {
  return apiRequest<ProductionTicket>(`/tickets/${id}`, {
    method: "PUT",
    body: data,
  });
}

export async function batchUpdateTickets(
  data: BatchUpdateRequest
): Promise<BatchUpdateResult> {
  return apiRequest<BatchUpdateResult>("/tickets/batch", {
    method: "POST",
    body: data,
  });
}

export async function getAuditLogs(
  ticketId?: string,
  page = 1,
  pageSize = 20
): Promise<AuditLogListResponse> {
  const searchParams = new URLSearchParams();
  if (ticketId) searchParams.set("ticket_id", ticketId);
  searchParams.set("page", page.toString());
  searchParams.set("page_size", pageSize.toString());

  return apiRequest<AuditLogListResponse>(`/audit?${searchParams.toString()}`);
}

export async function getTicketAuditLogs(ticketId: string): Promise<AuditLog[]> {
  return apiRequest<AuditLog[]>(`/tickets/${ticketId}/audit`);
}

export async function exportTickets(
  params: TicketQueryParams = {}
): Promise<Blob> {
  const searchParams = new URLSearchParams();

  if (params.status) searchParams.set("status", params.status);
  if (params.process_module) searchParams.set("process_module", params.process_module);
  if (params.warning_level) searchParams.set("warning_level", params.warning_level);
  if (params.responsible_person)
    searchParams.set("responsible_person", params.responsible_person);
  if (params.correction_type)
    searchParams.set("correction_type", params.correction_type);
  if (params.last_correction_operator)
    searchParams.set("last_correction_operator", params.last_correction_operator);
  if (params.version_min != null)
    searchParams.set("version_min", params.version_min.toString());
  if (params.version_max != null)
    searchParams.set("version_max", params.version_max.toString());
  if (params.keyword) searchParams.set("keyword", params.keyword);

  const queryString = searchParams.toString();
  const endpoint = queryString
    ? `/tickets/export?${queryString}`
    : "/tickets/export";

  const response = await fetch(`${API_BASE_URL}${endpoint}`);
  if (!response.ok) {
    throw new Error("导出失败");
  }

  return response.blob();
}

export { API_BASE_URL };
