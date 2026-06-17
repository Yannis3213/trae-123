import { component$, useSignal, $, useContext, useTask$ } from '@builder.io/qwik';
import { AuthContextId } from '../utils/auth';
import { apiFetch } from '../utils/api';
import { Link } from '@builder.io/qwik-city';
import type { Requisition, StatsSummary } from '../types';

function statusBadgeClass(status: string): string {
  const map: Record<string, string> = {
    pending_correction: 'badge badge-yellow',
    under_review: 'badge badge-blue',
    completed: 'badge badge-green',
    rejected: 'badge badge-red',
  };
  return map[status] || 'badge';
}

function statusLabel(status: string): string {
  const map: Record<string, string> = {
    pending_correction: '待补正',
    under_review: '复核中',
    completed: '办结',
    rejected: '退回',
  };
  return map[status] || status;
}

function urgencyLabel(u: string): string {
  const map: Record<string, string> = { normal: '普通', urgent: '紧急', critical: '特急' };
  return map[u] || u;
}

export default component$(() => {
  const auth = useContext(AuthContextId);
  const requisitions = useSignal<Requisition[]>([]);
  const stats = useSignal<StatsSummary | null>(null);
  const loading = useSignal(true);

  useTask$(async () => {
    if (!auth.user.value) return;
    try {
      const [reqs, s] = await Promise.all([
        apiFetch<Requisition[]>('/requisitions'),
        apiFetch<StatsSummary>('/summaries/stats'),
      ]);
      requisitions.value = reqs;
      stats.value = s;
    } catch {
      // handled by api
    } finally {
      loading.value = false;
    }
  });

  const handleAction = $(async (id: number, action: string) => {
    try {
      await apiFetch(`/requisitions/${id}/action`, {
        method: 'POST',
        body: JSON.stringify({ action }),
      });
      const updatedReqs = await apiFetch<Requisition[]>('/requisitions');
      requisitions.value = updatedReqs;
    } catch (e: any) {
      alert(e.message || '操作失败');
    }
  });

  if (loading.value) {
    return <div class="loading-text">加载中...</div>;
  }

  const role = auth.user.value?.role;

  return (
    <div>
      <h1 class="page-title">领用单队列</h1>
      <div class="home-layout">
        <div class="home-main">
          <div class="card" style="padding: 0; overflow: hidden;">
            <table>
              <thead>
                <tr>
                  <th>领用单号</th>
                  <th>备件名称</th>
                  <th>数量</th>
                  <th>紧急度</th>
                  <th>状态</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                {requisitions.value.map((req) => (
                  <tr key={req.id}>
                    <td>
                      <Link href={`/requisitions/${req.id}`} style="color: #1a73e8;">
                        {req.requisition_no}
                      </Link>
                    </td>
                    <td>{req.spare_part_name}</td>
                    <td>{req.quantity}</td>
                    <td class={`urgency-${req.urgency}`}>{urgencyLabel(req.urgency)}</td>
                    <td><span class={statusBadgeClass(req.status)}>{statusLabel(req.status)}</span></td>
                    <td>
                      {role === 'site_duty_officer' && req.status === 'pending_correction' && (
                        <>
                          <button class="action-btn btn btn-warning" onClick$={() => handleAction(req.id, 'submit')}>提交</button>
                          <Link href={`/requisitions/${req.id}`} class="action-btn btn btn-outline" style="padding: 4px 10px; font-size: 12px;">补正</Link>
                        </>
                      )}
                      {role === 'ops_engineer' && req.status === 'under_review' && (
                        <>
                          <button class="action-btn btn btn-success" onClick$={() => handleAction(req.id, 'process')}>办理</button>
                          <button class="action-btn btn btn-danger" onClick$={() => { const r = prompt('退回原因：'); if (r) handleAction(req.id, 'request_correction'); }}>退回补正</button>
                        </>
                      )}
                      {role === 'ops_manager' && req.status === 'completed' && (
                        <>
                          <button class="action-btn btn btn-success" onClick$={() => handleAction(req.id, 'review')}>复核通过</button>
                          <button class="action-btn btn btn-danger" onClick$={() => { const r = prompt('驳回原因：'); if (r) handleAction(req.id, 'reject'); }}>驳回</button>
                        </>
                      )}
                      {!(role === 'site_duty_officer' && req.status === 'pending_correction') &&
                        !(role === 'ops_engineer' && req.status === 'under_review') &&
                        !(role === 'ops_manager' && req.status === 'completed') && (
                        <span style="color: #bbb; font-size: 12px;">—</span>
                      )}
                    </td>
                  </tr>
                ))}
                {requisitions.value.length === 0 && (
                  <tr>
                    <td colSpan={6} style="text-align: center; color: #999; padding: 30px;">暂无领用单</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
        <div class="home-side">
          <div class="summary-card">
            <h4>备件申领摘要</h4>
            <div class="count">{stats.value?.total || 0}</div>
            <Link href="/requisitions" class="link">查看详情 →</Link>
          </div>
          <div class="summary-card">
            <h4>维修使用摘要</h4>
            <div class="count" style="color: #34a853;">{stats.value?.completed || 0}</div>
            <Link href="/stats" class="link">查看详情 →</Link>
          </div>
          <div class="summary-card">
            <h4>库存回写摘要</h4>
            <div class="count" style="color: #fbab18;">{stats.value?.under_review || 0}</div>
            <Link href="/stats" class="link">查看详情 →</Link>
          </div>
        </div>
      </div>
    </div>
  );
});
