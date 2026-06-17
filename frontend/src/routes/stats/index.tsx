import { component$, useSignal, useTask$ } from '@builder.io/qwik';
import { apiFetch } from '../../utils/api';
import type { StatsSummary, StationBreakdown } from '../../types';

export default component$(() => {
  const stats = useSignal<StatsSummary | null>(null);
  const breakdown = useSignal<StationBreakdown[]>([]);
  const loading = useSignal(true);

  useTask$(async () => {
    try {
      const [s, b] = await Promise.all([
        apiFetch<StatsSummary>('/summaries/stats'),
        apiFetch<StationBreakdown[]>('/summaries/breakdown'),
      ]);
      stats.value = s;
      breakdown.value = b;
    } catch {
    } finally {
      loading.value = false;
    }
  });

  if (loading.value) {
    return <div class="loading-text">加载中...</div>;
  }

  return (
    <div>
      <h1 class="page-title">统计概览</h1>

      <h3 style="margin-bottom: 12px; color: #555;">按状态分布</h3>
      <div class="stat-cards">
        <div class="stat-card">
          <h4>总领用单数</h4>
          <div class="stat-number blue">{stats.value?.total || 0}</div>
        </div>
        <div class="stat-card">
          <h4>待补正</h4>
          <div class="stat-number yellow">{stats.value?.pending_correction || 0}</div>
        </div>
        <div class="stat-card">
          <h4>复核中</h4>
          <div class="stat-number cyan">{stats.value?.under_review || 0}</div>
        </div>
        <div class="stat-card">
          <h4>办结</h4>
          <div class="stat-number green">{stats.value?.completed || 0}</div>
        </div>
        <div class="stat-card">
          <h4>退回</h4>
          <div class="stat-number red">{stats.value?.rejected || 0}</div>
        </div>
      </div>

      <h3 style="margin-bottom: 12px; color: #555;">按场景分布</h3>
      <div class="stat-cards">
        <div class="stat-card">
          <h4>顺利</h4>
          <div class="stat-number green">{stats.value?.normal || 0}</div>
        </div>
        <div class="stat-card">
          <h4>缺料</h4>
          <div class="stat-number red">{stats.value?.out_of_stock || 0}</div>
        </div>
        <div class="stat-card">
          <h4>超时</h4>
          <div class="stat-number yellow">{stats.value?.timeout || 0}</div>
        </div>
        <div class="stat-card">
          <h4>退回补正</h4>
          <div class="stat-number yellow">{stats.value?.returned || 0}</div>
        </div>
        <div class="stat-card">
          <h4>状态冲突</h4>
          <div class="stat-number red">{stats.value?.conflict || 0}</div>
        </div>
      </div>

      <h3 class="breakdown-title">按充电站/紧急度分布</h3>
      <div class="card" style="padding: 0; overflow: hidden;">
        <table>
          <thead>
            <tr>
              <th>充电站</th>
              <th>普通</th>
              <th>紧急</th>
              <th>特急</th>
              <th>合计</th>
            </tr>
          </thead>
          <tbody>
            {breakdown.value.map((row) => (
              <tr key={row.station}>
                <td>{row.station}</td>
                <td>{row.normal}</td>
                <td style="color: #fbab18; font-weight: 600;">{row.urgent}</td>
                <td style="color: #ea4335; font-weight: 600;">{row.critical}</td>
                <td style="font-weight: 600;">{row.total}</td>
              </tr>
            ))}
            {breakdown.value.length === 0 && (
              <tr>
                <td colSpan={5} style="text-align: center; color: #999; padding: 30px;">暂无数据</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
});
