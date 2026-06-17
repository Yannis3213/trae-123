import { component$, useSignal, $, useTask$ } from '@builder.io/qwik';
import { useLocation, useNavigate, Link } from '@builder.io/qwik-city';
import { apiFetch } from '../../utils/api';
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

function buildSearch(status: string, scenario: string, search: string): string {
  const params: string[] = [];
  if (status) params.push(`status=${status}`);
  if (scenario) params.push(`scenario=${scenario}`);
  if (search.trim()) params.push(`search=${encodeURIComponent(search.trim())}`);
  return params.length > 0 ? `?${params.join('&')}` : '';
}

export default component$(() => {
  const loc = useLocation();
  const nav = useNavigate();
  const initialStatus = (loc.url.searchParams.get('status') || '');
  const initialScenario = (loc.url.searchParams.get('scenario') || '');
  const initialSearch = (loc.url.searchParams.get('search') || '');

  const requisitions = useSignal<Requisition[]>([]);
  const filterStatus = useSignal(initialStatus);
  const filterScenario = useSignal(initialScenario);
  const searchInput = useSignal(initialSearch);
  const searchValue = useSignal(initialSearch);
  const loading = useSignal(true);

  useTask$(async ({ track }) => {
    track(() => filterStatus.value);
    track(() => filterScenario.value);
    track(() => searchValue.value);
    loading.value = true;
    try {
      const query = buildSearch(filterStatus.value, filterScenario.value, searchValue.value);
      const data = await apiFetch<Requisition[]>(`/requisitions${query}`);
      requisitions.value = data;
    } catch {
    } finally {
      loading.value = false;
    }
  });

  const hasFilter = filterStatus.value || filterScenario.value || searchValue.value;

  const onFilterChange = $(() => {
    const path = buildSearch(filterStatus.value, filterScenario.value, searchInput.value);
    nav(`/requisitions${path}`);
    searchValue.value = searchInput.value;
  });

  const onClearFilter = $(() => {
    filterStatus.value = '';
    filterScenario.value = '';
    searchInput.value = '';
    searchValue.value = '';
    nav('/requisitions');
  });

  return (
    <div>
      <h1 class="page-title">备件领用单</h1>

      {hasFilter && (
        <div class="card" style="padding: 10px 16px; margin-bottom: 16px;">
          <div style="display: flex; align-items: center; gap: 10px; flex-wrap: wrap;">
            <span style="font-size: 13px; color: #555;">当前筛选：</span>
            {filterStatus.value && (
              <span class="badge badge-blue" style="font-size: 12px;">
                状态：{statusLabel(filterStatus.value)}
              </span>
            )}
            {filterScenario.value && (
              <span class="badge badge-yellow" style="font-size: 12px;">
                场景：{scenarioLabel(filterScenario.value)}
              </span>
            )}
            {searchValue.value && (
              <span class="badge badge-green" style="font-size: 12px;">
                搜索："{searchValue.value}"
              </span>
            )}
            <button class="btn btn-outline" style="padding: 3px 10px; font-size: 12px; margin-left: auto;" onClick$={onClearFilter}>
              清除筛选
            </button>
          </div>
        </div>
      )}

      <div class="card" style="padding: 12px 16px; margin-bottom: 12px;">
        <div style="display: flex; gap: 10px; align-items: center; flex-wrap: wrap;">
          <input
            type="text"
            placeholder="搜索单号/备件名称/备件编码..."
            value={searchInput.value}
            onInput$={(e) => (searchInput.value = (e.target as HTMLInputElement).value)}
            onKeyUp$={(e) => {
              if ((e as KeyboardEvent).key === 'Enter') onFilterChange();
            }}
            style="padding: 7px 10px; border: 1px solid #ddd; border-radius: 4px; min-width: 280px; font-size: 13px;"
          />
          <button class="btn btn-primary" style="padding: 6px 14px; font-size: 13px;" onClick$={onFilterChange}>
            搜索
          </button>
        </div>
      </div>

      <div class="filter-bar">
        {statusFilters.map((f) => (
          <button
            key={f.value}
            class={`filter-btn ${filterStatus.value === f.value ? 'active' : ''}`}
            onClick$={() => {
              filterStatus.value = f.value;
              nav(`/requisitions${buildSearch(filterStatus.value, filterScenario.value, searchInput.value)}`);
            }}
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
            onClick$={() => {
              filterScenario.value = f.value;
              nav(`/requisitions${buildSearch(filterStatus.value, filterScenario.value, searchInput.value)}`);
            }}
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
                  <td style="font-family: monospace; font-size: 12px;">{req.requisition_no}</td>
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
