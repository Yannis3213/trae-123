import { type ComponentChildren } from "preact";
import RoleSwitcher from "../islands/RoleSwitcher.tsx";
import { currentUser } from "../lib/store.ts";

interface LayoutProps {
  children: ComponentChildren;
  active?: string;
}

export default function Layout({ children, active }: LayoutProps) {
  const user = currentUser.value;

  const menuItems = [
    { key: "orders", label: "器械追溯单登记", href: "/orders" },
    { key: "verify", label: "过程核验", href: "/orders?view=audit" },
    { key: "archive", label: "复核归档", href: "/orders?view=review" },
    { key: "warning", label: "到期预警", href: "/warning" },
    { key: "stats", label: "统计", href: "/statistics" },
  ];

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100vh" }}>
      <header
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "0 24px",
          height: "60px",
          backgroundColor: "#1e40af",
          color: "#ffffff",
          boxShadow: "0 2px 4px rgba(0,0,0,0.1)",
        }}
      >
        <h1 style={{ fontSize: "18px", fontWeight: 600 }}>
          口腔连锁门诊-月底集中处理器械追溯单系统
        </h1>
        <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
          {user && (
            <span style={{ fontSize: "14px" }}>
              {user.realName}（{user.role}）
            </span>
          )}
          <RoleSwitcher />
          <a
            href="/logout"
            style={{
              backgroundColor: "#ef4444",
              color: "#ffffff",
              padding: "6px 14px",
              borderRadius: "6px",
              border: "none",
              cursor: "pointer",
              fontSize: "13px",
              textDecoration: "none",
            }}
          >
            退出登录
          </a>
        </div>
      </header>

      <div style={{ display: "flex", flex: 1, overflow: "hidden" }}>
        <aside
          style={{
            width: "220px",
            backgroundColor: "#ffffff",
            borderRight: "1px solid #e5e7eb",
            padding: "16px 0",
          }}
        >
          <nav style={{ display: "flex", flexDirection: "column" }}>
            {menuItems.map((item) => (
              <a
                key={item.key}
                href={item.href}
                style={{
                  padding: "12px 24px",
                  fontSize: "14px",
                  textDecoration: "none",
                  color: active === item.key ? "#1e40af" : "#374151",
                  backgroundColor: active === item.key ? "#eff6ff" : "transparent",
                  borderLeft: active === item.key
                    ? "3px solid #1e40af"
                    : "3px solid transparent",
                  fontWeight: active === item.key ? 600 : 400,
                  transition: "all 0.2s",
                }}
              >
                {item.label}
              </a>
            ))}
          </nav>
        </aside>

        <main
          style={{
            flex: 1,
            padding: "24px",
            overflowY: "auto",
            backgroundColor: "#f9fafb",
          }}
        >
          {children}
        </main>
      </div>
    </div>
  );
}
