import {
  Outlet,
  createRootRoute,
  HeadContent,
  Scripts,
} from "@tanstack/react-router";
import { useAuth } from "~/lib/auth-context";

function AppLayout() {
  const { currentUser, users, loading, switchRole } = useAuth();

  return (
    <div className="app-root">
      <header className="app-header">
        <div className="app-title">
          <span className="dot" />
          <span>SaaS客户成功团队 - 月底集中续费处理系统</span>
        </div>
        <div className="header-right">
          <div className="role-switcher">
            <span style={{ fontSize: "13px", opacity: 0.9 }}>角色切换：</span>
            <select
              value={currentUser?.username || ""}
              disabled={loading}
              onChange={(e) => switchRole(e.target.value)}
            >
              {users.map((u) => (
                <option key={u.username} value={u.username}>
                  {u.display_name} · {u.role_display}
                </option>
              ))}
            </select>
          </div>
          {currentUser && (
            <div className="current-user-badge">
              👤 {currentUser.display_name}
            </div>
          )}
        </div>
      </header>
      <main className="app-body">
        <Outlet />
      </main>
    </div>
  );
}

export const Route = createRootRoute({
  component: Root,
});

function Root() {
  return (
    <RootDocument>
      <AppLayout />
    </RootDocument>
  );
}

function RootDocument({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>续费任务处理系统</title>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}
