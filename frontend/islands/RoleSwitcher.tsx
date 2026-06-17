import { useSignal } from "@preact/signals";
import { useEffect } from "preact/hooks";
import type { User } from "../types.ts";
import { ROLE_LABELS } from "../types.ts";

const DEMO_USERS: User[] = [
  { id: 1, username: "cs_zhang", role: "customer_service", display_name: "张客服" },
  { id: 2, username: "dispatcher_li", role: "dispatcher", display_name: "李调度" },
  { id: 3, username: "manager_wang", role: "service_manager", display_name: "王经理" },
  { id: 4, username: "reviewer_zhao", role: "reviewer", display_name: "赵复核" },
];

export default function RoleSwitcher() {
  const currentUser = useSignal<User | null>(null);

  useEffect(() => {
    try {
      const saved = localStorage.getItem("current_user");
      if (saved) {
        currentUser.value = JSON.parse(saved);
      } else {
        currentUser.value = DEMO_USERS[2];
        localStorage.setItem("current_user", JSON.stringify(DEMO_USERS[2]));
      }
    } catch (_e) { /* ignore */ }
  }, []);

  useEffect(() => {
    if (currentUser.value) {
      localStorage.setItem("current_user", JSON.stringify(currentUser.value));
      window.dispatchEvent(new CustomEvent("user-changed", { detail: currentUser.value }));
    }
  }, [currentUser.value?.id]);

  const handleChange = (e: Event) => {
    const id = parseInt((e.target as HTMLSelectElement).value, 10);
    const found = DEMO_USERS.find(u => u.id === id);
    if (found) {
      currentUser.value = found;
    }
  };

  const user = currentUser.value;
  if (!user) return <div>加载中...</div>;

  return (
    <div class="user-bar">
      <span class="role-badge">{ROLE_LABELS[user.role] || user.role}</span>
      <span style={{ fontSize: 13 }}>{user.display_name}</span>
      <select class="role-switch" value={String(user.id)} onChange={handleChange}>
        {DEMO_USERS.map(u => (
          <option value={u.id}>
            切换为：{u.display_name}（{ROLE_LABELS[u.role]}）
          </option>
        ))}
      </select>
    </div>
  );
}
