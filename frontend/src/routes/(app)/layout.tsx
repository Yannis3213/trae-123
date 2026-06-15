import { component$, Slot, useSignal, useTask$, $ } from "@builder.io/qwik";
import { useNavigate, useLocation, Link } from "@builder.io/qwik-city";
import { getStoredUser, logout, getRoleLabel, isAuthenticated } from "~/lib/auth";
import { getStatistics, type Statistics } from "~/lib/api";

export default component$(() => {
  const nav = useNavigate();
  const loc = useLocation();
  const user = useSignal(getStoredUser());
  const stats = useSignal<Statistics | null>(null);
  const error = useSignal("");

  useTask$(async () => {
    if (!isAuthenticated()) {
      nav("/");
      return;
    }
    try {
      stats.value = await getStatistics();
    } catch (e: any) {
      error.value = e.message;
    }
  });

  const handleLogout = $(() => {
    logout();
    nav("/");
  });

  const navItems = [
    { path: "/dashboard", label: "工作台", icon: "📊" },
    { path: "/orders", label: "巡检单列表", icon: "📋" },
    { path: "/batch", label: "批量处理", icon: "⚡" },
    { path: "/audit", label: "审计日志", icon: "📜" },
  ];

  if (!user.value) {
    return <div class="container"><p>加载中...</p></div>;
  }

  return (
    <div class="layout">
      <aside class="sidebar">
        <div class="sidebar-brand">🏋️ 健身房巡检系统</div>
        <ul class="sidebar-nav">
          {navItems.map((item) => (
            <li key={item.path}>
              <Link
                href={item.path}
                class={loc.url.pathname.startsWith(item.path) ? "active" : ""}
              >
                <span>{item.icon}</span>
                <span>{item.label}</span>
                {item.path === "/orders" && stats.value && (
                  <span style="margin-left: auto; background: #ef4444; color: white; padding: 2px 8px; border-radius: 10px; font-size: 11px;">
                    {stats.value.pending_correction + stats.value.under_review}
                  </span>
                )}
              </Link>
            </li>
          ))}
        </ul>

        <div style="position: absolute; bottom: 20px; left: 20px; right: 20px;">
          <div style="padding: 12px; background: #334155; border-radius: 8px;">
            <div style="font-size: 14px; font-weight: 500;">{user.value.name}</div>
            <div style="font-size: 12px; color: #94a3b8;">{getRoleLabel(user.value.role)}</div>
          </div>
        </div>
      </aside>

      <div class="main-content">
        <header class="header">
          <div>
            <h1 style="font-size: 20px; font-weight: 600;">
              {navItems.find((n) => loc.url.pathname.startsWith(n.path))?.label || "工作台"}
            </h1>
          </div>
          <div class="user-info">
            <div style="text-align: right;">
              <div style="font-weight: 500;">{user.value.name}</div>
              <div style="font-size: 12px; color: #64748b;">{getRoleLabel(user.value.role)}</div>
            </div>
            <button
              class="btn btn-secondary"
              style="padding: 6px 12px; font-size: 13px;"
              onClick$={() => {
                const confirmed = confirm("确定要切换角色吗？");
                if (confirmed) handleLogout();
              }}
            >
              🔄 切换角色
            </button>
          </div>
        </header>

        <main class="container">
          {error.value && <div class="alert alert-error">{error.value}</div>}
          <Slot />
        </main>
      </div>
    </div>
  );
});
