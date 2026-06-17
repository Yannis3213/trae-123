import { createSignal, createEffect } from "solid-js";
import { Layout } from "~/components/Layout";
import { StatCard } from "~/components/StatCard";
import { BillList } from "~/components/BillList";
import type { BillStats, BatchImportResult } from "~/lib/types";
import { api } from "~/lib/api";
import { useAuth } from "~/lib/auth";

export default function Dashboard() {
  const [stats, setStats] = createSignal<BillStats>({
    total_bills: 0,
    pending_count: 0,
    accepted_count: 0,
    verified_count: 0,
    total_amount: 0,
    exception_count: 0,
    evidence_count: 0,
    today_count: 0,
    my_queue_count: 0,
  });
  const [loading, setLoading] = createSignal(true);
  const [recentBatch, setRecentBatch] = createSignal<BatchImportResult | null>(null);
  const { requireAuth } = useAuth();

  const fetchData = async () => {
    if (!requireAuth()) return;
    setLoading(true);
    try {
      const data = await api.bills.stats();
      setStats(data.stats);
    } catch (error) {
      console.error("Failed to fetch stats:", error);
    } finally {
      setLoading(false);
    }
  };

  createEffect(() => {
    fetchData();
  });

  return (
    <Layout>
      <h1 class="page-title">工作台</h1>

      {loading() ? (
        <div class="loading">加载中...</div>
      ) : (
        <div class="stat-grid">
          <StatCard label="待接单" value={stats().pending_count} variant="warning" />
          <StatCard label="已接单" value={stats().accepted_count} variant="default" />
          <StatCard label="验收通过" value={stats().verified_count} variant="success" />
          <StatCard label="账单总数" value={stats().total_bills} variant="info" />
          <StatCard label="今日新增" value={stats().today_count} variant="info" />
          <StatCard label="我的待办" value={stats().my_queue_count} variant="warning" />
          <StatCard label="异常记录" value={stats().exception_count} variant="warning" />
          <StatCard label="证据材料" value={stats().evidence_count} variant="info" />
        </div>
      )}

      {recentBatch() && (
        <div class="card">
          <h3 class="detail-section-title">最近批量导入结果</h3>
          <div class="result-summary">
            <div class="result-item">
              <div class="result-number total">{recentBatch()?.total}</div>
              <div class="result-label">总记录数</div>
            </div>
            <div class="result-item">
              <div class="result-number success">{recentBatch()?.success_count}</div>
              <div class="result-label">成功</div>
            </div>
            <div class="result-item">
              <div class="result-number failed">{recentBatch()?.failed_count}</div>
              <div class="result-label">失败</div>
            </div>
            <div class="result-item">
              <div class="result-number duplicate">{recentBatch()?.duplicate_count}</div>
              <div class="result-label">重复</div>
            </div>
          </div>
        </div>
      )}

      <BillList showFilters={false} />
    </Layout>
  );
}
