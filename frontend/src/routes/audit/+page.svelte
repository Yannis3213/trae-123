<script>
  import { toast } from '$lib/stores';
  import { api, formatDateTime } from '$lib/api';
  import { onMount } from 'svelte';

  let logs = [];
  let stats = null;
  let total = 0;
  let page = 1;
  let pageSize = 20;
  let loading = false;

  let filters = {
    action: '',
    operator: '',
    start_date: '',
    end_date: '',
  };

  const actionOptions = [
    { value: '', label: '全部操作' },
    { value: 'create', label: '创建' },
    { value: 'accept', label: '接单' },
    { value: 'process', label: '办理' },
    { value: 'supplement', label: '补正' },
    { value: 'review', label: '复核' },
    { value: 'approve', label: '验收通过' },
    { value: 'return', label: '退回' },
    { value: 'material_missing', label: '缺材料' },
    { value: 'overdue', label: '逾期' },
    { value: 'concurrency_conflict', label: '并发冲突' },
    { value: 'import', label: '导入' },
  ];

  onMount(() => {
    loadData();
    loadStats();
  });

  async function loadData() {
    loading = true;
    try {
      const params = new URLSearchParams({
        page,
        page_size: pageSize,
        ...filters,
      });
      const data = await api.get(`/audit/logs?${params.toString()}`);
      logs = data.items;
      total = data.total;
    } catch (err) {
      toast.error(err.message || '加载失败');
    } finally {
      loading = false;
    }
  }

  async function loadStats() {
    try {
      stats = await api.get('/audit/stats');
    } catch (err) {
      console.error('加载统计失败', err);
    }
  }

  function search() {
    page = 1;
    loadData();
  }

  function resetFilters() {
    filters = { action: '', operator: '', start_date: '', end_date: '' };
    page = 1;
    loadData();
  }

  $: totalPages = Math.ceil(total / pageSize);

  function goToPage(p) {
    if (p < 1 || p > totalPages) return;
    page = p;
    loadData();
  }
</script>

<div class="page-header">
  <div>
    <h1>审计日志</h1>
    <p style="color: var(--gray-500); font-size: 13px; margin-top: 4px;">
      全量操作记录、责任追溯、异常拦截审计
    </p>
  </div>
</div>

{#if stats}
  <div class="stats-grid">
    <div class="stat-card">
      <div class="number">{stats.total_logs}</div>
      <div class="label">总操作记录</div>
    </div>
    <div class="stat-card" style="border-left: 4px solid var(--primary);">
      <div class="number" style="color: var(--primary);">{stats.by_action?.['接单'] || 0}</div>
      <div class="label">接单次数</div>
    </div>
    <div class="stat-card" style="border-left: 4px solid var(--success);">
      <div class="number" style="color: var(--success);">{stats.by_action?.['验收通过'] || 0}</div>
      <div class="label">验收通过</div>
    </div>
    <div class="stat-card" style="border-left: 4px solid var(--warning);">
      <div class="number" style="color: var(--warning);">{stats.by_action?.['缺材料'] || 0}</div>
      <div class="label">缺材料标记</div>
    </div>
    <div class="stat-card" style="border-left: 4px solid var(--danger);">
      <div class="number" style="color: var(--danger);">{stats.recent_anomalies?.length || 0}</div>
      <div class="label">异常记录</div>
    </div>
  </div>
{/if}

{#if stats?.recent_anomalies?.length > 0}
  <div class="card" style="margin-bottom: 20px; border-left: 4px solid var(--danger);">
    <h3 style="font-size: 14px; margin-bottom: 12px; color: var(--danger);">⚠️ 最近异常记录</h3>
    <div style="max-height: 200px; overflow-y: auto;">
      {#each stats.recent_anomalies as anomaly}
        <div style="padding: 8px 0; border-bottom: 1px solid var(--gray-100); font-size: 13px;">
          <div style="display: flex; justify-content: space-between;">
            <span><strong>{anomaly.application_no}</strong> - {anomaly.action_display}</span>
            <span style="color: var(--gray-500);">{formatDateTime(anomaly.created_at)}</span>
          </div>
          <p style="color: var(--gray-600); margin-top: 4px;">{anomaly.remark}</p>
        </div>
      {/each}
    </div>
  </div>
{/if}

<div class="card">
  <div class="filter-bar">
    <div class="filter-item">
      <label>操作类型</label>
      <select bind:value={filters.action} on:change={search}>
        {#each actionOptions as opt}
          <option value={opt.value}>{opt.label}</option>
        {/each}
      </select>
    </div>
    <div class="filter-item">
      <label>操作人</label>
      <input
        type="text"
        placeholder="用户名"
        bind:value={filters.operator}
        on:keydown={(e) => e.key === 'Enter' && search()}
      />
    </div>
    <div class="filter-item">
      <label>开始日期</label>
      <input type="date" bind:value={filters.start_date} on:change={search} />
    </div>
    <div class="filter-item">
      <label>结束日期</label>
      <input type="date" bind:value={filters.end_date} on:change={search} />
    </div>
    <div style="display: flex; gap: 8px;">
      <button on:click={search}>查询</button>
      <button on:click={resetFilters}>重置</button>
    </div>
  </div>

  {#if loading}
    <div style="text-align: center; padding: 40px; color: var(--gray-500);">加载中...</div>
  {:else}
    <table>
      <thead>
        <tr>
          <th>时间</th>
          <th>申请单号</th>
          <th>操作</th>
          <th>操作人</th>
          <th>角色</th>
          <th>状态变更</th>
          <th>备注</th>
        </tr>
      </thead>
      <tbody>
        {#each logs as log}
          <tr>
            <td style="font-size: 12px; color: var(--gray-500);">
              {formatDateTime(log.created_at)}
            </td>
            <td><strong>{log.application_no}</strong></td>
            <td>
              <span class="badge {log.action === 'concurrency_conflict' ? 'badge-returned' : 'badge-pending'}">
                {log.action_display}
              </span>
            </td>
            <td>{log.operator || '系统'}</td>
            <td>{log.operator_role || '-'}</td>
            <td style="font-size: 12px;">
              {#if log.old_status}[{log.old_status}]{/if}
              {#if log.old_status && log.new_status} → {/if}
              {#if log.new_status}[{log.new_status}]{/if}
              {#if !log.old_status && !log.new_status}-{/if}
            </td>
            <td style="font-size: 13px; color: var(--gray-600); max-width: 300px;">
              {log.remark || '-'}
            </td>
          </tr>
        {/each}
        {#if logs.length === 0}
          <tr>
            <td colspan="7" style="text-align: center; padding: 40px; color: var(--gray-500);">
              暂无记录
            </td>
          </tr>
        {/if}
      </tbody>
    </table>

    <div class="pagination">
      <span>共 {total} 条</span>
      <button on:click={() => goToPage(1)} disabled={page === 1}>首页</button>
      <button on:click={() => goToPage(page - 1)} disabled={page === 1}>上一页</button>
      <span>第 {page} / {totalPages} 页</span>
      <button on:click={() => goToPage(page + 1)} disabled={page === totalPages}>下一页</button>
      <button on:click={() => goToPage(totalPages)} disabled={page === totalPages}>末页</button>
    </div>
  {/if}
</div>
