"use client";

import { useState, useEffect } from "react";
import { useRouter, usePathname } from "next/navigation";
import { useAuth } from "@/lib/auth-context";
import { ROLE_LABELS } from "@/types";
import { getUsers } from "@/lib/api";
import { User } from "@/types";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const { user, logout, switchUser } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const [showUserSwitch, setShowUserSwitch] = useState(false);
  const [users, setUsers] = useState<User[]>([]);
  const [switchRole, setSwitchRole] = useState("");

  useEffect(() => {
    if (!user) {
      router.push("/");
    }
  }, [user, router]);

  useEffect(() => {
    if (showUserSwitch) {
      getUsers().then((data) => setUsers(data as User[]));
    }
  }, [showUserSwitch]);

  if (!user) {
    return null;
  }

  const menuItems = [
    { key: "/records", label: "病历整改单", icon: "📋" },
    { key: "/qc", label: "病历质控", icon: "🔍" },
    { key: "/rectification", label: "整改通知", icon: "📝" },
    { key: "/review", label: "复核归档", icon: "✅" },
  ];

  const filteredMenu = menuItems.filter((item) => {
    if (user.role === "DEPT_SECRETARY") {
      return item.key === "/records" || item.key === "/rectification";
    }
    if (user.role === "QC_DOCTOR") {
      return item.key === "/qc" || item.key === "/rectification";
    }
    if (user.role === "MEDICAL_DIRECTOR") {
      return item.key === "/review" || item.key === "/records";
    }
    return true;
  });

  const handleSwitchUser = async (username: string) => {
    try {
      await switchUser(username);
      setShowUserSwitch(false);
      setSwitchRole("");
    } catch (err) {
      alert("切换用户失败");
    }
  };

  const roleUsers = switchRole ? users.filter((u) => u.role === switchRole) : users;

  return (
    <div>
      <div className="header-bar">
        <div className="logo">🏥 三甲医院医务部 - 病历整改单系统</div>
        <div className="user-info">
          <span className="role-badge">{ROLE_LABELS[user.role]}</span>
          <span>{user.name}</span>
          <button
            className="btn btn-sm btn-default"
            style={{ color: "#fff", background: "transparent", borderColor: "rgba(255,255,255,0.3)" }}
            onClick={() => setShowUserSwitch(true)}
          >
            切换角色
          </button>
          <button
            className="btn btn-sm btn-default"
            style={{ color: "#fff", background: "transparent", borderColor: "rgba(255,255,255,0.3)" }}
            onClick={() => {
              logout();
              router.push("/");
            }}
          >
            退出
          </button>
        </div>
      </div>

      <div className="sidebar-layout">
        <div className="sidebar">
          <ul className="sidebar-menu">
            {filteredMenu.map((item) => (
              <li
                key={item.key}
                className={pathname === item.key ? "active" : ""}
                onClick={() => router.push(item.key)}
              >
                {item.icon} {item.label}
              </li>
            ))}
          </ul>
        </div>

        <div className="main-content">{children}</div>
      </div>

      {showUserSwitch && (
        <div className="modal-overlay" onClick={() => setShowUserSwitch(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              切换角色
              <button className="modal-close" onClick={() => setShowUserSwitch(false)}>
                ×
              </button>
            </div>
            <div className="modal-body">
              <div className="role-selector">
                <label className="form-label">选择角色</label>
                <div className="role-options">
                  {[
                    { key: "DEPT_SECRETARY", name: "科室秘书", desc: "维护病历数据、提交整改" },
                    { key: "QC_DOCTOR", name: "质控医生", desc: "病历质控、下发整改通知" },
                    { key: "MEDICAL_DIRECTOR", name: "医务部主任", desc: "复核归档、批量处理" },
                  ].map((role) => (
                    <div
                      key={role.key}
                      className={`role-option ${switchRole === role.key ? "selected" : ""}`}
                      onClick={() => setSwitchRole(role.key)}
                    >
                      <div className="role-name">{role.name}</div>
                      <div className="role-desc">{role.desc}</div>
                    </div>
                  ))}
                </div>
              </div>

              {switchRole && (
                <div style={{ marginTop: 16 }}>
                  <label className="form-label">选择用户</label>
                  <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                    {roleUsers.map((u) => (
                      <div
                        key={u.username}
                        className="role-option"
                        style={{ textAlign: "left", padding: "10px 16px" }}
                        onClick={() => handleSwitchUser(u.username)}
                      >
                        <div className="role-name">{u.name}</div>
                        <div className="role-desc">{u.department || ROLE_LABELS[u.role]}</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
