import { createSignal } from "solid-js";
import { api, setToken } from "../lib/api";

export default function Login(props: { onLogin: () => void }) {
  const [username, setUsername] = createSignal("teacher1");
  const [password, setPassword] = createSignal("123456");
  const [error, setError] = createSignal("");
  const [loading, setLoading] = createSignal(false);

  const roleAccounts = [
    { username: "teacher1", name: "李老师", role: "教务老师", desc: "创建和补正测评记录" },
    { username: "homeroom1", name: "王班主任", role: "班主任", desc: "处理测评记录" },
    { username: "principal1", name: "张校长", role: "校区校长", desc: "复核归档" },
    { username: "admin", name: "系统管理员", role: "管理员", desc: "全部权限" },
  ];

  const handleLogin = async (e: Event) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const res = await api.login(username(), password());
      setToken(res.token);
      localStorage.setItem("user", JSON.stringify(res.user));
      props.onLogin();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const quickLogin = async (u: string) => {
    setUsername(u);
    setPassword("123456");
    setError("");
    setLoading(true);

    try {
      const res = await api.login(u, "123456");
      setToken(res.token);
      localStorage.setItem("user", JSON.stringify(res.user));
      navigate("/");
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={styles.wrapper}>
      <div style={styles.card}>
        <h1 style={styles.title}>K12 培训机构</h1>
        <h2 style={styles.subtitle}>月底集中处理测评记录系统</h2>

        <form onSubmit={handleLogin} style={styles.form}>
          <div style={styles.field}>
            <label style={styles.label}>用户名</label>
            <input
              type="text"
              value={username()}
              onInput={(e) => setUsername(e.target.value)}
              style={styles.input}
              placeholder="请输入用户名"
            />
          </div>

          <div style={styles.field}>
            <label style={styles.label}>密码</label>
            <input
              type="password"
              value={password()}
              onInput={(e) => setPassword(e.target.value)}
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
          <h3 style={styles.quickTitle}>快速登录（演示账号）</h3>
          <div style={styles.quickList}>
            {roleAccounts.map((acc) => (
              <button
                key={acc.username}
                onClick={() => quickLogin(acc.username)}
                style={styles.quickItem}
              >
                <div style={styles.quickName}>{acc.name}</div>
                <div style={styles.quickRole}>{acc.role}</div>
                <div style={styles.quickDesc}>{acc.desc}</div>
              </button>
            ))}
          </div>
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
  },
  card: {
    width: "100%",
    maxWidth: "480px",
    background: "#fff",
    borderRadius: "12px",
    padding: "40px",
    boxShadow: "0 20px 60px rgba(0,0,0,0.15)",
  },
  title: {
    fontSize: "24px",
    fontWeight: "bold",
    textAlign: "center",
    color: "#333",
    marginBottom: "8px",
  },
  subtitle: {
    fontSize: "16px",
    textAlign: "center",
    color: "#666",
    marginBottom: "30px",
    fontWeight: "normal",
  },
  form: {
    marginBottom: "30px",
  },
  field: {
    marginBottom: "20px",
  },
  label: {
    display: "block",
    marginBottom: "8px",
    fontSize: "14px",
    color: "#555",
  },
  input: {
    width: "100%",
    padding: "12px 16px",
    border: "1px solid #ddd",
    borderRadius: "8px",
    fontSize: "14px",
    outline: "none",
    transition: "border-color 0.2s",
  },
  button: {
    width: "100%",
    padding: "12px",
    background: "linear-gradient(135deg, #667eea 0%, #764ba2 100%)",
    color: "#fff",
    borderRadius: "8px",
    fontSize: "16px",
    fontWeight: "500",
    marginTop: "10px",
  },
  error: {
    color: "#e74c3c",
    fontSize: "13px",
    marginBottom: "12px",
    padding: "8px 12px",
    background: "#fef0f0",
    borderRadius: "6px",
  },
  quickLogin: {
    borderTop: "1px solid #eee",
    paddingTop: "20px",
  },
  quickTitle: {
    fontSize: "14px",
    color: "#666",
    marginBottom: "12px",
    fontWeight: "normal",
  },
  quickList: {
    display: "grid",
    gridTemplateColumns: "1fr 1fr",
    gap: "10px",
  },
  quickItem: {
    padding: "12px",
    border: "1px solid #e5e7eb",
    borderRadius: "8px",
    background: "#f9fafb",
    textAlign: "left",
    transition: "all 0.2s",
  },
  quickName: {
    fontSize: "14px",
    fontWeight: "600",
    color: "#333",
  },
  quickRole: {
    fontSize: "12px",
    color: "#667eea",
    marginTop: "2px",
  },
  quickDesc: {
    fontSize: "11px",
    color: "#999",
    marginTop: "4px",
  },
};
