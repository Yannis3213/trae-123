import { useSignal } from "@preact/signals";
import { api, ROLE_LABEL } from "../utils/api.ts";

export default function LoginIsland() {
  const username = useSignal("nurse01");
  const password = useSignal("123456");
  const loading = useSignal(false);
  const err = useSignal("");

  const submit = async (e: Event) => {
    e.preventDefault();
    loading.value = true;
    err.value = "";
    const res = await api("/auth/login", {
      method: "POST",
      body: JSON.stringify({ username: username.value, password: password.value }),
    });
    loading.value = false;
    if (res.success && res.data) {
      localStorage.setItem("chc_user", JSON.stringify(res.data));
      localStorage.setItem("chc_token", res.token || "");
      globalThis.location.href = "/";
    } else {
      err.value = res.message || "登录失败";
    }
  };

  const demoAccounts = [
    { u: "nurse01", n: "导诊护士-王芳", role: "nurse" },
    { u: "doctor01", n: "全科医生-张伟", role: "doctor" },
    { u: "director01", n: "医务科主任-陈刚", role: "director" },
  ];

  return (
    <form onSubmit={submit} class="space-y-4">
      <div>
        <label class="block text-sm font-medium text-gray-600 mb-1">账号</label>
        <input class="input" value={username.value} onInput={(e) => (username.value = (e.target as HTMLInputElement).value)} placeholder="请输入账号" />
      </div>
      <div>
        <label class="block text-sm font-medium text-gray-600 mb-1">密码</label>
        <input type="password" class="input" value={password.value} onInput={(e) => (password.value = (e.target as HTMLInputElement).value)} placeholder="请输入密码" />
      </div>

      {err.value && (
        <div class="text-red-600 text-sm bg-red-50 border border-red-200 rounded p-2">
          {err.value}
        </div>
      )}

      <button type="submit" class="btn btn-primary w-full justify-center !py-2.5" disabled={loading.value}>
        {loading.value ? "登录中..." : "登 录"}
      </button>

      <div class="pt-3">
        <div class="text-xs text-gray-500 mb-2">快速选择演示账号：</div>
        <div class="grid grid-cols-3 gap-2">
          {demoAccounts.map((d) => (
            <button
              type="button"
              onClick={() => (username.value = d.u)}
              class={`text-xs p-2 rounded border transition ${
                username.value === d.u
                  ? "bg-blue-50 border-blue-400 text-blue-700"
                  : "bg-white border-gray-200 text-gray-600 hover:border-blue-300"
              }`}
            >
              <div class="font-medium">{ROLE_LABEL[d.role]}</div>
              <div class="text-[10px] opacity-70 mt-0.5">{d.u}</div>
            </button>
          ))}
        </div>
      </div>
    </form>
  );
}
