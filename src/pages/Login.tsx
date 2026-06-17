import { createSignal } from "solid-js";
import { useNavigate } from "@solidjs/router";
import { api, setToken } from "../lib/api";

export default function Login() {
  const navigate = useNavigate();
  const [username, setUsername] = createSignal("teacher1");
  const [password, setPassword] = createSignal("123456");
  const [error, setError] = createSignal("");
  const [loading, setLoading] = createSignal(false);

  const roleAccounts = [
    { username: "teacher1", name: "李老师", role: "教务老师", desc: "创建和补正测评记录", color: "#3b82f6" },
    { username: "homeroom1", name: "王班主任", role: "班主任", desc: "处理测评记录、批量推进", color: "#10b981" },
    { username: "principal1", name: "张校长", role: "校区校长", desc: "复核归档", color: "#f59e0b" },
    { username: "admin", name: "系统管理员", role: "管理员", desc: "全部权限", color: "#8b5cf6" },
  ];

  const doLogin = async (u: string, p: string) => {
    setError("");
    setLoading(true);
    try {
      const res = await api.login(u, p);
      setToken(res.token);
      localStorage.setItem("user", JSON.stringify(res.user));
      navigate("/");
    } catch (err: any) {
      setError(err.message || "登录失败");
    } finally {
      setLoading(false);
    }
  };

  const handleLogin = async (e: Event) => {
    e.preventDefault();
    await doLogin(username(), password());
  };

  const quickLogin = async (u: string) => {
    setUsername(u);
    setPassword("123456");
    await doLogin(u, "123456");
  };

  return (
    <div style={styles.wrapper}>
      <div style={styles.card}>
        <div style={styles.logo}>📚</div>
        <h1 style={styles.title}>K12 培训机构</h1>
        <h2 style={styles.subtitle}>月底集中处理测评记录系统</h2>

        <form onSubmit={handleLogin} style={styles.form}>
          <div style={styles.field}>
            <label style={styles.label}>用户名</label>
            <input
              type="text"
              value={username()}
              onInput={(e) => setUsername((e.target as HTMLInputElement).value)}
              style={styles.input}
              placeholder="请输入用户名"
            />
          </div>

          <div style={styles.field}>
            <label style={styles.label}>密码</label>
            <input
              type="password"
              value={password()}
              onInput={(e) => setPassword((e.target as HTMLInputElement).value)}
              style={styles.input}
              placeholder="请输入密码"
            />
          </div>

          {error() && <div style={styles.error}>{error()}</div>}

          <button
            type="submit"
            disabled={loading()}
            style={{
              ...styles.button,
              opacity: loading() ? 0.6 : 1,
            }}
          >
            {loading() ? "登录中..." : "登 录"}
          </button>
        </form>

        <div style={styles.quickLogin}>
          <h3 style={styles.quickTitle}>🎯 快速登录（演示账号）</h3>
          <div style={styles.quickList}>
            {roleAccounts.map((acc) => (
              <button
                key={acc.username}
                onClick={() => quickLogin(acc.username)}
                style={{
                  ...styles.quickItem,
                  borderLeft: `4px solid ${acc.color}`,
                }}
              >
                <div style={styles.quickName}>{acc.name}</div>
                <div style={{ ...styles.quickRole, color: acc.color }}>{acc.role}</div>
                <div style={styles.quickDesc}>{acc.desc}</div>
              </button>
            ))}
          </div>
        </div>

        <div style={styles.tip}>
          <span style={styles.tipIcon}>💡</span>
          <span style={styles.tipText}>所有演示账号密码均为 <strong>123456</strong></span>
        </div>
      </div>
    </div>
  );
}

const styles = {
  wrapper: {
    minHeight: "100vh",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    background: "linear-gradient(135deg, #667eea 0%, #764ba2 100%)",
    padding: "20px",
    boxSizing: "border-box",
  },
  card: {
    width: "100%",
    maxWidth: "480px",
    background: "#fff",
    borderRadius: "16px",
    padding: "36px 40px",
    boxShadow: "0 20px 60px rgba(0,0,0,0.2)",
  },
  logo: {
    fontSize: "48px",
    textAlign: "center",
    marginBottom: "8px",
  },
  title: {
    fontSize: "22px",
    fontWeight: "bold",
    textAlign: "center",
    color: "#1f2937",
    margin: 0,
    marginBottom: "6px",
  },
  subtitle: {
    fontSize: "14px",
    textAlign: "center",
    color: "#6b7280",
    margin: 0,
    marginBottom: "28px",
    fontWeight: "normal",
  },
  form: {
    marginBottom: "24px",
  },
  field: {
    marginBottom: "16px",
  },
  label: {
    display: "block",
    marginBottom: "6px",
    fontSize: "13px",
    fontWeight: 500,
    color: "#374151",
  },
  input: {
    width: "100%",
    padding: "10px 14px",
    border: "1px solid #d1d5db",
    borderRadius: "8px",
    fontSize: "14px",
    outline: "none",
    transition: "border-color 0.2s",
    boxSizing: "border-box",
  },
  button: {
    width: "100%",
    padding: "12px",
    background: "linear-gradient(135deg, #667eea 0%, #764ba2 100%)",
    color: "#fff",
    borderRadius: "8px",
    fontSize: "15px",
    fontWeight: 600,
    marginTop: "8px",
    cursor: "pointer",
    border: "none",
  },
  error: {
    color: "#dc2626",
    fontSize: "13px",
    marginBottom: "12px",
    padding: "10px 12px",
    background: "#fef2f2",
    borderRadius: "6px",
    border: "1px solid #fecaca",
  },
  quickLogin: {
    borderTop: "1px solid #f3f4f6",
    paddingTop: "20px",
  },
  quickTitle: {
    fontSize: "13px",
    color: "#6b7280",
    margin: 0,
    marginBottom: "12px",
    fontWeight: 500,
  },
  quickList: {
    display: "grid",
    gridTemplateColumns: "1fr 1fr",
    gap: "10px",
  },
  quickItem: {
    padding: "12px",
    border: "1px solid #f3f4f6",
    borderRadius: "8px",
    background: "#fafafa",
    textAlign: "left",
    cursor: "pointer",
    transition: "all 0.2s",
  },
  quickName: {
    fontSize: "13px",
    fontWeight: 600,
    color: "#1f2937",
  },
  quickRole: {
    fontSize: "11px",
    marginTop: "2px",
    fontWeight: 500,
  },
  quickDesc: {
    fontSize: "11px",
    color: "#9ca3af",
    marginTop: "4px",
  },
  tip: {
    marginTop: "20px",
    padding: "10px 14px",
    background: "#eff6ff",
    borderRadius: "8px",
    display: "flex",
    alignItems: "center",
    gap: "8px",
  },
  tipIcon: {
    fontSize: "16px",
  },
  tipText: {
    fontSize: "12px",
    color: "#1e40af",
  },
};
