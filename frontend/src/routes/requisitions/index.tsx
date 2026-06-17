import { component$, useSignal, $, useTask$ } from '@builder.io/qwik';
import { apiFetch } from '../../utils/api';
import { Link } from '@builder.io/qwik-city';
import type { Requisition } from '../../types';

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

const statusFilters = [
  { value: '', label: '全部' },
  { value: 'pending_correction', label: '待补正' },
  { value: 'under_review', label: '复核中' },
  { value: 'completed', label: '办结' },
  { value: 'rejected', label: '退回' },
];

const scenarioFilters = [
  { value: '', label: '全部场景' },
  { value: 'normal', label: '顺利' },
  { value: 'out_of_stock', label: '缺料' },
  { value: 'timeout', label: '超时' },
  { value: 'returned', label: '退回补正' },
  { value: 'conflict', label: '状态冲突' },
];

export default component$(() => {
  const requisitions = useSignal<Requisition[]>([]);
  const filterStatus = useSignal('');
  const filterScenario = useSignal('');
  const loading = useSignal(true);

  useTask$(async ({ track }) => {
    track(() => filterStatus.value);
    track(() => filterScenario.value);
    loading.value = true;
    try {
      const params: string[] = [];
      if (filterStatus.value) params.push(`status=${filterStatus.value}`);
      if (filterScenario.value) params.push(`scenario=${filterScenario.value}`);
      const query = params.length > 0 ? `?${params.join('&')}` : '';
      const data = await apiFetch<Requisition[]>(`/requisitions${query}`);
      requisitions.value = data;
    } catch {
    } finally {
      loading.value = false;
    }
  });

  return (
    <div>
      <h1 class="page-title">备件领用单</h1>
      <div class="filter-bar">
        {statusFilters.map((f) => (
          <button
            key={f.value}
            class={`filter-btn ${filterStatus.value === f.value ? 'active' : ''}`}
            onClick$={() => (filterStatus.value = f.value)}
          >
            {f.label}
          </button>
        ))}
      </div>
      <div class="filter-bar" style="margin-top: 8px;">
        {scenarioFilters.map((f) => (
          <button
            key={f.value}
            class={`filter-btn ${filterScenario.value === f.value ? 'active' : ''}`}
            onClick$={() => (filterScenario.value = f.value)}
          >
            {f.label}
          </button>
        ))}
      </div>
      {loading.value ? (
        <div class="loading-text">加载中...</div>
      ) : (
        <div class="card" style="padding: 0; overflow: hidden;">
          <table>
            <thead>
              <tr>
                <th>领用单号</th>
                <th>备件名称</th>
                <th>备件编码</th>
                <th>数量</th>
                <th>紧急度</th>
                <th>场景</th>
                <th>状态</th>
                <th>充电站</th>
                <th>申请人</th>
                <th>创建时间</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {requisitions.value.map((req) => (
                <tr key={req.id}>
                  <td>{req.requisition_no}</td>
                  <td>{req.spare_part_name}</td>
                  <td style="font-family: monospace; font-size: 12px;">{req.spare_part_code}</td>
                  <td>{req.quantity}</td>
                  <td class={`urgency-${req.urgency}`}>{urgencyLabel(req.urgency)}</td>
                  <td><span class={scenarioBadgeClass(req.scenario)}>{scenarioLabel(req.scenario)}</span></td>
                  <td><span class={statusBadgeClass(req.status)}>{statusLabel(req.status)}</span></td>
                  <td>{req.station}</td>
                  <td>{req.applicant}</td>
                  <td style="font-size: 12px; color: #888;">{req.created_at}</td>
                  <td>
                    <Link href={`/requisitions/${req.id}`} class="btn btn-outline" style="padding: 3px 10px; font-size: 12px;">
                      详情
                    </Link>
                  </td>
                </tr>
              ))}
              {requisitions.value.length === 0 && (
                <tr>
                  <td colSpan={11} style="text-align: center; color: #999; padding: 30px;">暂无数据</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
});
