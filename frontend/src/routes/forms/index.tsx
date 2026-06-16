import { A, useNavigate } from "@solidjs/router";
import { createSignal, onMount, For } from "solid-js";
import { apiGet, apiPost, availableActions, ColdchainForm, getCurrentUser, roleLabel, statusBadge, stageBadge, User } from "~/lib/api";

export default function FormList() {
  const nav = useNavigate();
  const user = getCurrentUser();
  const [forms, setForms] = createSignal<ColdchainForm[]>([]);
  const [statusFilter, setStatusFilter] = createSignal("");
  const [storeFilter, setStoreFilter] = createSignal("");
  const [error, setError] = createSignal("");
  const [showCreate, setShowCreate] = useState(false);
  const [users, setUsers] = useState<User[]>([]);

  const [newForm, setNewForm] = useState({
    store: user?.store || "",
    inspection_date: new Date().toISOString().slice(0, 10),
    drug_name: "",
    drug_batch: "",
    temperature: 4.0,
    humidity: 50.0,
    next_handler: "",
  });

  async function load() {
    try {
      let url = "/forms";
      const params: string[] = [];
      if (statusFilter()) params.push(`status=${encodeURIComponent(statusFilter())}`);
      if (storeFilter()) params.push(`store=${encodeURIComponent(storeFilter())}`);
      if (params.length) url += "?" + params.join("&");
      const data = await apiGet<ColdchainForm[]>(url);
      setForms(data);
    } catch (e: any) {
      setError(e?.message || "加载失败");
    }
  }

  async function loadUsers() {
    try {
      const data = await apiGet<User[]>("/users");
      setUsers(data);
    } catch {}
  }

  onMount(() => {
    if (!user) nav("/login");
    load();
    loadUsers();
  });

  async function handleCreate(e: Event) {
    e.preventDefault();
    try {
      await apiPost("/forms", newForm());
      setShowCreate(false);
      load();
    } catch (e: any) {
      setError(e?.message || "创建失败");
    }
  }

  async function handleExport() {
    try {
      const uid = localStorage.getItem("cc_user_id") || "";
      const role = localStorage.getItem("cc_user_role") || "";
      const res = await fetch(`http://localhost:8006/api/export?uid=${uid}&role=${role}`);
      if (!res.ok) throw new Error("导出失败");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "coldchain_export.csv";
      a.click();
      URL.revokeObjectURL(url);
    } catch (e: any) {
      setError(e?.message || "导出失败");
    }
  }

  const statuses = ["待提交", "已退回", "重新提交"];

  return (
    <div>
      <div class="flex items-center justify-between mb-4">
        <h2 class="text-xl font-bold">冷链巡检单列表</h2>
        <div class="flex gap-2">
          <button onClick={() => setShowCreate(!showCreate())} class="btn btn-primary">
            {showCreate() ? "取消" : "+ 新建巡检单"}
          </button>
          <button onClick={handleExport} class="btn btn-secondary">导出CSV</button>
        </div>
      </div>

      {error() && <div class="alert alert-error">{error()}</div>}

      {showCreate() && (
        <div class="card mb-4">
          <h3 class="font-bold mb-3">新建冷链巡检单</h3>
          <form onSubmit={handleCreate} class="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label class="label">门店</label>
              <input class="input" value={newForm().store} onInput={(e) => setNewForm({ ...newForm(), store: e.target.value })} required />
            </div>
            <div>
              <label class="label">巡检日期</label>
              <input class="input" type="date" value={newForm().inspection_date} onInput={(e) => setNewForm({ ...newForm(), inspection_date: e.target.value })} required />
            </div>
            <div>
              <label class="label">药品名称</label>
              <input class="input" value={newForm().drug_name} onInput={(e) => setNewForm({ ...newForm(), drug_name: e.target.value })} required />
            </div>
            <div>
              <label class="label">药品批次</label>
              <input class="input" value={newForm().drug_batch} onInput={(e) => setNewForm({ ...newForm(), drug_batch: e.target.value })} required />
            </div>
            <div>
              <label class="label">温度(℃)</label>
              <input class="input" type="number" step="0.1" value={newForm().temperature} onInput={(e) => setNewForm({ ...newForm(), temperature: parseFloat(e.target.value) || 0 })} required />
            </div>
            <div>
              <label class="label">湿度(%)</label>
              <input class="input" type="number" step="0.1" value={newForm().humidity} onInput={(e) => setNewForm({ ...newForm(), humidity: parseFloat(e.target.value) || 0 })} />
            </div>
            <div class="md:col-span-2">
              <label class="label">下一处理人（执业药师）</label>
              <select class="input" value={newForm().next_handler} onInput={(e) => setNewForm({ ...newForm(), next_handler: e.target.value })}>
                <option value="">自动分配</option>
                <For each={users().filter(u => u.role === "pharmacist")}>
                  {(u) => <option value={u.username}>{u.name}（{roleLabel(u.role)}）</option>}
                </For>
              </select>
            </div>
            <div class="md:col-span-2">
              <button type="submit" class="btn btn-primary">创建并提交</button>
            </div>
          </form>
        </div>
      )}

      <div class="card mb-4">
        <div class="flex flex-wrap gap-3 items-center">
          <div>
            <label class="label !mb-0">状态</label>
            <select class="input" value={statusFilter()} onInput={(e) => { setStatusFilter(e.target.value); load(); }}>
              <option value="">全部</option>
              <For each={statuses}>{(s) => <option value={s}>{s}</option>}</For>
            </select>
          </div>
          <div>
            <label class="label !mb-0">门店</label>
            <input class="input" value={storeFilter()} onInput={(e) => setStoreFilter(e.target.value)} onKeyDown={(e) => e.key === "Enter" && load()} placeholder="回车筛选" />
          </div>
          <button class="btn btn-secondary self-end" onClick={load}>刷新</button>
        </div>
      </div>

      <div class="card">
        <table class="data-table">
          <thead>
            <tr>
              <th>单号</th>
              <th>门店</th>
              <th>日期</th>
              <th>药品</th>
              <th>批次</th>
              <th>温度</th>
              <th>状态</th>
              <th>办理阶段</th>
              <th>当前处理人</th>
              <th>下一处理人</th>
              <th>可办动作</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            <For each={forms()} fallback={<tr><td colspan="12" class="text-center text-slate-400 py-6">暂无数据</td></tr>}>
              {(f) => (
                <tr>
                  <td class="font-mono text-xs">{f.form_no}</td>
                  <td>{f.store}</td>
                  <td class="text-xs text-slate-600">{f.inspection_date}</td>
                  <td>{f.drug_name}</td>
                  <td class="text-xs">{f.drug_batch}</td>
                  <td>
                    <span class={f.temperature < 2 || f.temperature > 8 ? "text-red-600 font-bold" : ""}>
                      {f.temperature.toFixed(1)}℃
                    </span>
                  </td>
                  <td>
                    <span class={`badge ${statusBadge(f.status)}`}>{f.status}</span>
                    {f.is_overdue === 1 && <span class="ml-1 badge badge-returned">逾期</span>}
                    {f.is_abnormal === 1 && <span class="ml-1 badge badge-returned">异常</span>}
                  </td>
                  <td>
                    <span class={`badge ${stageBadge(f.stage)}`}>{f.stage}</span>
                  </td>
                  <td class="text-sm">{f.current_handler_name || f.current_handler}</td>
                  <td class="text-sm text-slate-500">{f.next_handler_name || f.next_handler || "-"}</td>
                  <td>
                    <div class="flex flex-wrap gap-1">
                      <For each={user ? availableActions(f.status, f.stage, user.role) : []}>
                        {(a) => (
                          <span class="badge badge-processed text-xs">{a}</span>
                        )}
                      </For>
                    </div>
                  </td>
                  <td>
                    <A href={`/forms/${f.id}`} class="text-cyan-600 hover:underline text-sm">办理/详情</A>
                  </td>
                </tr>
              )}
            </For>
          </tbody>
        </table>
      </div>
    </div>
  );
}

function useState<T>(initial: T) {
  const [s, setS] = createSignal<T>(initial);
  return [s, (v: T | ((prev: T) => T)) => setS(typeof v === "function" ? (v as any)(s()) : v)] as const;
}
