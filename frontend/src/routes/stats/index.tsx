import { component$, useSignal, useTask$ } from '@builder.io/qwik';
import { Link } from '@builder.io/qwik-city';
import { apiFetch } from '../../utils/api';
import type { StatsSummary, StationBreakdown, SparePartApplication, MaintenanceUsage, InventoryWriteback } from '../../types';

function appStatusLabel(s: string): string {
  const map: Record<string, string> = {
    completed: '已完成',
    out_of_stock: '缺料',
    approved: '已批准',
    pending: '待处理',
  };
  return map[s] || s;
}

function appStatusClass(s: string): string {
  if (s === 'completed' || s === 'approved') return 'badge badge-green';
  if (s === 'out_of_stock') return 'badge badge-red';
  return 'badge badge-yellow';
}

export default component$(() => {
  const stats = useSignal<StatsSummary | null>(null);
  const breakdown = useSignal<StationBreakdown[]>([]);
  const applications = useSignal<SparePartApplication[]>([]);
  const maintenance = useSignal<MaintenanceUsage[]>([]);
  const inventory = useSignal<InventoryWriteback[]>([]);
  const loading = useSignal(true);

  useTask$(async () => {
    try {
      const [s, b, apps, maint, inv] = await Promise.all([
        apiFetch<StatsSummary>('/summaries/stats'),
        apiFetch<StationBreakdown[]>('/summaries/breakdown'),
        apiFetch<SparePartApplication[]>('/summaries/applications'),
        apiFetch<MaintenanceUsage[]>('/summaries/maintenance'),
        apiFetch<InventoryWriteback[]>('/summaries/inventory'),
      ]);
      stats.value = s;
      breakdown.value = b;
      applications.value = apps;
      maintenance.value = maint;
      inventory.value = inv;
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

      <h3 class="breakdown-title" id="applications-detail">备件申领明细</h3>
      <div class="card" style="padding: 0; overflow: hidden;">
        <table>
          <thead>
            <tr>
              <th>ID</th>
              <th>备件名称</th>
              <th>数量</th>
              <th>状态</th>
              <th>来源领用单</th>
              <th>创建时间</th>
            </tr>
          </thead>
          <tbody>
            {applications.value.map((a) => (
              <tr key={a.id}>
                <td>{a.id}</td>
                <td>{a.part_name}</td>
                <td>{a.quantity}</td>
                <td><span class={appStatusClass(a.status)}>{appStatusLabel(a.status)}</span></td>
                <td>
                  {a.requisition_no ? (
                    <Link href={`/requisitions?search=${a.requisition_no}`} style={{ color: '#1a73e8', textDecoration: 'none', fontFamily: 'monospace', fontSize: '12px' }}>
                      {a.requisition_no}
                    </Link>
                  ) : <span style="color: #999;">—</span>}
                </td>
                <td style="font-size: 12px; color: #888;">{a.created_at}</td>
              </tr>
            ))}
            {applications.value.length === 0 && (
              <tr>
                <td colSpan={6} style="text-align: center; color: #999; padding: 30px;">暂无数据</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <h3 class="breakdown-title" id="maintenance-detail">维修使用明细</h3>
      <div class="card" style="padding: 0; overflow: hidden;">
        <table>
          <thead>
            <tr>
              <th>ID</th>
              <th>备件名称</th>
              <th>数量</th>
              <th>使用设备</th>
              <th>来源领用单</th>
              <th>创建时间</th>
            </tr>
          </thead>
          <tbody>
            {maintenance.value.map((m) => (
              <tr key={m.id}>
                <td>{m.id}</td>
                <td>{m.part_name}</td>
                <td>{m.quantity}</td>
                <td>{m.equipment || '—'}</td>
                <td>
                  {m.requisition_no ? (
                    <Link href={`/requisitions?search=${m.requisition_no}`} style={{ color: '#1a73e8', textDecoration: 'none', fontFamily: 'monospace', fontSize: '12px' }}>
                      {m.requisition_no}
                    </Link>
                  ) : <span style="color: #999;">—</span>}
                </td>
                <td style="font-size: 12px; color: #888;">{m.created_at}</td>
              </tr>
            ))}
            {maintenance.value.length === 0 && (
              <tr>
                <td colSpan={6} style="text-align: center; color: #999; padding: 30px;">暂无数据</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <h3 class="breakdown-title" id="inventory-detail">库存回写明细</h3>
      <div class="card" style="padding: 0; overflow: hidden;">
        <table>
          <thead>
            <tr>
              <th>ID</th>
              <th>备件名称</th>
              <th>数量变动</th>
              <th>原因</th>
              <th>来源领用单</th>
              <th>创建时间</th>
            </tr>
          </thead>
          <tbody>
            {inventory.value.map((i) => (
              <tr key={i.id}>
                <td>{i.id}</td>
                <td>{i.part_name}</td>
                <td style={{ fontWeight: 600, color: i.quantity_change > 0 ? '#34a853' : '#ea4335' }}>
                  {i.quantity_change > 0 ? '+' : ''}{i.quantity_change}
                </td>
                <td>{i.reason || '—'}</td>
                <td>
                  {i.requisition_no ? (
                    <Link href={`/requisitions?search=${i.requisition_no}`} style={{ color: '#1a73e8', textDecoration: 'none', fontFamily: 'monospace', fontSize: '12px' }}>
                      {i.requisition_no}
                    </Link>
                  ) : <span style="color: #999;">—</span>}
                </td>
                <td style="font-size: 12px; color: #888;">{i.created_at}</td>
              </tr>
            ))}
            {inventory.value.length === 0 && (
              <tr>
                <td colSpan={6} style="text-align: center; color: #999; padding: 30px;">暂无数据</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
});
