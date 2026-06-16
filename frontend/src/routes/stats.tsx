import { A, useNavigate } from "@solidjs/router";
import { createSignal, For, onMount } from "solid-js";
import { apiGet, getCurrentUser } from "~/lib/api";

interface Stats {
  total: number;
  pending: number;
  returned: number;
  resubmit: number;
  overdue: number;
  abnormal: number;
  stages: {
    todo: number;
    processed: number;
    reviewed: number;
    archived: number;
  };
  by_store: Array<{ store: string; count: number; abnormal: number }>;
}

export default function Stats() {
  const nav = useNavigate();
  const user = getCurrentUser();
  const [stats, setStats] = createSignal<Stats | null>(null);
  const [error, setError] = createSignal("");

  onMount(async () => {
    if (!user) nav("/login");
    try {
      setStats(await apiGet<Stats>("/stats"));
    } catch (e: any) {
      setError(e?.message || "加载失败");
    }
  });

  const cards = () => [
    { label: "巡检单总数", value: stats()?.total ?? 0, color: "text-slate-700" },
    { label: "待提交", value: stats()?.pending ?? 0, color: "text-blue-600" },
    { label: "已退回", value: stats()?.returned ?? 0, color: "text-red-600" },
    { label: "重新提交", value: stats()?.resubmit ?? 0, color: "text-amber-600" },
    { label: "已逾期", value: stats()?.overdue ?? 0, color: "text-red-700" },
    { label: "温度异常", value: stats()?.abnormal ?? 0, color: "text-orange-600" },
  ];

  const stageCards = () => [
    { label: "待办理", value: stats()?.stages?.todo ?? 0, color: "text-slate-600" },
    { label: "已办理", value: stats()?.stages?.processed ?? 0, color: "text-emerald-600" },
    { label: "已复核", value: stats()?.stages?.reviewed ?? 0, color: "text-cyan-600" },
    { label: "已归档", value: stats()?.stages?.archived ?? 0, color: "text-slate-400" },
  ];

  return (
    <div class="space-y-4">
      <div class="flex items-center justify-between">
        <h2 class="text-xl font-bold">统计概览</h2>
        <A href="/forms" class="btn btn-secondary">← 返回列表</A>
      </div>

      {error() && <div class="alert alert-error">{error()}</div>}

      <h3 class="font-bold text-slate-700">按状态（三态）统计</h3>
      <div class="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        <For each={cards()}>
          {(c) => (
            <div class="card">
              <div class="text-xs text-slate-500">{c.label}</div>
              <div class={`text-3xl font-bold mt-1 ${c.color}`}>{c.value}</div>
            </div>
          )}
        </For>
      </div>

      <h3 class="font-bold text-slate-700 mt-4">按办理阶段统计</h3>
      <div class="grid grid-cols-2 md:grid-cols-4 gap-3">
        <For each={stageCards()}>
          {(c) => (
            <div class="card border-slate-200">
              <div class="text-xs text-slate-500">{c.label}</div>
              <div class={`text-3xl font-bold mt-1 ${c.color}`}>{c.value}</div>
            </div>
          )}
        </For>
      </div>

      <div class="card">
        <h3 class="font-bold mb-3">按门店统计</h3>
        <table class="data-table">
          <thead>
            <tr>
              <th>门店</th>
              <th>巡检单数</th>
              <th>异常数</th>
              <th>异常率</th>
            </tr>
          </thead>
          <tbody>
            <For each={stats()?.by_store || []} fallback={<tr><td colspan="4" class="text-center text-slate-400 py-6">暂无数据</td></tr>}>
              {(s) => (
                <tr>
                  <td>{s.store}</td>
                  <td>{s.count}</td>
                  <td class={s.abnormal > 0 ? "text-red-600" : ""}>{s.abnormal || 0}</td>
                  <td>
                    {s.count > 0 ? `${(((s.abnormal || 0) / s.count) * 100).toFixed(1)}%` : "-"}
                  </td>
                </tr>
              )}
            </For>
          </tbody>
        </table>
      </div>

      <div class="alert alert-info">
        说明：统计和导出不盖过办理动作，列表和详情均为办理入口。点击 <A href="/forms" class="underline">巡检单列表</A> 进入办理。
      </div>
    </div>
  );
}
