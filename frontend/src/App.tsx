import React, { useState } from "react";
import { AuthProvider, useAuth } from "./lib/auth";
import FormList from "./components/FormList";
import FormDetail from "./components/FormDetail";
import BatchImport from "./components/BatchImport";
import AuditTrail from "./components/AuditTrail";
import { ROLE_MAP, STATUS_MAP } from "./lib/constants";

type Page = "list" | "detail" | "batch" | "audit";

function AppInner() {
  const { user, users, switchUser, loading } = useAuth();
  const [page, setPage] = useState<Page>("list");
  const [selectedFormId, setSelectedFormId] = useState<string | null>(null);

  if (loading) {
    return <div style={{ padding: 40, textAlign: "center" }}>加载中...</div>;
  }

  if (!user) {
    return <div style={{ padding: 40, textAlign: "center" }}>无可用用户</div>;
  }

  const handleSelectForm = (id: string) => {
    setSelectedFormId(id);
    setPage("detail");
  };

  const handleBack = () => {
    setSelectedFormId(null);
    setPage("list");
  };

  return (
    <div style={{ minHeight: "100vh", background: "#f0f2f5" }}>
      <header
        style={{
          background: "#1a1a2e",
          color: "#fff",
          padding: "12px 24px",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: 8,
        }}
      >
        <h1 style={{ margin: 0, fontSize: 18, fontWeight: 600 }}>
          派出所-批量导入后校验线索核查单系统
        </h1>
        <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
          <div style={{ display: "flex", gap: 4 }}>
            {users.map((u) => (
              <button
                key={u.id}
                onClick={() => switchUser(u.id)}
                style={{
                  padding: "6px 12px",
                  border: "1px solid #444",
                  borderRadius: 4,
                  background: u.id === user.id ? "#16213e" : "transparent",
                  color: u.id === user.id ? "#4fc3f7" : "#aaa",
                  cursor: "pointer",
                  fontSize: 13,
                }}
              >
                {u.display_name}
                <span style={{ fontSize: 11, opacity: 0.7, marginLeft: 4 }}>
                  ({ROLE_MAP[u.role] || u.role})
                </span>
              </button>
            ))}
          </div>
        </div>
      </header>

      <nav
        style={{
          background: "#16213e",
          padding: "8px 24px",
          display: "flex",
          gap: 4,
        }}
      >
        {[
          { key: "list" as Page, label: "线索核查单列表" },
          { key: "batch" as Page, label: "批量导入" },
          { key: "audit" as Page, label: "审计轨迹" },
        ].map((item) => (
          <button
            key={item.key}
            onClick={() => {
              setSelectedFormId(null);
              setPage(item.key);
            }}
            style={{
              padding: "8px 16px",
              border: "none",
              borderRadius: "4px 4px 0 0",
              background: page === item.key ? "#f0f2f5" : "transparent",
              color: page === item.key ? "#1a1a2e" : "#aaa",
              cursor: "pointer",
              fontSize: 14,
              fontWeight: page === item.key ? 600 : 400,
            }}
          >
            {item.label}
          </button>
        ))}
      </nav>

      <main style={{ padding: 24, maxWidth: 1400, margin: "0 auto" }}>
        {page === "list" && (
          <FormList
            role={user.role}
            userId={user.id}
            onSelectForm={handleSelectForm}
          />
        )}
        {page === "detail" && selectedFormId && (
          <FormDetail
            formId={selectedFormId}
            userId={user.id}
            role={user.role}
            onBack={handleBack}
          />
        )}
        {page === "batch" && <BatchImport userId={user.id} />}
        {page === "audit" && <AuditTrail />}
      </main>
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <AppInner />
    </AuthProvider>
  );
}
