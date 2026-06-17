import { component$, useSignal, $, useContext, useTask$ } from '@builder.io/qwik';
import { AuthContextId } from '../utils/auth';
import { apiFetch } from '../utils/api';
import { Link } from '@builder.io/qwik-city';
import type { Requisition, StatsSummary, SparePartApplication, MaintenanceUsage, InventoryWriteback } from '../types';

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

function scenarioLabel(s: string): string {
  const map: Record<string, string> = {
    normal: '顺利',
    out_of_stock: '缺料',
    timeout: '超时',
    returned: '退回补正',
    conflict: '状态冲突',
  };
  return map[s] || s;
}

function scenarioBadgeClass(s: string): string {
  const map: Record<string, string> = {
    normal: 'badge badge-green',
    out_of_stock: 'badge badge-red',
    timeout: 'badge badge-yellow',
    returned: 'badge badge-yellow',
    conflict: 'badge badge-red',
  };
  return map[s] || 'badge';
}

export default component$(() => {
  const auth = useContext(AuthContextId);
  const requisitions = useSignal<Requisition[]>([]);
  const stats = useSignal<StatsSummary | null>(null);
  const applications = useSignal<SparePartApplication[]>([]);
  const maintenance = useSignal<MaintenanceUsage[]>([]);
  const inventory = useSignal<InventoryWriteback[]>([]);
  const loading = useSignal(true);

  useTask$(async () => {
    if (!auth.user.value) return;
    try {
      const [reqs, s, apps, mnt, inv] = await Promise.all([
        apiFetch<Requisition[]>('/requisitions'),
        apiFetch<StatsSummary>('/summaries/stats'),
        apiFetch<SparePartApplication[]>('/summaries/applications'),
        apiFetch<MaintenanceUsage[]>('/summaries/maintenance'),
        apiFetch<InventoryWriteback[]>('/summaries/inventory'),
      ]);
      requisitions.value = reqs;
      stats.value = s;
      applications.value = apps;
      maintenance.value = mnt;
      inventory.value = inv;
    } catch {
    } finally {
      loading.value = false;
    }
  });

  const handleAction = $(async (id: number, action: string, remark?: string) => {
    try {
      await apiFetch(`/requisitions/${id}/action`, {
        method: 'POST',
        body: JSON.stringify({ action, remark: remark || '' }),
      });
      const updatedReqs = await apiFetch<Requisition[]>('/requisitions');
      requisitions.value = updatedReqs;
      const s = await apiFetch<StatsSummary>('/summaries/stats');
      stats.value = s;
    } catch (e: any) {
      alert(e.message || '操作失败');
    }
  });

  if (loading.value) {
    return <div class="loading-text">加载中...</div>;
  }

  const role = auth.user.value?.role;
  const roleName = role === 'site_duty_officer' ? '站点值班员' : role === 'ops_engineer' ? '运维工程师' : '运营经理';

  const filteredReqs = requisitions.value.filter((req) => {
    if (role === 'site_duty_officer') return req.status === 'pending_correction' || req.status === 'rejected';
    if (role === 'ops_engineer') return req.status === 'under_review';
    if (role === 'ops_manager') return req.status === 'completed';
    return true;
  });

  const otherReqs = requisitions.value.filter((req) => !filteredReqs.includes(req));

  return (
    <div>
      <h1 class="page-title">领用单队列 · {roleName}视角</h1>
      <div class="home-layout">
        <div class="home-main">
          {filteredReqs.length > 0 && (
            <>
              <h3 style="margin-bottom: 12px; color: #1a73e8;">待处理（{filteredReqs.length}）</h3>
              <div class="card" style="padding: 0; overflow: hidden; margin-bottom: 20px;">
                <table>
                  <thead>
                    <tr>
                      <th>领用单号</th>
                      <th>备件名称</th>
                      <th>数量</th>
                      <th>紧急度</th>
                      <th>场景</th>
                      <th>状态</th>
                      <th>操作</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredReqs.map((req) => (
                      <tr key={req.id} style="background: #f0f6ff;">
                        <td>
                          <Link href={`/requisitions/${req.id}`} style="color: #1a73e8; font-weight: 600;">
                            {req.requisition_no}
                          </Link>
                        </td>
                        <td>{req.spare_part_name}</td>
                        <td>{req.quantity}</td>
                        <td class={`urgency-${req.urgency}`}>{urgencyLabel(req.urgency)}</td>
                        <td><span class={scenarioBadgeClass(req.scenario)}>{scenarioLabel(req.scenario)}</span></td>
                        <td><span class={statusBadgeClass(req.status)}>{statusLabel(req.status)}</span></td>
                        <td>
                          {role === 'site_duty_officer' && req.status === 'pending_correction' && (
                            <>
                              <Link href={`/requisitions/${req.id}`} class="action-btn btn btn-warning">补正</Link>
                              <button class="action-btn btn btn-success" onClick$={() => handleAction(req.id, 'submit')}>提交</button>
                            </>
                          )}
                          {role === 'ops_engineer' && req.status === 'under_review' && (
                            <>
                              <button class="action-btn btn btn-success" onClick$={() => handleAction(req.id, 'process')}>办理</button>
                              <button class="action-btn btn btn-warning" onClick$={() => { const r = prompt('退回补正原因：'); if (r) handleAction(req.id, 'request_correction', r); }}>退回补正</button>
                            </>
                          )}
                          {role === 'ops_manager' && req.status === 'completed' && (
                            <>
                              <button class="action-btn btn btn-success" onClick$={() => handleAction(req.id, 'review')}>复核通过</button>
                              <button class="action-btn btn btn-danger" onClick$={() => { const r = prompt('驳回原因：'); if (r) handleAction(req.id, 'reject', r); }}>驳回</button>
                            </>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}

          <h3 style="margin-bottom: 12px; color: #888;">其他领用单（{otherReqs.length}）</h3>
          <div class="card" style="padding: 0; overflow: hidden;">
            <table>
              <thead>
                <tr>
                  <th>领用单号</th>
                  <th>备件名称</th>
                  <th>数量</th>
                  <th>紧急度</th>
                  <th>场景</th>
                  <th>状态</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                {otherReqs.map((req) => (
                  <tr key={req.id}>
                    <td>
                      <Link href={`/requisitions/${req.id}`} style="color: #1a73e8;">
                        {req.requisition_no}
                      </Link>
                    </td>
                    <td>{req.spare_part_name}</td>
                    <td>{req.quantity}</td>
                    <td class={`urgency-${req.urgency}`}>{urgencyLabel(req.urgency)}</td>
                    <td><span class={scenarioBadgeClass(req.scenario)}>{scenarioLabel(req.scenario)}</span></td>
                    <td><span class={statusBadgeClass(req.status)}>{statusLabel(req.status)}</span></td>
                    <td>
                      <Link href={`/requisitions/${req.id}`} class="action-btn btn btn-outline" style="padding: 4px 10px; font-size: 12px;">详情</Link>
                    </td>
                  </tr>
                ))}
                {otherReqs.length === 0 && (
                  <tr><td colSpan={7} style="text-align: center; color: #999; padding: 20px;">暂无</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
        <div class="home-side">
          <div class="summary-card" id="applications-card">
            <h4>备件申领摘要</h4>
            <div class="count">{applications.value.length}</div>
            <div class="summary-detail">
              {applications.value.slice(0, 5).map((a) => (
                <Link
                  href={`/requisitions?status=${a.status === 'completed' ? 'completed' : a.status === 'out_of_stock' ? 'under_review' : 'pending_correction'}`}
                  class="summary-item summary-link"
                  key={a.id}
                  title={`来源：${a.requisition_no || '—'}`}
                >
                  <span class="summary-name">{a.part_name}</span>
                  <span class="summary-qty">×{a.quantity}</span>
                  <span class={`badge ${a.status === 'completed' ? 'badge-green' : a.status === 'out_of_stock' ? 'badge-red' : 'badge-yellow'}`} style="font-size: 11px;">
                    {a.status === 'completed' ? '已完成' : a.status === 'out_of_stock' ? '缺料' : a.status === 'approved' ? '已批准' : '待处理'}
                  </span>
                </Link>
              ))}
            </div>
            <Link href="/stats#applications-detail" class="link">查看申领明细 →</Link>
          </div>
          <div class="summary-card" id="maintenance-card">
            <h4>维修使用摘要</h4>
            <div class="count" style="color: #34a853;">{maintenance.value.length}</div>
            <div class="summary-detail">
              {maintenance.value.slice(0, 5).map((m) => (
                <Link
                  href="/stats#maintenance-detail"
                  class="summary-item summary-link"
                  key={m.id}
                  title={`来源：${m.requisition_no || '—'}`}
                >
                  <span class="summary-name">{m.part_name}</span>
                  <span class="summary-qty">×{m.quantity}</span>
                  <span style="font-size: 11px; color: #888;">{m.equipment}</span>
                </Link>
              ))}
            </div>
            <Link href="/stats#maintenance-detail" class="link">查看维修明细 →</Link>
          </div>
          <div class="summary-card" id="inventory-card">
            <h4>库存回写摘要</h4>
            <div class="count" style="color: #fbab18;">{inventory.value.length}</div>
            <div class="summary-detail">
              {inventory.value.slice(0, 5).map((i) => (
                <Link
                  href="/stats#inventory-detail"
                  class="summary-item summary-link"
                  key={i.id}
                  title={`来源：${i.requisition_no || '—'}`}
                >
                  <span class="summary-name">{i.part_name}</span>
                  <span class="summary-qty" style={{ color: i.quantity_change > 0 ? '#34a853' : '#ea4335' }}>
                    {i.quantity_change > 0 ? '+' : ''}{i.quantity_change}
                  </span>
                  <span style="font-size: 11px; color: #888;">{i.reason || '—'}</span>
                </Link>
              ))}
            </div>
            <Link href="/stats#inventory-detail" class="link">查看库存明细 →</Link>
          </div>
        </div>
      </div>
    </div>
  );
});
