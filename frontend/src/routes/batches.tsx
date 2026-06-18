import { createEffect, createSignal, For, onMount } from "solid-js";
import { A } from "@solidjs/router";
import AppLayout from "../components/AppLayout";
import { api } from "../api";
import type { ImportBatch } from "../types";

export default function BatchesPage() {
  const [list, setList] = createSignal<ImportBatch[]>([]);
  const [loading, setLoading] = createSignal(true);

  onMount(load);

  async function load() {
    try {
      const data = await api.getBatchList();
      setList(data);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }

  function formatDate(s: string) {
    if (!s) return "-";
    const d = new Date(s);
    if (isNaN(d.getTime())) return s;
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  }

  return (
    <AppLayout>
      <div class="page">
        <div class="page-header">
          <div class="page-title-row">
            <h2 class="page-title">📦 批次台账 · 线下管理</h2>
            <div style="display: flex; gap: 8px;">
              <button class="btn-secondary" onClick={load}>🔄 刷新</button>
              <A href="/import" class="btn-primary" style="text-decoration: none;">📥 新建导入</A>
            </div>
          </div>
          <div class="page-breadcrumb">
            记录每一批次的来源、数量、重复拦截、差异比对情况，确保线下台账可追溯
          </div>
        </div>

        <div class="page-body">
          {loading() && <div class="empty-state">加载中...</div>}
          {!loading() && list().length === 0 && <div class="empty-state">暂无批次记录，前往<a href="/import" style="margin: 0 4px;">批量导入</a>创建</div>}

          <For each={list()}>
            {(b) => (
              <div class="batch-card">
                <div class="batch-info">
                  <div class="batch-no">
                    {b.batch_no}
                    <span style="margin-left: 10px; font-size: 12px; font-weight: normal; color: #64748b;">
                      来源：{b.source}
                    </span>
                  </div>
                  <div class="batch-meta">
                    <span>导入人：{b.import_user}</span>
                    <span>导入时间：{formatDate(b.created_at)}</span>
                    {b.remark && <span>备注：{b.remark}</span>}
                  </div>
                </div>
                <div class="batch-stats">
                  <div class="batch-stat">
                    <div class="batch-stat-num">{b.total_count}</div>
                    <div class="batch-stat-label">总数</div>
                  </div>
                  <div class="batch-stat success">
                    <div class="batch-stat-num">{b.success_count}</div>
                    <div class="batch-stat-label">入库</div>
                  </div>
                  {b.duplicate_count > 0 && (
                    <div class="batch-stat duplicate">
                      <div class="batch-stat-num">{b.duplicate_count}</div>
                      <div class="batch-stat-label">重复</div>
                    </div>
                  )}
                  {b.diff_count > 0 && (
                    <div class="batch-stat diff">
                      <div class="batch-stat-num">{b.diff_count}</div>
                      <div class="batch-stat-label">差异</div>
                    </div>
                  )}
                  {b.failed_count > 0 && (
                    <div class="batch-stat failed">
                      <div class="batch-stat-num">{b.failed_count}</div>
                      <div class="batch-stat-label">失败</div>
                    </div>
                  )}
                </div>
                <A href={`/complaints?batch=${encodeURIComponent(b.batch_no)}`} class="btn-secondary" style="text-decoration: none;">
                  查看投诉单 →
                </A>
              </div>
            )}
          </For>
        </div>
      </div>
    </AppLayout>
  );
}
