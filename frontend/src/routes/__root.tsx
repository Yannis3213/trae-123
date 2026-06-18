import React from "react";
import {
  createRootRoute,
  HeadContent,
  Outlet,
  Scripts,
  Link,
} from "@tanstack/react-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AuthProvider, useAuth } from "../lib/auth";
import { ROLE_MAP } from "../lib/constants";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 30,
      refetchOnWindowFocus: false,
    },
  },
});

function RootLayoutInner() {
  const { user, users, switchUser, loading } = useAuth();

  return (
    <div style={{ minHeight: "100vh", background: "#f5f5f7" }}>
      <header
        style={{
          background: "#1a1a2e",
          color: "#fff",
          padding: "14px 24px",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: 12,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
          <Link
            to="/"
            style={{
              color: "#fff",
              textDecoration: "none",
              fontSize: 16,
              fontWeight: 600,
            }}
          >
            派出所-批量导入后校验线索核查单系统
          </Link>
          <nav style={{ display: "flex", gap: 12 }}>
            <Link
              to="/"
              activeProps={{ style: { background: "rgba(255,255,255,0.2)" } }}
              style={{
                color: "#fff",
                textDecoration: "none",
                padding: "6px 14px",
                borderRadius: 4,
                fontSize: 13,
              }}
            >
              角色队列
            </Link>
            <Link
              to="/batch"
              activeProps={{ style: { background: "rgba(255,255,255,0.2)" } }}
              style={{
                color: "#fff",
                textDecoration: "none",
                padding: "6px 14px",
                borderRadius: 4,
                fontSize: 13,
              }}
            >
              批量结果
            </Link>
          </nav>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 13 }}>
          <span style={{ opacity: 0.8 }}>当前角色:</span>
          {loading ? (
            <span>加载中...</span>
          ) : (
            <select
              value={user?.id || ""}
              onChange={(e) => switchUser(e.target.value)}
              style={{
                padding: "4px 10px",
                borderRadius: 4,
                border: "none",
                fontSize: 13,
                background: "rgba(255,255,255,0.15)",
                color: "#fff",
              }}
            >
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.display_name} ({ROLE_MAP[u.role] || u.role})
                </option>
              ))}
            </select>
          )}
        </div>
      </header>
      <main style={{ padding: 20, maxWidth: 1400, margin: "0 auto" }}>
        <Outlet />
      </main>
    </div>
  );
}

export const Route = createRootRoute({
  head: () => ({
    meta: [
      {
        charSet: "utf-8",
      },
      {
        name: "viewport",
        content: "width=device-width, initial-scale=1",
      },
      {
        title: "派出所-批量导入后校验线索核查单系统",
      },
    ],
  }),
  component: () => (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <HeadContent />
        <RootLayoutInner />
        <Scripts />
      </AuthProvider>
    </QueryClientProvider>
  ),
});
