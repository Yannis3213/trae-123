// API client utilities
// Base URL for the backend API
export const API_BASE = "http://localhost:8004";

export interface UserInfo {
  id: string;
  username: string;
  role: string;
  real_name: string;
}

const ROLE_NAMES: Record<string, string> = {
  planner: "计调专员",
  guide_chief: "导游主管",
  operator: "运营负责人",
};

export const getRoleName = (role: string): string => ROLE_NAMES[role] || role;

let currentUser: UserInfo | null = null;

export function setCurrentUser(u: UserInfo | null) {
  currentUser = u;
  if (u) {
    try {
      document.cookie =
        "travel_session=" +
        btoa(encodeURIComponent(JSON.stringify(u))) +
        "; path=/";
    } catch {}
  } else {
    document.cookie = "travel_session=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT";
  }
}

export function getCurrentUser(): UserInfo | null {
  if (typeof window === "undefined") return null;
  if (currentUser) return currentUser;
  try {
    const m = document.cookie.match(/travel_session=([^;]+)/);
    if (m) {
      currentUser = JSON.parse(decodeURIComponent(atob(m[1])));
    }
  } catch {}
  return currentUser;
}

export function getAuthHeaders(): Record<string, string> {
  const u = getCurrentUser();
  const h: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (u) {
    h["X-User-ID"] = u.id;
    h["X-User-Role"] = u.role;
    h["X-Username"] = u.username;
    h["X-Real-Name"] = u.real_name;
  }
  return h;
}

export async function apiCall<T = any>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const res = await fetch(API_BASE + path, {
    ...options,
    headers: {
      ...getAuthHeaders(),
      ...(options.headers || {}),
    },
  });
  const text = await res.text();
  let data: any;
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { error: text };
  }
  if (!res.ok) {
    throw new Error(data?.error || `请求失败 (${res.status})`);
  }
  return data as T;
}

export const ORDER_STATUS = ["待派发", "处理中", "已关闭"];
export const STAGES = ["线路报价", "报名确认", "出团审核"];
export const VERIFY_STATUS = ["待核验", "已通过", "未通过"];

export function statusBadge(s: string): { cls: string; txt: string } {
  switch (s) {
    case "待派发": return { cls: "badge-amber", txt: "待派发" };
    case "处理中": return { cls: "badge-blue", txt: "处理中" };
    case "已关闭": return { cls: "badge-green", txt: "已关闭" };
    default: return { cls: "badge-gray", txt: s };
  }
}

export function verifyBadge(s: string): { cls: string; txt: string } {
  switch (s) {
    case "已通过": return { cls: "badge-green", txt: "已通过" };
    case "未通过": return { cls: "badge-red", txt: "未通过" };
    case "待核验": return { cls: "badge-amber", txt: "待核验" };
    default: return { cls: "badge-gray", txt: s };
  }
}

export function fmtDate(d: string | Date): string {
  if (!d) return "-";
  const dt = typeof d === "string" ? new Date(d) : d;
  if (isNaN(dt.getTime())) return String(d);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, "0");
  const day = String(dt.getDate()).padStart(2, "0");
  const hh = String(dt.getHours()).padStart(2, "0");
  const mm = String(dt.getMinutes()).padStart(2, "0");
  return `${y}-${m}-${day} ${hh}:${mm}`;
}

export function fmtMoney(v: number): string {
  if (v == null) return "-";
  return "¥" + Number(v).toLocaleString("zh-CN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
