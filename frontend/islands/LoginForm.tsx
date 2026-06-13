import { useState } from "preact/hooks";
import { login as storeLogin } from "../lib/store.ts";
import { login as apiLogin } from "../lib/api.ts";
import type { CurrentUser } from "../lib/store.ts";
import { ROLE_REGISTRANT, ROLE_AUDITOR, ROLE_REVIEWER } from "../lib/types.ts";

const demoAccounts: { username: string; password: string; roleName: string }[] = [
  {
    username: "qiantai",
    password: "123456",
    roleName: ROLE_REGISTRANT,
  },
  {
    username: "yisheng",
    password: "123456",
    roleName: ROLE_AUDITOR,
  },
  {
    username: "yuanzhang",
    password: "123456",
    roleName: ROLE_REVIEWER,
  },
];

export default function LoginForm() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const doLogin = async (uname: string, pwd: string) => {
    setLoading(true);
    setError("");
    try {
      const result = await apiLogin(uname, pwd);
      const userData: CurrentUser = result.data.user;
      const tokenStr: string = result.data.token;
      storeLogin(userData, tokenStr);
      window.location.href = "/orders";
    } catch (e) {
      setError(e instanceof Error ? e.message : "登录失败");
    } finally {
      setLoading(false);
    }
  };

  const handleQuickLogin = (account: typeof demoAccounts[number]) => {
    doLogin(account.username, account.password);
  };

  const handleSubmit = (e: Event) => {
    e.preventDefault();
    if (!username || !password) {
      setError("请输入用户名和密码");
      return;
    }
    doLogin(username, password);
  };

  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        minHeight: "100vh",
        backgroundColor: "#f3f4f6",
        padding: "24px",
      }}
    >
      <div
        style={{
          width: "100%",
          maxWidth: "440px",
          backgroundColor: "#ffffff",
          borderRadius: "12px",
          boxShadow: "0 4px 24px rgba(0,0,0,0.08)",
          padding: "40px 32px",
        }}
      >
        <h1
          style={{
            fontSize: "22px",
            fontWeight: 700,
            color: "#1e40af",
            textAlign: "center",
            marginBottom: "8px",
          }}
        >
          口腔连锁门诊-月底集中处理器械追溯单系统
        </h1>
        <p
          style={{
            fontSize: "14px",
            color: "#6b7280",
            textAlign: "center",
            marginBottom: "32px",
          }}
        >
          请登录您的账号
        </p>

        <form onSubmit={handleSubmit}>
          <div>
            <label style={{ display: "block", marginBottom: "6px", fontSize: "14px", fontWeight: 500 }}>
              用户名
            </label>
            <input
              type="text"
              value={username}
              onInput={(e) => setUsername((e.target as HTMLInputElement).value)}
              placeholder="请输入用户名"
              disabled={loading}
              style={{
                width: "100%",
                padding: "10px 12px",
                fontSize: "14px",
                border: "1px solid #d1d5db",
                borderRadius: "6px",
                marginBottom: "16px",
                opacity: loading ? 0.6 : 1,
              }}
            />
          </div>
          <div>
            <label style={{ display: "block", marginBottom: "6px", fontSize: "14px", fontWeight: 500 }}>
              密码
            </label>
            <input
              type="password"
              value={password}
              onInput={(e) => setPassword((e.target as HTMLInputElement).value)}
              placeholder="请输入密码"
              disabled={loading}
              style={{
                width: "100%",
                padding: "10px 12px",
                fontSize: "14px",
                border: "1px solid #d1d5db",
                borderRadius: "6px",
                marginBottom: "16px",
                opacity: loading ? 0.6 : 1,
              }}
            />
          </div>

          {error && (
            <div
              style={{
                backgroundColor: "#fef2f2",
                color: "#dc2626",
                padding: "10px 12px",
                borderRadius: "6px",
                fontSize: "13px",
                marginBottom: "16px",
              }}
            >
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            style={{
              width: "100%",
              padding: "10px 16px",
              fontSize: "15px",
              fontWeight: 600,
              backgroundColor: "#1e40af",
              color: "#ffffff",
              border: "none",
              borderRadius: "6px",
              cursor: loading ? "not-allowed" : "pointer",
              marginBottom: "24px",
              opacity: loading ? 0.6 : 1,
            }}
          >
            {loading ? "登录中..." : "登 录"}
          </button>
        </form>

        <div style={{ borderTop: "1px solid #e5e7eb", paddingTop: "24px" }}>
          <p
            style={{
              fontSize: "13px",
              color: "#6b7280",
              marginBottom: "12px",
              textAlign: "center",
            }}
          >
            演示账号快捷登录
          </p>
          <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
            {demoAccounts.map((account) => (
              <button
                key={account.username}
                onClick={() => handleQuickLogin(account)}
                disabled={loading}
                style={{
                  padding: "10px 14px",
                  fontSize: "13px",
                  backgroundColor: "#eff6ff",
                  color: "#1e40af",
                  border: "1px solid #bfdbfe",
                  borderRadius: "6px",
                  cursor: loading ? "not-allowed" : "pointer",
                  textAlign: "left",
                  opacity: loading ? 0.6 : 1,
                }}
              >
                <span style={{ fontWeight: 600 }}>{account.username}</span>
                <span style={{ marginLeft: "8px", color: "#3b82f6" }}>
                  ({account.roleName})
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
