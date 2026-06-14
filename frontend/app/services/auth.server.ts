import { createCookieSessionStorage, redirect, json, Session } from "@remix-run/node";
import type { User } from "~/utils/types";

const SESSION_SECRET = process.env.SESSION_SECRET || "immune-system-session-secret-2024-xyz";

export const sessionStorage = createCookieSessionStorage({
  cookie: {
    name: "immune_session",
    secrets: [SESSION_SECRET],
    sameSite: "lax",
    path: "/",
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    maxAge: 60 * 60 * 24,
  },
});

export type SessionPayload = {
  token: string;
  user: User;
};

export async function getSessionFromRequest(request: Request): Promise<Session> {
  return sessionStorage.getSession(request.headers.get("Cookie"));
}

export async function getSessionData(request: Request): Promise<SessionPayload | null> {
  const session = await getSessionFromRequest(request);
  const token = session.get("token");
  const user = session.get("user");
  if (!token || !user) return null;
  return { token, user: user as User };
}

export async function setSessionAndRedirect(
  request: Request,
  data: SessionPayload,
  redirectTo: string = "/"
) {
  const session = await getSessionFromRequest(request);
  session.set("token", data.token);
  session.set("user", data.user);
  return redirect(redirectTo, {
    headers: {
      "Set-Cookie": await sessionStorage.commitSession(session),
    },
  });
}

export async function setSessionAndJson(
  request: Request,
  data: SessionPayload,
  jsonData: any = { ok: true }
) {
  const session = await getSessionFromRequest(request);
  session.set("token", data.token);
  session.set("user", data.user);
  return json(jsonData, {
    headers: {
      "Set-Cookie": await sessionStorage.commitSession(session),
    },
  });
}

export async function clearSessionAndRedirect(
  request: Request,
  redirectTo: string = "/_login"
) {
  const session = await getSessionFromRequest(request);
  return redirect(redirectTo, {
    headers: {
      "Set-Cookie": await sessionStorage.destroySession(session),
    },
  });
}

export const API_BASE_URL = "http://localhost:8007/api";

export async function serverFetch<T>(
  request: Request,
  endpoint: string,
  options: RequestInit = {}
): Promise<T> {
  const session = await getSessionData(request);
  const token = session?.token;

  const res = await fetch(`${API_BASE_URL}${endpoint}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {}),
    },
  });

  const text = await res.text();
  let data: any;
  try {
    data = text ? JSON.parse(text) : { success: false, code: String(res.status), error: res.statusText };
  } catch (_) {
    throw new Error("响应格式错误");
  }

  if (!res.ok || !data.success) {
    throw new Error(data.error || data.message || `请求失败 (${res.status})`);
  }

  return data.data as T;
}
