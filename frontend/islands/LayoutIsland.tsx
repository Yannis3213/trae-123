import { useSignal, useComputed } from "@preact/signals";
import { useEffect } from "preact/hooks";
import { ROLE_LABEL, cls } from "../utils/api.ts";

interface User { id: number; username: string; name: string; role: string; department: string; }

export default function LayoutIsland(
  props: { role: string; userName: string; userId: number; children: preact.ComponentChildren }
) {
  const user = useSignal<User>({
    id: props.userId, username: "", name: props.userName, role: props.role, department: ""
  });
  const menuOpen = useSignal(false);

  useEffect(() => {
    try {
      const s = localStorage.getItem("chc_user");
      if (s) user.value = JSON.parse(s);
    } catch (_e) { /* ignore */ }
  }, []);

  const nav = useComputed(() => {
    const r = user.value.role;
    const items = [
      { key: "orders", label: "签约服务单队列", icon: "📋" },
    ];
    if (r === "nurse") items.push({ key: "create", label: "录入/导入", icon: "➕" });
    if (r === "director") items.push({ key: "stats", label: "数据概览", icon: "📊" });
    return items;
  });

  const logout = () => {
    localStorage.removeItem("chc_user");
    localStorage.removeItem("chc_token");
    globalThis.location.href = "/login";
  };

  const roleBadgeColor: Record<string, string> = {
    nurse: "bg-pink-100 text-pink-700",
    doctor: "bg-indigo-100 text-indigo-700",
    director: "bg-emerald-100 text-emerald-700",
  };

  return (
    <div class="min-h-screen flex flex-col">
      {/* 顶栏 */}
      <header class="bg-white border-b border-gray-200 sticky top-0 z-30">
        <div class="max-w-[1600px] mx-auto px-6 h-14 flex items-center justify-between">
          <div class="flex items-center gap-3">
            <div class="w-9 h-9 rounded-lg bg-gradient-to-br from-blue-500 to-blue-700 text-white flex items-center justify-center text-lg shadow-sm">
              🏥
            </div>
            <div>
              <div class="font-bold text-[15px] text-gray-800 leading-tight">社区卫生服务中心</div>
              <div class="text-[11px] text-gray-500 leading-tight mt-0.5">批量导入后校验 · 签约服务单系统</div>
            </div>
          </div>

          <nav class="hidden md:flex items-center gap-1">
            {nav.value.map(n => (
              <a
                key={n.key}
                href={n.key === "orders" ? "/" : `/${n.key}`}
                class="px-3 py-1.5 rounded-md text-sm text-gray-600 hover:bg-gray-100 transition"
              >
                <span class="mr-1">{n.icon}</span>{n.label}
              </a>
            ))}
          </nav>

          <div class="flex items-center gap-3">
            <span class={cls("badge", roleBadgeColor[user.value.role] || "")}>
              {ROLE_LABEL[user.value.role] || user.value.role}
            </span>
            <div class="relative" onClick={() => (menuOpen.value = !menuOpen.value)}>
              <div class="flex items-center gap-2 cursor-pointer px-2 py-1 rounded hover:bg-gray-50">
                <div class="w-8 h-8 rounded-full bg-gradient-to-br from-gray-300 to-gray-400 text-white flex items-center justify-center text-xs font-medium">
                  {user.value.name?.slice(-2) || "U"}
                </div>
                <div class="text-sm">
                  <div class="text-gray-800 font-medium leading-tight">{user.value.name}</div>
                  <div class="text-[11px] text-gray-400 leading-tight">{user.value.department || ""}</div>
                </div>
              </div>
              {menuOpen.value && (
                <div class="absolute right-0 mt-2 w-40 bg-white border border-gray-200 rounded-lg shadow-lg overflow-hidden z-50">
                  <button onClick={logout} class="w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-50 border-t border-gray-100">
                    退出登录
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      <main class="flex-1 max-w-[1600px] w-full mx-auto px-6 py-5">
        {props.children}
      </main>

      <footer class="border-t border-gray-200 bg-white mt-auto">
        <div class="max-w-[1600px] mx-auto px-6 py-3 text-xs text-gray-400 flex justify-between">
          <span>© 社区卫生服务中心 · 签约服务单校验系统 v1.0</span>
          <span>家庭医生签约 | 服务计划 | 履约确认</span>
        </div>
      </footer>
    </div>
  );
}
