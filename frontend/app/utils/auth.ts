import { post, get } from "./api";
import { TOKEN_KEY, USER_KEY } from "./constants";
import type { LoginRequest, LoginResponse, User } from "./types";
import { handleApiError } from "./api";

export function getToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(TOKEN_KEY, token);
}

export function removeToken(): void {
  if (typeof window === "undefined") return;
  localStorage.removeItem(TOKEN_KEY);
}

export function getCurrentUser(): User | null {
  if (typeof window === "undefined") return null;
  const userStr = localStorage.getItem(USER_KEY);
  if (!userStr) return null;
  try {
    return JSON.parse(userStr) as User;
  } catch {
    return null;
  }
}

export function setCurrentUser(user: User): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(USER_KEY, JSON.stringify(user));
}

export function removeCurrentUser(): void {
  if (typeof window === "undefined") return;
  localStorage.removeItem(USER_KEY);
}

export function isAuthenticated(): boolean {
  return !!getToken();
}

export async function login(data: LoginRequest): Promise<LoginResponse> {
  const response = await post<LoginResponse>("/auth/login", data);
  if (response.access_token) {
    setToken(response.access_token);
    if (response.user) {
      setCurrentUser(response.user);
    }
  }
  return response;
}

export async function fetchCurrentUser(): Promise<User> {
  const response = await get<User>("/auth/me");
  if (response && response.id) {
    setCurrentUser(response);
  }
  return response;
}

export async function logout(): Promise<void> {
  try {
    await post<void>("/auth/logout");
  } catch {
    // ignore error
  } finally {
    removeToken();
    removeCurrentUser();
  }
}

export function clearAuth(): void {
  removeToken();
  removeCurrentUser();
}
