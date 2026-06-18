import { useState } from "react";
import { Link, useNavigate, useLocation } from "@remix-run/react";
import { ROLE_MAP } from "~/types";

interface LayoutProps {
  children: React.ReactNode;
  user: any;
  currentRole: string;
  onRoleChange: (role: string) => void;
}

export default function Layout({ children, user, currentRole, onRoleChange }: LayoutProps) {
  const navigate = useNavigate();
  const location = useLocation();

  const handleLogout = () => {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    navigate("/login");
  };

  const navItems = [
    { key: "workbench", label: "换表申请工作台", path: "/" },
    { key: "statistics", label: "统计概览", path: "/statistics" },
    { key: "notifications", label: "通知中心", path: "/notifications" },
  ];

  const roleOptions = [
    { value: "admin", label: "管理员" },
    { value: "customer_service", label: "客服专员" },
    { value: "construction", label: "施工主管" },
    { value: "inspector", label: "验收员" },
    { value: "operations", label: "运营管理员" },
  ];

  return (
    <div className="app-layout">
      <aside className="sidebar">
        <div className="sidebar-logo">
          燃气服务公司<br />
          <span style={{ fontSize: "12px", opacity: 0.8 }}>月底集中处理换表申请</span>
        </div>
        <nav className="sidebar-nav">
          {navItems.map((item) => (
            <Link
              key={item.key}
              to={item.path}
              className={`sidebar-item ${location.pathname === item.path ? "active" : ""}`}
            >
              {item.label}
            </Link>
          ))}
        </nav>
      </aside>

      <div className="main-content">
        <header className="header">
          <div className="header-title">换表申请处理工作台</div>
          <div className="header-right">
            <div className="role-selector">
              <span>角色：</span>
              <select
                value={currentRole}
                onChange={(e) => onRoleChange(e.target.value)}
              >
                {roleOptions.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="user-info">
              <div className="user-avatar">{user?.real_name?.[0] || "U"}</div>
              <span>{user?.real_name || "用户"}</span>
              <button className="btn btn-sm" onClick={handleLogout}>
                退出
              </button>
            </div>
          </div>
        </header>

        <main className="content">{children}</main>
      </div>
    </div>
  );
}
