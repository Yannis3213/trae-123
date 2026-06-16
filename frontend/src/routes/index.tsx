import { A } from "@solidjs/router";
import { createSignal, onMount } from "solid-js";
import { apiGet, ColdchainForm, getCurrentUser, roleLabel, statusBadge } from "~/lib/api";

export default function Home() {
  const user = getCurrentUser();
  const [forms, setForms] = createSignal<ColdchainForm[]>([]);
  const [error, setError] = createSignal("");

  onMount(async () => {
    try {
      if (user) {
        const data = await apiGet<ColdchainForm[]>("/forms");
        setForms(data.slice(0, 8));
      }
    } catch (e: any) {
      setError(e?.message || "加载失败");
    }
  });

  return (
    <div>
      <div class="card mb-6">
        <h2 class="text-lg font-bold mb-2">连锁药房-批量导入后校验冷链巡检单系统</h2>
        <p class="text-slate-600 text-sm">
          主路径：冷链药品 → 温控记录 → 异常处置。核心办理动作：提交 → 退回补正/办理 → 复核 → 归档。
        </p>
        <div class="mt-3">
          {user ? (
            <div>
              <span class="badge badge-pending">
                {user.name} · {roleLabel(user.role)}
              </span>
              {user.store && <span class="ml-2 text-sm text-slate-500">门店：{user.store}</span>}
            </div>
          ) : (
            <A href="/login" class="btn btn-primary">立即登录</A>
          )}
        </div>
      </div>

      <div class="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
        <A href="/forms" class="card hover:shadow-md transition">
          <div class="text-2xl font-bold text-cyan-600">巡检单</div>
          <div class="text-sm text-slate-500 mt-1">列表、办理、复核</div>
        </A>
        <A href="/import" class="card hover:shadow-md transition">
          <div class="text-2xl font-bold text-emerald-600">批量导入</div>
          <div class="text-sm text-slate-500 mt-1">CSV导入、失败原因、审计</div>
        </A>
        <A href="/stats" class="card hover:shadow-md transition">
          <div class="text-2xl font-bold text-purple-600">统计</div>
          <div class="text-sm text-slate-500 mt-1">状态、异常、门店汇总</div>
        </A>
      </div>

      {error() && <div class="alert alert-error">{error()}</div>}

      {forms().length > 0 && (
        <div class="card">
          <h3 class="font-bold mb-3">最近巡检单</h3>
          <table class="data-table">
            <thead>
              <tr>
                <th>单号</th>
                <th>门店</th>
                <th>药品</th>
                <th>温度</th>
                <th>状态</th>
                <th>当前处理人</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {forms().map((f) => (
                <tr>
                  <td class="font-mono text-xs">{f.form_no}</td>
                  <td>{f.store}</td>
                  <td>{f.drug_name}</td>
                  <td>
                    <span class={f.temperature < 2 || f.temperature > 8 ? "text-red-600 font-bold" : ""}>
                      {f.temperature.toFixed(1)}℃
                    </span>
                  </td>
                  <td>
                    <span class={`badge ${statusBadge(f.status)}`}>{f.status}</span>
                    {f.is_overdue === 1 && <span class="ml-1 badge badge-returned">逾期</span>}
                  </td>
                  <td class="text-sm text-slate-600">{f.current_handler_name || f.current_handler}</td>
                  <td>
                    <A href={`/forms/${f.id}`} class="text-cyan-600 hover:underline text-sm">详情</A>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
