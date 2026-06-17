import { A, useLocation } from "@solidjs/router";
import { Show, children as useChildren, type JSX } from "solid-js";
import { useAuth } from "~/lib/auth";

interface LayoutProps {
  children?: JSX.Element;
}

export function Layout(props: LayoutProps) {
  const { authState, logout } = useAuth();
  const location = useLocation();
  const children = useChildren(() => props.children);

  const isActive = (path: string) => {
    return location.pathname === path ? "active" : "";
  };

  const handleLogout = async () => {
    await logout();
    if (typeof window !== "undefined") {
      window.location.href = "/";
    }
  };

  return (
    <div>
      <nav class="nav">
        <div class="nav-container">
          <div class="nav-logo">法律服务中心 - 账单核验系统</div>
          <ul class="nav-menu">
            <li>
              <A href="/dashboard" class={isActive("/dashboard")}>
                工作台
              </A>
            </li>
            <li>
              <A href="/bills" class={isActive("/bills") || location.pathname.startsWith("/bills/") ? "active" : ""}>
                账单管理
              </A>
            </li>
            <li>
              <A href="/batch-import" class={isActive("/batch-import")}>
                批量导入
              </A>
            </li>
          </ul>
          <div class="nav-user">
            <div class="nav-user-info">
              <div class="nav-user-name">{authState().user?.full_name}</div>
              <div class="nav-user-role">{authState().user?.role_name}</div>
            </div>
            <button class="btn btn-outline" onClick={handleLogout}>
              退出登录
            </button>
          </div>
        </div>
      </nav>
      <main style="padding: 24px 0;">
        <div class="container">
          <Show when={children()}>
            {children()}
          </Show>
        </div>
      </main>
    </div>
  );
}
