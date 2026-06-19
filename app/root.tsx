import { Links, Meta, Outlet, Scripts, ScrollRestoration, useNavigate, useLocation } from "@remix-run/react";
import { AuthProvider, useAuth } from "./utils/auth";
import { ROLE_CONFIG } from "./utils/constants";
import stylesheet from "./styles/global.css?url";

export function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <Meta />
        <Links />
      </head>
      <body>
        <AuthProvider>{children}</AuthProvider>
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  );
}

export default function App() {
  return (
    <AppShell>
      <Outlet />
    </AppShell>
  );
}

function AppShell({ children }) {
  const { user, logout, loading, roleLabel } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  if (loading) {
    return <div style={{ display: "flex", alignItems: "center", justifyContent: "center", height: "100vh" }}>加载中...</div>;
  }

  if (!user) {
    if (location.pathname !== "/login") {
      navigate("/login");
    }
    return <>{children}</>;
  }

  const navItems = [
    { path: "/", label: "工作台", icon: "📊" },
    { path: "/renewal-tasks", label: "续费任务", icon: "📋" },
    { path: "/renewal-tasks/batch", label: "批量导入", icon: "📤" },
  ];

  return (
    <div className="layout">
      <div className="sidebar">
        <div className="sidebar-brand">社区健身房<br />续费任务管理</div>
        <div className="sidebar-nav">
          {navItems.map((item) => (
            <a
              key={item.path}
              href={item.path}
              className={location.pathname === item.path || (item.path !== "/" && location.pathname.startsWith(item.path)) ? "active" : ""}
              onClick={(e) => { e.preventDefault(); navigate(item.path); }}
            >
              <span>{item.icon}</span>
              <span>{item.label}</span>
            </a>
          ))}
        </div>
        <div className="sidebar-user">
          <div>{user.name}</div>
          <span className="role-tag" style={{ background: ROLE_CONFIG[user.role]?.color || "#666" }}>
            {roleLabel(user.role)}
          </span>
          <br />
          <button className="logout-btn" onClick={() => { logout(); navigate("/login"); }}>退出登录</button>
        </div>
      </div>
      <div className="main-content">{children}</div>
    </div>
  );
}

export function links() {
  return [{ rel: "stylesheet", href: stylesheet }];
}
