import { createEffect, createSignal, For } from "solid-js";
import AppLayout from "../components/AppLayout";
import { api } from "../api";
import { A } from "@solidjs/router";

export default function Dashboard() {
  const [stats, setStats] = createSignal<any>(null);
  const [loading, setLoading] = createSignal(true);

  createEffect(() => {
    loadStats();
  });

  async function loadStats() {
    try {
      const data = await api.getStats();
      setStats(data);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }

  return (
    <AppLayout>
      <div class="page">
        <div class="page-header">
          <div class="page-title-row">
            <h2 class="page-title">概览看板</h2>
          </div>
          <div class="page-breadcrumb">政务服务大厅 · 批量导入后校验政务投诉单系统</div>
        </div>

        <div class="page-body">
          <div class="stats-grid">
            <div class="stat-card">
              <div class="stat-label">投诉单总量</div>
              <div class="stat-value">{loading() ? "..." : stats()?.total ?? 0}</div>
            </div>
            <div class="stat-card pending">
              <div class="stat-label">待确认（窗口受理员）</div>
              <div class="stat-value">{loading() ? "..." : stats()?.pending_confirm ?? 0}</div>
            </div>
            <div class="stat-card exception">
              <div class="stat-label">异常（督办处理）</div>
              <div class="stat-value">{loading() ? "..." : stats()?.exception ?? 0}</div>
            </div>
            <div class="stat-card rechecked">
              <div class="stat-label">已复查（大厅负责人）</div>
              <div class="stat-value">{loading() ? "..." : stats()?.rechecked ?? 0}</div>
            </div>
            <div class="stat-card overdue">
              <div class="stat-label">逾期办理</div>
              <div class="stat-value">{loading() ? "..." : stats()?.overdue ?? 0}</div>
            </div>
            <div class="stat-card duplicate">
              <div class="stat-label">重复投诉拦截</div>
              <div class="stat-value">{loading() ? "..." : stats()?.duplicate ?? 0}</div>
            </div>
          </div>

          <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 16px;">
            <div class="card">
              <div class="card-header">
                <h3 class="card-title">按业务线分布</h3>
              </div>
              <div class="card-body" style="padding: 16px 18px;">
                <For each={stats()?.by_business_line || []}>
                  {(item: any) => (
                    <div style="display: flex; align-items: center; gap: 12px; padding: 10px 0; border-bottom: 1px solid #f1f5f9;">
                      <span class={`line-tag ${item.business_line}`}>{item.business_line}</span>
                      <div style="flex: 1;">
                        <div style="display: flex; justify-content: space-between; margin-bottom: 4px;">
                          <span style="font-size: 13px; font-weight: 600;">{item.total} 单</span>
                          <span style="font-size: 12px; color: #64748b;">
                            <span style="color: #f59e0b;">待确认 {item.pending}</span> · 
                            <span style="color: #dc2626;"> 异常 {item.exception}</span>
                          </span>
                        </div>
                        <div style="height: 6px; background: #f1f5f9; border-radius: 3px; overflow: hidden;">
                          <div
                            style={`height: 100%; width: ${item.total ? Math.min(100, (item.exception / item.total) * 100 + (item.pending / item.total) * 50) : 0}%; background: linear-gradient(90deg, #f59e0b, #dc2626); border-radius: 3px;`}
                          />
                        </div>
                      </div>
                    </div>
                  )}
                </For>
                {!stats()?.by_business_line?.length && <div class="empty-state">暂无数据</div>}
              </div>
            </div>

            <div class="card">
              <div class="card-header">
                <h3 class="card-title">部门办理情况 Top 10</h3>
              </div>
              <div class="card-body" style="padding: 16px 18px;">
                <For each={stats()?.by_department || []}>
                  {(item: any) => (
                    <div style="display: flex; align-items: center; gap: 12px; padding: 10px 0; border-bottom: 1px solid #f1f5f9;">
                      <div style="flex: 1; min-width: 0;">
                        <div style="display: flex; justify-content: space-between; margin-bottom: 4px;">
                          <span style="font-size: 13px; font-weight: 500; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">{item.department}</span>
                          <span style="font-size: 12px; color: #64748b; flex-shrink: 0; margin-left: 8px;">
                            共 {item.total} · 风险 {item.exception}
                          </span>
                        </div>
                        <div style="height: 6px; background: #f1f5f9; border-radius: 3px; overflow: hidden;">
                          <div
                            style={`height: 100%; width: ${item.total ? Math.min(100, (item.total / 12) * 100) : 0}%; background: ${item.exception > 0 ? "linear-gradient(90deg, #0ea5e9, #dc2626)" : "#16a34a"}; border-radius: 3px;`}
                          />
                        </div>
                      </div>
                    </div>
                  )}
                </For>
                {!stats()?.by_department?.length && <div class="empty-state">暂无数据</div>}
              </div>
            </div>
          </div>

          <div class="card" style="margin-top: 16px;">
            <div class="card-header">
              <h3 class="card-title">快速入口</h3>
            </div>
            <div class="card-body" style="padding: 20px; display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 12px;">
              <A href="/complaints?line=群众投诉" class="btn-secondary" style="text-align: center; padding: 16px; border-radius: 10px;">
                📣 群众投诉线
              </A>
              <A href="/complaints?line=科室转办" class="btn-secondary" style="text-align: center; padding: 16px; border-radius: 10px;">
                🔄 科室转办线
              </A>
              <A href="/complaints?line=回复销项" class="btn-secondary" style="text-align: center; padding: 16px; border-radius: 10px;">
                ✅ 回复销项线
              </A>
              <A href="/complaints?exception=1" class="btn-secondary" style="text-align: center; padding: 16px; border-radius: 10px; background: #fef2f2; color: #dc2626; border-color: #fecaca;">
                ⚠️ 异常入口（4类场景）
              </A>
              <A href="/import" class="btn-secondary" style="text-align: center; padding: 16px; border-radius: 10px; background: #eff6ff; color: #1e40af; border-color: #bfdbfe;">
                📥 批量导入
              </A>
              <A href="/batches" class="btn-secondary" style="text-align: center; padding: 16px; border-radius: 10px;">
                📦 批次台账
              </A>
            </div>
          </div>
        </div>
      </div>
    </AppLayout>
  );
}
