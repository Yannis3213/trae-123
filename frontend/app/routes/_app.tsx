import { Outlet, useNavigate, useLocation } from "@remix-run/react";
import { useEffect, useState } from "react";
import { ROLES } from "~/utils/constants";

export default function AppLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const [user, setUser] = useState<any>(null);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    const userStr = localStorage.getItem("user");
    const token = localStorage.getItem("token");
    
    if (!token || !userStr) {
      navigate("/");
      return;
    }

    setUser(JSON.parse(userStr));
  }, [navigate]);

  const handleLogout = () => {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    navigate("/");
  };

  const menuItems = [
    { key: "orders", label: "餐食服务单列表", path: "/orders", icon: "📋" },
    { key: "import", label: "批量导入", path: "/import", icon: "📥" },
  ];

  const isActive = (path: string) => {
    return location.pathname.startsWith(path);
  };

  if (!mounted || !user) {
    return <div style={{ padding: "40px", textAlign: "center" }}>加载中...</div>;
  }

  return (
    <div className="layout">
      <aside className="sidebar">
        <div className="sidebar-logo">
          养老护理院
          <div style={{ fontSize: "12px", fontWeight: "normal", opacity: 0.8, marginTop: "4px" }}>
            餐食服务单系统
          </div>
        </div>
        <nav className="sidebar-menu">
          {menuItems.map((item) => (
            <div
              key={item.key}
              className={`sidebar-menu-item ${isActive(item.path) ? "active" : ""}`}
              onClick={() => navigate(item.path)}
            >
              <span>{item.icon}</span>
              <span>{item.label}</span>
            </div>
          ))}
        </nav>
      </aside>

      <main className="main-content">
        <header className="header">
          <div className="header-title">养老护理院-批量导入后校验餐食服务单系统</div>
          <div className="header-user">
            <div className="header-user-info">
              <div className="header-user-name">{user.real_name}</div>
              <div className="header-user-role">{ROLES[user.role as keyof typeof ROLES] || user.role}</div>
            </div>
            <button className="logout-btn" onClick={handleLogout}>
              退出登录
            </button>
          </div>
        </header>

        <div className="content">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
