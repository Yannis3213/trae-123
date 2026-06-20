import { Link, useLocation } from "@remix-run/react";
import { useState, useEffect } from "react";
import { roleMap } from "~/lib/api";

interface LayoutProps {
  children: React.ReactNode;
}

export default function AppLayout({ children }: LayoutProps) {
  const location = useLocation();
  const [user, setUser] = useState<{ name: string; role: string } | null>(null);

  useEffect(() => {
    const userName = localStorage.getItem("userName");
    const userRole = localStorage.getItem("userRole");
    if (userName && userRole) {
      setUser({ name: userName, role: userRole });
    }
  }, []);

  const handleLogout = () => {
    localStorage.removeItem("userId");
    localStorage.removeItem("userName");
    localStorage.removeItem("userRole");
    window.location.href = "/login";
  };

  const navItems = [
    { path: "/", label: "数据概览", icon: "📊" },
    { path: "/records", label: "收汇记录", icon: "📋" },
    { path: "/batches", label: "批量导入", icon: "📥" },
    { path: "/audit-trails", label: "审计轨迹", icon: "📝" },
  ];

  const isActive = (path: string) => {
    if (path === "/") {
      return location.pathname === "/";
    }
    return location.pathname.startsWith(path);
  };

  if (!user) {
    return <>{children}</>;
  }

  return (
    <div className="app-layout">
      <aside className="sidebar">
        <div className="sidebar-logo">收汇核销系统</div>
        <nav>
          <ul className="sidebar-nav">
            {navItems.map((item) => (
              <li key={item.path}>
                <Link
                  to={item.path}
                  className={`sidebar-nav-item ${isActive(item.path) ? "active" : ""}`}
                >
                  <span style={{ marginRight: "10px" }}>{item.icon}</span>
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <div className="sidebar-user">
          <div className="sidebar-user-name">{user.name}</div>
          <div className="sidebar-user-role">{roleMap[user.role] || user.role}</div>
          <button
            onClick={handleLogout}
            style={{
              marginTop: "10px",
              background: "none",
              border: "none",
              color: "#94a3b8",
              cursor: "pointer",
              fontSize: "12px",
            }}
          >
            退出登录
          </button>
        </div>
      </aside>
      <main className="main-content">{children}</main>
    </div>
  );
}
