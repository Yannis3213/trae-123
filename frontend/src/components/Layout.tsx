import { A, useLocation, useNavigate } from "@solidjs/router";
import { useAuth } from "~/api";
import { Show } from "solid-js";

export default function Layout(props: { children: any }) {
  const auth = useAuth();
  const location = useLocation();
  const nav = useNavigate();

  function isActive(path: string) {
    return location.pathname === path || location.pathname.startsWith(path + "/");
  }

  return (
    <div class="app-layout">
      <header class="app-header">
        <h1>食品检测机构-批量导入后校验复检记录系统</h1>
        <div class="user-info">
          <Show when={auth.user()}>
            <span>{auth.user()?.real_name}</span>
            <span class="role-badge">{auth.user()?.role_label}</span>
          </Show>
          <button
            onClick={() => {
              auth.logout();
              nav("/login");
            }}
          >
            退出登录
          </button>
        </div>
      </header>
      <nav class="app-nav">
        <A href="/" class={isActive("/") && location.pathname === "/" ? "active" : ""}>工作台</A>
        <A href="/records" class={isActive("/records") ? "active" : ""}>复检记录</A>
        <A href="/import" class={isActive("/import") ? "active" : ""}>批量导入</A>
        <A href="/batches" class={isActive("/batches") ? "active" : ""}>导入批次</A>
      </nav>
      <main class="app-main">{props.children}</main>
    </div>
  );
}
