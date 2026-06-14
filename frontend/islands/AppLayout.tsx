import { useState, useEffect } from "preact/hooks";
import { clearToken, roleNames } from "../utils/api.ts";

export default function AppLayout(props: {
  children: preact.ComponentChildren;
  activeMenu: string;
}) {
  const [user, setUser] = useState<any>(null);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    const userStr = localStorage.getItem("user");
    if (userStr) {
      try {
        setUser(JSON.parse(userStr));
      } catch (e) {
        window.location.href = "/login";
      }
    } else {
      window.location.href = "/login";
    }
  }, []);

  const handleLogout = () => {
    clearToken();
    localStorage.removeItem("user");
    window.location.href = "/login";
  };

  const handleSwitchRole = () => {
    clearToken();
    localStorage.removeItem("user");
    window.location.href = "/login";
  };

  const menuItems = [
    { key: "revisions", label: "知识修订单", icon: "📋", path: "/revisions" },
    { key: "register", label: "知识修订单登记", icon: "📝", path: "/revisions" },
    { key: "feedback", label: "知识库反馈", icon: "💬", path: "/revisions?group=pending" },
    { key: "revision", label: "内容修订", icon: "✏️", path: "/revisions?group=processing" },
    { key: "batch", label: "批量管理", icon: "📦", path: "/batch" },
    { key: "exceptions", label: "异常日志", icon: "⚠️", path: "/exceptions" },
  ];

  if (!mounted) {
    return <div class="app-container">加载中...</div>;
  }

  return (
    <div class="app-container">
      <div class="header">
        <h1>📞 客服呼叫中心 - 批量导入后校验知识修订单系统</h1>
        <div class="header-right">
          <div class="user-info">
            <span>👤 {user?.name || user?.username}</span>
            <span class="role-badge">{user?.roleName || roleNames[user?.role] || ""}</span>
          </div>
          <button class="btn btn-sm btn-default" onClick={handleSwitchRole}>
            切换角色
          </button>
          <button class="btn btn-sm btn-default" onClick={handleLogout}>
            退出
          </button>
        </div>
      </div>

      <div class="sidebar">
        <div class="sidebar-menu">
          {menuItems.map((item) => (
            <a
              href={item.path}
              class={`menu-item ${props.activeMenu === item.key ? "active" : ""}`}
            >
              <span>{item.icon}</span>
              <span>{item.label}</span>
            </a>
          ))}
        </div>
      </div>

      <div class="main-content">{props.children}</div>
    </div>
  );
}
