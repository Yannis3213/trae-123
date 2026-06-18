import { createEffect, createSignal, ParentProps } from "solid-js";
import { A, useLocation, useNavigate } from "@solidjs/router";
import { loadUser, clearToken, getToken } from "../api";
import type { User, BusinessLine } from "../types";

export const [currentUser, setCurrentUser] = createSignal<User | null>(null);

export const [activeLine, setActiveLine] = createSignal<BusinessLine | "all">("all");

export function useRequireAuth() {
  const nav = useNavigate();
  if (typeof window === "undefined") return;
  createEffect(() => {
    const token = getToken();
    const user = loadUser();
    if (!token || !user) {
      nav("/", { replace: true });
      return;
    }
    setCurrentUser(user);
  });
}

export default function AppLayout(props: ParentProps) {
  const location = useLocation();
  const nav = useNavigate();
  useRequireAuth();

  const user = currentUser();
  const pathname = location.pathname;

  function isActive(p: string) {
    if (p === "/dashboard") return pathname === "/dashboard" || pathname === "/";
    return pathname.startsWith(p);
  }

  function handleLogout() {
    clearToken();
    setCurrentUser(null);
    nav("/", { replace: true });
  }

  function navItemClass(p: string) {
    return "nav-item" + (isActive(p) ? " active" : "");
  }

  return (
    <div class="app-layout">
      <aside class="sidebar">
        <div class="sidebar-header">
          <div class="sidebar-logo">
            <span class="sidebar-logo-icon">政</span>
            <span>政务投诉单校验系统</span>
          </div>
          <div class="sidebar-title-small">批量导入 · 闭环办理</div>
        </div>

        <nav class="sidebar-nav">
          <div class="nav-group-title">工作台</div>
          <A href="/dashboard" class={navItemClass("/dashboard")}>
            <span class="nav-icon">📊</span>
            <span>概览看板</span>
          </A>

          <div class="nav-group-title">业务线</div>
          <A href="/complaints?line=群众投诉" class={pathname.includes("complaints") && activeLine() === "群众投诉" ? "nav-item active" : "nav-item"}>
            <span class="nav-icon">📣</span>
            <span>群众投诉</span>
          </A>
          <A href="/complaints?line=科室转办" class={pathname.includes("complaints") && activeLine() === "科室转办" ? "nav-item active" : "nav-item"}>
            <span class="nav-icon">🔄</span>
            <span>科室转办</span>
          </A>
          <A href="/complaints?line=回复销项" class={pathname.includes("complaints") && activeLine() === "回复销项" ? "nav-item active" : "nav-item"}>
            <span class="nav-icon">✅</span>
            <span>回复销项</span>
          </A>
          <A href="/complaints" class={pathname === "/complaints" && activeLine() === "all" ? "nav-item active" : "nav-item"}>
            <span class="nav-icon">📋</span>
            <span>投诉单全量</span>
          </A>

          <div class="nav-group-title">线下台账</div>
          <A href="/import" class={navItemClass("/import")}>
            <span class="nav-icon">📥</span>
            <span>批量导入</span>
          </A>
          <A href="/batches" class={navItemClass("/batches")}>
            <span class="nav-icon">📦</span>
            <span>批次管理</span>
          </A>
          <A href="/complaints?exception=1" class={pathname.includes("complaints") ? "nav-item" : "nav-item"}>
            <span class="nav-icon">⚠️</span>
            <span>异常入口</span>
          </A>
        </nav>

        <div class="sidebar-footer">
          <div class="user-info">
            <div class="user-avatar">{user?.real_name?.slice(0, 1) || "U"}</div>
            <div class="user-meta">
              <div class="user-name">{user?.real_name || "未登录"}</div>
              <div class="user-role">{user?.role_name || ""}</div>
            </div>
          </div>
          <button class="logout-btn" onClick={handleLogout}>退出</button>
        </div>
      </aside>

      <main class="main-content">{props.children}</main>
    </div>
  );
}
