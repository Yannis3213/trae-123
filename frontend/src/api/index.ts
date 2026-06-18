import { apiFetch, apiLogin as _apiLogin, setToken, setStoredUser, clearToken, getStoredUser, getToken } from "./client"
import type {
  User,
  RepairOrderListItem,
  RepairOrderDetail,
  ListResponse,
  QueryParams,
  DashboardStats,
  BatchActionReq,
  BatchResult,
  BatchResultItem,
  OrderStatus,
  Priority,
  WarningLevel,
  ReportSection,
  DispatchSection,
  VisitSection,
  Evidence,
  OperationLog,
  Role,
} from "../types"

export async function login(username: string, password: string): Promise<User> {
  const res = await _apiLogin(username, password)
  setToken(res.access_token)
  const me = await apiFetch<User>("/api/auth/me")
  setStoredUser(me)
  return me
}

export function logout() {
  clearToken()
}

export function getCurrentUser(): User | null {
  return getStoredUser()
}

export function refreshCurrentUser() {
  return apiFetch<User>("/api/auth/me").then((u) => {
    setStoredUser(u)
    return u
  })
}

export function listUsers() {
  return apiFetch<User[]>("/api/users")
}

function buildQuery(params: QueryParams): string {
  const usp = new URLSearchParams()
  if (params.page) usp.set("page", String(params.page))
  if (params.page_size) usp.set("page_size", String(params.page_size))
  if (params.keyword) usp.set("keyword", params.keyword)
  if (params.status?.length) usp.set("status", params.status.join(","))
  if (params.priority?.length) usp.set("priority", params.priority.join(","))
  if (params.warning_level?.length)
    usp.set("warning_level", params.warning_level.join(","))
  if (params.assigned_to_id) usp.set("assigned_to_id", String(params.assigned_to_id))
  if (params.created_by_id) usp.set("created_by_id", String(params.created_by_id))
  if (params.role_queue) usp.set("role_queue", params.role_queue)
  if (params.date_from) usp.set("date_from", params.date_from)
  if (params.date_to) usp.set("date_to", params.date_to)
  if (params.deadline_from) usp.set("deadline_from", params.deadline_from)
  if (params.deadline_to) usp.set("deadline_to", params.deadline_to)
  return usp.toString()
}

export function listOrders(params: QueryParams) {
  const qs = buildQuery(params)
  return apiFetch<ListResponse<RepairOrderListItem>>(
    `/api/orders${qs ? "?" + qs : ""}`
  )
}

export function getOrderDetail(id: number) {
  return apiFetch<RepairOrderDetail>(`/api/orders/${id}`)
}

export interface UpdateOrderReq {
  status?: OrderStatus
  priority?: Priority
  deadline?: string
  abnormal_reason?: string
  return_reason?: string
  report?: Partial<RepairOrderDetail["report"]>
  dispatch?: Partial<RepairOrderDetail["dispatch"]>
  visit?: Partial<RepairOrderDetail["visit"]>
  review_note?: string
  evidences?: any[]
}

export function updateOrder(id: number, data: UpdateOrderReq, version?: number) {
  return apiFetch<RepairOrderDetail>(`/api/orders/${id}`, {
    method: "PUT",
    body: JSON.stringify(data),
    expectVersion: version,
  })
}

export interface CreateOrderReq {
  priority: Priority
  deadline?: string
  abnormal_reason?: string
  return_reason?: string
  report: Partial<RepairOrderDetail["report"]> & {
    user_name: string
    user_phone: string
    user_address: string
  }
  evidences?: any[]
}

export function createOrder(data: CreateOrderReq) {
  return apiFetch<RepairOrderDetail>("/api/orders", {
    method: "POST",
    body: JSON.stringify(data),
  })
}

export function batchAction(data: BatchActionReq) {
  return apiFetch<BatchResult>("/api/orders/batch", {
    method: "POST",
    body: JSON.stringify(data),
  })
}

export function getDashboardStats() {
  return apiFetch<DashboardStats>("/api/orders/stats")
}

export { getToken }

export type {
  QueryParams,
  User,
  RepairOrderListItem,
  RepairOrderDetail,
  ListResponse,
  DashboardStats,
  BatchActionReq,
  BatchResult,
  OrderStatus,
  Priority,
  WarningLevel,
  ReportSection,
  DispatchSection,
  VisitSection,
  Evidence,
  OperationLog,
  BatchResultItem,
  Role,
}
