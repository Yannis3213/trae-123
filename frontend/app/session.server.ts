import { createCookieSessionStorage, redirect } from "@remix-run/node";
import type { LoginResponse } from "~/api";

const SESSION_SECRET = "cold-chain-inspection-session-secret-2024";

export const sessionStorage = createCookieSessionStorage({
  cookie: {
    name: "cold_chain_session",
    secure: process.env.NODE_ENV === "production",
    secrets: [SESSION_SECRET],
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 8,
    httpOnly: true,
  },
});

export async function requireUserSession(request: Request) {
  const session = await sessionStorage.getSession(request.headers.get("Cookie"));
  const token = session.get("token") as string | undefined;
  const user = session.get("user") as LoginResponse["user"] | undefined;

  if (!token || !user) {
    throw redirect("/");
  }

  return { token, user };
}

export async function getUserSession(request: Request) {
  const session = await sessionStorage.getSession(request.headers.get("Cookie"));
  const token = session.get("token") as string | undefined;
  const user = session.get("user") as LoginResponse["user"] | undefined;
  return { token, user };
}

export async function createUserSession(data: LoginResponse, redirectTo: string) {
  const session = await sessionStorage.getSession();
  session.set("token", data.accessToken);
  session.set("user", data.user);

  return redirect(redirectTo, {
    headers: {
      "Set-Cookie": await sessionStorage.commitSession(session),
    },
  });
}

export async function destroyUserSession(request: Request) {
  const session = await sessionStorage.getSession(request.headers.get("Cookie"));
  return redirect("/", {
    headers: {
      "Set-Cookie": await sessionStorage.destroySession(session),
    },
  });
}
