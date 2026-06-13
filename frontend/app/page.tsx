"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth-context";
import { getUsers } from "@/lib/api";
import { User, ROLE_LABELS } from "@/types";

export default function LoginPage() {
  const { login, user } = useAuth();
  const router = useRouter();
  const [users, setUsers] = useState<User[]>([]);
  const [selectedRole, setSelectedRole] = useState<string>("");
  const [selectedUser, setSelectedUser] = useState<string>("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string>("");

  useEffect(() => {
    if (user) {
      router.push("/records");
    }
  }, [user, router]);

  useEffect(() => {
    const fetchUsers = async () => {
      try {
        const data = await getUsers();
        setUsers(data as User[]);
      } catch (err) {
        setError("获取用户列表失败，请确认后端服务已启动");
      }
    };
    fetchUsers();
  }, []);

  const roleUsers = selectedRole
    ? users.filter((u) => u.role === selectedRole)
    : [];

  const handleLogin = async () => {
    if (!selectedUser) {
      setError("请选择登录用户");
      return;
    }
    setLoading(true);
    setError("");
    try {
      await login(selectedUser);
      router.push("/records");
    } catch (err: any) {
      setError(err.message || "登录失败");
    } finally {
      setLoading(false);
    }
  };

  const roles = [
    { key: "DEPT_SECRETARY", name: "科室秘书", desc: "维护病历数据、提交整改" },
    { key: "QC_DOCTOR", name: "质控医生", desc: "病历质控、下发整改通知" },
    { key: "MEDICAL_DIRECTOR", name: "医务部主任", desc: "复核归档、批量处理" },
  ];

  return (
    <div className="login-page">
      <div className="login-card">
        <h1 className="login-title">三甲医院医务部</h1>
        <p className="login-subtitle">病历整改单管理系统</p>

        {error && (
          <div className="alert alert-error" style={{ marginBottom: 20 }}>
            {error}
          </div>
        )}

        <div className="role-selector">
          <label className="form-label">选择角色</label>
          <div className="role-options">
            {roles.map((role) => (
              <div
                key={role.key}
                className={`role-option ${selectedRole === role.key ? "selected" : ""}`}
                onClick={() => {
                  setSelectedRole(role.key);
                  setSelectedUser("");
                }}
              >
                <div className="role-name">{role.name}</div>
                <div className="role-desc">{role.desc}</div>
              </div>
            ))}
          </div>
        </div>

        {selectedRole && roleUsers.length > 0 && (
          <div className="form-item">
            <label className="form-label">选择用户</label>
            <select
              className="user-select"
              value={selectedUser}
              onChange={(e) => setSelectedUser(e.target.value)}
            >
              <option value="">请选择用户</option>
              {roleUsers.map((u) => (
                <option key={u.username} value={u.username}>
                  {u.name}（{u.department || ROLE_LABELS[u.role]}）
                </option>
              ))}
            </select>
          </div>
        )}

        <button
          className="btn btn-primary btn-lg"
          style={{ width: "100%", marginTop: 16 }}
          onClick={handleLogin}
          disabled={loading || !selectedUser}
        >
          {loading ? "登录中..." : "进入系统"}
        </button>

        <div style={{ marginTop: 24, paddingTop: 20, borderTop: "1px solid #f0f0f0" }}>
          <p style={{ fontSize: 12, color: "#8c8c8c", marginBottom: 8 }}>演示账号：</p>
          <div style={{ fontSize: 12, color: "#666", lineHeight: 1.8 }}>
            <div>科室秘书：dept_sec / 张秘书（内科）</div>
            <div>科室秘书：dept_sec2 / 李秘书（外科）</div>
            <div>质控医生：qc_doc / 王医生</div>
            <div>医务部主任：med_dir / 刘主任</div>
          </div>
        </div>
      </div>
    </div>
  );
}
