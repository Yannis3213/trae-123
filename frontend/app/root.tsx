import {
  Links,
  Meta,
  Outlet,
  Scripts,
  ScrollRestoration,
  useNavigate,
  useLocation,
} from "@remix-run/react";
import { useEffect, useState } from "react";
import "~/styles/app.css";
import { roleLabels } from "~/api";
import type { UserInfo } from "~/api";
import { clearToken } from "~/api";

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
        {children}
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  );
}

export default function App() {
  const [user, setUser] = useState<UserInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    const token = localStorage.getItem("token");
    const userStr = localStorage.getItem("user");
    
    if (token && userStr) {
      try {
        setUser(JSON.parse(userStr));
      } catch (e) {
        console.error(e);
      }
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    if (!loading) {
      const token = localStorage.getItem("token");
      if (!token && location.pathname !== "/login") {
        navigate("/login");
      } else if (token && location.pathname === "/login") {
        navigate("/");
      }
    }
  }, [loading, location.pathname, navigate]);

  const handleLogout = () => {
    clearToken();
    localStorage.removeItem("user");
    setUser(null);
    navigate("/login");
  };

  if (loading) {
    return <div style={{ padding: 40, textAlign: "center" }}>加载中...</div>;
  }

  if (!user && location.pathname === "/login") {
    return <Outlet />;
  }

  if (!user) {
    return null;
  }

  const menuItems = [
    { key: "/", label: "订单队列", icon: "📋" },
    { key: "/month-end", label: "月底集中处理", icon: "📅" },
  ];

  return (
    <div className="layout">
      <header className="header">
        <div className="header-title">🏠 家政服务平台 - 月底集中处理订单系统</div>
        <div className="header-user">
          <span className="role-tag">{roleLabels[user.role]}</span>
          <span>{user.name}</span>
          <button
            className="btn btn-default btn-sm"
            onClick={handleLogout}
            style={{ color: "#fff", borderColor: "rgba(255,255,255,0.3)", background: "transparent" }}
          >
            退出
          </button>
        </div>
      </header>
      <div className="main-container">
        <aside className="sidebar">
          <ul className="sidebar-menu">
            {menuItems.map((item) => (
              <li key={item.key}>
                <a
                  href={item.key}
                  onClick={(e) => {
                    e.preventDefault();
                    navigate(item.key);
                  }}
                  className={location.pathname === item.key ? "active" : ""}
                >
                  {item.icon} {item.label}
                </a>
              </li>
            ))}
          </ul>
        </aside>
        <main className="content">
          <Outlet context={{ user, setUser }} />
        </main>
      </div>
    </div>
  );
}
