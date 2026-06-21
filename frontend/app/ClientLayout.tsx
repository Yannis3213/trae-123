"use client";

import { AuthProvider, useAuth } from "@/lib/auth";
import { ReactNode, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { RoleType } from "@/lib/types";

const ROLES: RoleType[] = ["田间管理员", "农技员", "合作社主任"];
const PAGES = [
  { key: "records", name: "采收记录列表", href: "/records", icon: "📋" },
  { key: "create", name: "新建采收记录", href: "/records/new", icon: "➕" },
  { key: "logs", name: "操作记录", href: "/logs", icon: "📝" },
];

function LayoutInner({ children }: { children: ReactNode }) {
  const { user, users, login, effectiveRole, switchRole, loading } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const [showLogin, setShowLogin] = useState(false);
  const [username, setUsername] = useState("");
  const [toast, setToast] = useState<string | null>(null);
  const [toastType, setToastType] = useState<"success" | "error">("success");

  useEffect(() => {
    if (typeof window !== "undefined" && !loading && !user) {
      setShowLogin(true);
    }
  }, [user, loading]);

  const doLogin = async (uname?: string) => {
    const u = uname || username;
    if (!u) {
      showToast("请输入用户名", "error");
      return;
    }
    try {
      await login(u);
      setShowLogin(false);
      setUsername("");
      showToast("登录成功", "success");
    } catch (e: any) {
      showToast(e.message || "登录失败", "error");
    }
  };

  const showToast = (msg: string, type: "success" | "error" = "success") => {
    setToast(msg);
    setToastType(type);
    setTimeout(() => setToast(null), 2400);
  };

  if (loading) {
    return (
      <div className="page" style={{ alignItems: "center", justifyContent: "center" }}>
        <div style={{ color: "var(--gray-500)" }}>加载中…</div>
      </div>
    );
  }

  if (showLogin || !user) {
    return (
      <div className="login-wrap">
        <div className="login-card">
          <h1>🌾 月底集中处理采收记录</h1>
          <p className="sub">农业合作社采收记录全流程管理系统</p>
          <div className="form-field">
            <label>账号用户名</label>
            <input
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="请输入用户名"
              onKeyDown={(e) => e.key === "Enter" && doLogin()}
            />
          </div>
          <div style={{ marginTop: 16 }}>
            <button
              className="btn primary"
              style={{ width: "100%", padding: "10px" }}
              onClick={() => doLogin()}
            >
              登录系统
            </button>
          </div>
          <div className="demo-accounts">
            <h4>🎯 演示账号（点击快捷登录）</h4>
            {users.length ? (
              users.map((u) => (
                <div key={u.id} className="acc-row" onClick={() => doLogin(u.username)}>
                  <span>
                    {u.full_name} <span className="role">（{u.role}）</span>
                  </span>
                  <code style={{ color: "var(--primary)" }}>{u.username}</code>
                </div>
              ))
            ) : (
              <div style={{ fontSize: 12, color: "var(--gray-400)" }}>
                请先启动后端并初始化数据库
              </div>
            )}
          </div>
        </div>
        {toast && <div className={`toast ${toastType}`}>{toast}</div>}
      </div>
    );
  }

  return (
    <div className="page">
      <aside className="sidebar">
        <h1>🌾 采收管理</h1>
        <div className="subtitle">月底集中处理系统</div>
        {PAGES.map((p) => (
          <Link key={p.key} href={p.href}>
            <div
              className={`nav-item ${
                (pathname === p.href ||
                  (p.key === "records" && pathname.startsWith("/records/")))
                  ? "active"
                  : ""
              }`}
            >
              <span className="icon">{p.icon}</span>
              {p.name}
            </div>
          </Link>
        ))}
        <div className="sidebar-bottom">
          <div>当前身份：{effectiveRole}</div>
          <div style={{ marginTop: 4 }}>账号：{user.username}</div>
          <div style={{ marginTop: 14 }}>© 2026 农业合作社</div>
        </div>
      </aside>
      <div className="main">
        <div className="topbar">
          <div className="topbar-title">农业合作社 - 月底集中处理采收记录</div>
          <div className="topbar-right">
            <div className="role-switch">
              {ROLES.map((r) => (
                <button
                  key={r}
                  className={effectiveRole === r ? "active" : ""}
                  onClick={() => switchRole(r)}
                  title={`切换为${r}视角办理`}
                >
                  {r}
                </button>
              ))}
            </div>
            <div className="user-chip">
              <span className="avatar">{user.full_name.slice(-2)}</span>
              {user.full_name}
            </div>
            <button
              className="btn default"
              onClick={() => {
                setShowLogin(true);
                localStorage.removeItem("harvest_user");
                router.refresh();
              }}
            >
              切换账号
            </button>
          </div>
        </div>
        <div className="content">{children}</div>
      </div>
      {toast && <div className={`toast ${toastType}`}>{toast}</div>}
    </div>
  );
}

export default function ClientLayout({ children }: { children: ReactNode }) {
  return (
    <AuthProvider>
      <LayoutInner>{children}</LayoutInner>
    </AuthProvider>
  );
}
