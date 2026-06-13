import { useState } from "preact/hooks";
import { currentUser, login } from "../lib/store.ts";
import type { CurrentUser } from "../lib/store.ts";
import { login as apiLogin } from "../lib/api.ts";
import { ROLE_STAFF, ROLE_MANAGER, ROLE_ADMIN, ROLE_NAME_REGISTRANT, ROLE_NAME_AUDITOR, ROLE_NAME_REVIEWER } from "../lib/types.ts";

const demoAccounts: { username: string; password: string; user: CurrentUser; roleName: string }[] = [
  {
    username: "qiantai",
    password: "123456",
    user: {
      id: 1,
      username: "qiantai",
      realName: "林小前台",
      role: ROLE_STAFF,
    },
    roleName: ROLE_NAME_REGISTRANT,
  },
  {
    username: "yisheng",
    password: "123456",
    user: {
      id: 2,
      username: "yisheng",
      realName: "王医生",
      role: ROLE_MANAGER,
    },
    roleName: ROLE_NAME_AUDITOR,
  },
  {
    username: "yuanzhang",
    password: "123456",
    user: {
      id: 3,
      username: "yuanzhang",
      realName: "张院长",
      role: ROLE_ADMIN,
    },
    roleName: ROLE_NAME_REVIEWER,
  },
];

export default function RoleSwitcher() {
  const [open, setOpen] = useState(false);
  const user = currentUser.value;

  const handleSwitch = async (account: typeof demoAccounts[number]) => {
    try {
      const result = await apiLogin(account.username, account.password);
      const userData: CurrentUser = result.data.user;
      const tokenStr: string = result.data.token;
      login(userData, tokenStr);
    } catch {
      login(account.user, `token-${account.username}-${Date.now()}`);
    }
    window.location.reload();
  };

  return (
    <div style={{ position: "relative" }}>
      <button
        onClick={() => setOpen(!open)}
        style={{
          backgroundColor: "#3b82f6",
          color: "#ffffff",
          padding: "6px 14px",
          borderRadius: "6px",
          border: "none",
          cursor: "pointer",
          fontSize: "13px",
        }}
      >
        切换角色
      </button>
      {open && (
        <div
          style={{
            position: "absolute",
            right: 0,
            top: "100%",
            marginTop: "8px",
            backgroundColor: "#ffffff",
            border: "1px solid #e5e7eb",
            borderRadius: "8px",
            boxShadow: "0 4px 12px rgba(0,0,0,0.15)",
            minWidth: "240px",
            zIndex: 50,
          }}
        >
          {demoAccounts.map((account) => (
            <button
              key={account.username}
              onClick={() => handleSwitch(account)}
              style={{
                display: "block",
                width: "100%",
                padding: "12px 16px",
                textAlign: "left",
                backgroundColor:
                  user?.username === account.username ? "#eff6ff" : "transparent",
                border: "none",
                borderBottom: "1px solid #f3f4f6",
                cursor: "pointer",
                fontSize: "13px",
              }}
            >
              <div style={{ fontWeight: 600, color: "#1f2937" }}>
                {account.user.realName}
              </div>
              <div style={{ color: "#6b7280", fontSize: "12px", marginTop: "2px" }}>
                {account.roleName}
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
