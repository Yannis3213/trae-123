import { signal, computed } from "@preact/signals";

export interface CurrentUser {
  id: number;
  username: string;
  realName: string;
  role: string;
}

function getStoredUser(): CurrentUser | null {
  if (typeof localStorage === "undefined") return null;
  const stored = localStorage.getItem("currentUser");
  if (!stored) return null;
  try {
    return JSON.parse(stored);
  } catch {
    return null;
  }
}

function getStoredToken(): string {
  if (typeof localStorage === "undefined") return "";
  return localStorage.getItem("token") || "";
}

export const currentUser = signal<CurrentUser | null>(getStoredUser());
export const token = signal<string>(getStoredToken());

export const isLoggedIn = computed(() => !!token.value && !!currentUser.value);

export function login(userData: CurrentUser, tokenStr: string) {
  currentUser.value = userData;
  token.value = tokenStr;
  if (typeof localStorage !== "undefined") {
    localStorage.setItem("currentUser", JSON.stringify(userData));
    localStorage.setItem("token", tokenStr);
  }
}

export function logout() {
  currentUser.value = null;
  token.value = "";
  if (typeof localStorage !== "undefined") {
    localStorage.removeItem("currentUser");
    localStorage.removeItem("token");
  }
}
