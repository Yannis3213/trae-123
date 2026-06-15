<script>
  import { onMount } from 'svelte';
  import { goto } from '$app/navigation';
  import { 
    getStatistics, 
    getCurrentUser,
    statusLabels, 
    severityLabels,
    warningLabels,
    roleLabels
  } from '$lib/api';

  let user = null;
  let statistics = null;
  let loading = true;

  onMount(() => {
    user = getCurrentUser();
    loadStatistics();
  });

  async function loadStatistics() {
    if (!user) return;
    
    loading = true;
    try {
      const result = await getStatistics(user.role);
      if (result.success) {
        statistics = result.data;
      }
    } catch (e) {
      console.error(e);
    } finally {
      loading = false;
    }
  }

  function goToDetail(id) {
    goto(`/defects/${id}`);
  }

  function getStatusClass(status) {
    switch (status) {
      case 'pending_correction': return 'status-pending';
      case 'reviewing': return 'status-reviewing';
      case 'completed': return 'status-completed';
      default: return '';
    }
  }

  function getSeverityClass(severity) {
    switch (severity) {
      case 'high': return 'sev-high';
      case 'medium': return 'sev-medium';
      case 'low': return 'sev-low';
      default: return '';
    }
  }

  function getWarningClass(level) {
    switch (level) {
      case 'high': return 'warn-high';
      case 'normal': return 'warn-normal';
      case 'low': return 'warn-low';
      default: return '';
    }
  }

  function canShowPending() {
    return !user?.role || user?.role === 'registrar';
  }

  function canShowProcessing() {
    return !user?.role || user?.role === 'auditor';
  }

  function canShowArchiving() {
    return !user?.role || user?.role === 'reviewer';
  }

  function canShowCompleted() {
    return !user?.role || user?.role === 'reviewer';
  }

  function getHandlerDisplayName(item) {
    return item?.handler_real_name || item?.current_handler || '-';
  }

  function getSubmitterDisplayName(item) {
    return item?.submitter_real_name || item?.submitter || '-';
  }

  function getArchiveDisplayName(item) {
    return item?.archive_real_name || item?.archive_handler || '-';
  }
</script>

<div class="statistics-page">
  <div class="page-header">
    <h2 class="page-title">统计工作台</h2>
    {#if user}
      <div class="user-context">
        当前身份：<span class="role-tag">{roleLabels[user.role]}</span>
        <span class="user-name-tag">{user.real_name}</span>
      </div>
    {/if}
  </div>

  {#if loading}
    <div class="loading">加载中...</div>
  {:else if !statistics}
    <div class="empty">暂无统计数据</div>
  {:else}
    <div class="statistics-content">
      <div class="stats-overview">
        <div class="stat-card total">
          <div class="stat-label">我负责的缺陷处理单</div>
          <div class="stat-value">{statistics.total}</div>
        </div>

        {#if canShowPending()}
          <div class="stat-card pending">
            <div class="stat-label">待补正</div>
            <div class="stat-value">{statistics.by_status.pending_correction}</div>
            <div class="stat-handler">登记员：{user?.real_name || '朱骏'}</div>
            {#if statistics.by_status.pending_correction > 0}
              <button class="quick-action-btn" on:click={() => goto('/defects')}>立即处理 →</button>
            {/if}
          </div>
        {/if}

        {#if canShowProcessing()}
          <div class="stat-card processing">
            <div class="stat-label">办理中</div>
            <div class="stat-value">{statistics.by_status.processing}</div>
            <div class="stat-handler">开发负责人：{user?.real_name || '程功'}</div>
            {#if statistics.by_status.processing > 0}
              <button class="quick-action-btn" on:click={() => goto('/defects')}>立即办理 →</button>
            {/if}
          </div>
        {/if}

        {#if canShowArchiving()}
          <div class="stat-card archiving">
            <div class="stat-label">待归档</div>
            <div class="stat-value">{statistics.by_status.archiving}</div>
            <div class="stat-handler">交付经理：{user?.real_name || '孟翔'}</div>
            {#if statistics.by_status.archiving > 0}
              <button class="quick-action-btn" on:click={() => goto('/defects')}>立即归档 →</button>
            {/if}
          </div>
        {/if}

        {#if canShowCompleted()}
          <div class="stat-card completed">
            <div class="stat-label">办结</div>
            <div class="stat-value">{statistics.by_status.completed}</div>
          </div>
        {/if}
      </div>

      <div class="stats-warnings">
        <div class="warning-card high">
          <div class="warning-icon">⚠</div>
          <div class="warning-info">
            <div class="warning-label">高危严重程度</div>
            <div class="warning-count">{statistics.by_severity.high}</div>
          </div>
        </div>
        <div class="warning-card danger">
          <div class="warning-icon">🔴</div>
          <div class="warning-info">
            <div class="warning-label">红色预警</div>
            <div class="warning-count">{statistics.by_warning.high}</div>
          </div>
        </div>
        <div class="warning-card normal">
          <div class="warning-icon">🟡</div>
          <div class="warning-info">
            <div class="warning-label">黄色预警</div>
            <div class="warning-count">{statistics.by_warning.normal}</div>
          </div>
        </div>
        <div class="warning-card overdue">
          <div class="warning-icon">⏰</div>
          <div class="warning-info">
            <div class="warning-label">已逾期</div>
            <div class="warning-count">{statistics.overdue}</div>
          </div>
        </div>
      </div>

      {#if canShowPending() && statistics.pending_list?.length > 0}
        <div class="list-section">
          <h3 class="section-title">
            待补正缺陷处理单
            <span class="section-subtitle">我负责登记补正的缺陷单</span>
          </h3>
          <div class="list-container">
            <table class="data-table">
              <thead>
                <tr>
                  <th>缺陷单号</th>
                  <th>标题</th>
                  <th>严重程度</th>
                  <th>预警等级</th>
                  <th>登记人</th>
                  <th>版本</th>
                  <th>审计备注</th>
                  <th>截止日期</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                {#each statistics.pending_list as item}
                  <tr class="table-row">
                    <td class="defect-no">{item.defect_no}</td>
                    <td class="defect-title">{item.title}</td>
                    <td>
                      <span class="severity-tag {getSeverityClass(item.severity)}">
                        {severityLabels[item.severity]}
                      </span>
                    </td>
                    <td>
                      <span class="warning-tag {getWarningClass(item.warning_level)}">
                        {warningLabels[item.warning_level]}
                      </span>
                    </td>
                    <td>{getSubmitterDisplayName(item)}</td>
                    <td><span class="version-badge">v{item.version}</span></td>
                    <td class="audit-remark-cell">{item.audit_remark || '-'}</td>
                    <td class="{item.is_overdue ? 'overdue' : ''}">{item.due_date || '-'}</td>
                    <td>
                      <button class="link-btn" on:click={() => goToDetail(item.id)}>补正办理</button>
                    </td>
                  </tr>
                {/each}
              </tbody>
            </table>
          </div>
        </div>
      {/if}

      {#if canShowProcessing() && statistics.processing_list?.length > 0}
        <div class="list-section">
          <h3 class="section-title">
            办理中缺陷处理单
            <span class="section-subtitle">我负责开发办理的缺陷单</span>
          </h3>
          <div class="list-container">
            <table class="data-table">
              <thead>
                <tr>
                  <th>缺陷单号</th>
                  <th>标题</th>
                  <th>严重程度</th>
                  <th>预警等级</th>
                  <th>当前处理人</th>
                  <th>版本</th>
                  <th>审计备注</th>
                  <th>截止日期</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                {#each statistics.processing_list as item}
                  <tr class="table-row">
                    <td class="defect-no">{item.defect_no}</td>
                    <td class="defect-title">{item.title}</td>
                    <td>
                      <span class="severity-tag {getSeverityClass(item.severity)}">
                        {severityLabels[item.severity]}
                      </span>
                    </td>
                    <td>
                      <span class="warning-tag {getWarningClass(item.warning_level)}">
                        {warningLabels[item.warning_level]}
                      </span>
                    </td>
                    <td>{getHandlerDisplayName(item)}</td>
                    <td><span class="version-badge">v{item.version}</span></td>
                    <td class="audit-remark-cell">{item.audit_remark || '-'}</td>
                    <td class="{item.is_overdue ? 'overdue' : ''}">{item.due_date || '-'}</td>
                    <td>
                      <button class="link-btn" on:click={() => goToDetail(item.id)}>办理完成</button>
                    </td>
                  </tr>
                {/each}
              </tbody>
            </table>
          </div>
        </div>
      {/if}

      {#if canShowArchiving() && statistics.archiving_list?.length > 0}
        <div class="list-section">
          <h3 class="section-title">
            待归档缺陷处理单
            <span class="section-subtitle">我负责复核归档的缺陷单</span>
          </h3>
          <div class="list-container">
            <table class="data-table">
              <thead>
                <tr>
                  <th>缺陷单号</th>
                  <th>标题</th>
                  <th>严重程度</th>
                  <th>预警等级</th>
                  <th>复核人</th>
                  <th>版本</th>
                  <th>审计备注</th>
                  <th>截止日期</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                {#each statistics.archiving_list as item}
                  <tr class="table-row">
                    <td class="defect-no">{item.defect_no}</td>
                    <td class="defect-title">{item.title}</td>
                    <td>
                      <span class="severity-tag {getSeverityClass(item.severity)}">
                        {severityLabels[item.severity]}
                      </span>
                    </td>
                    <td>
                      <span class="warning-tag {getWarningClass(item.warning_level)}">
                        {warningLabels[item.warning_level]}
                      </span>
                    </td>
                    <td>{getHandlerDisplayName(item)}</td>
                    <td><span class="version-badge">v{item.version}</span></td>
                    <td class="audit-remark-cell">{item.audit_remark || '-'}</td>
                    <td class="{item.is_overdue ? 'overdue' : ''}">{item.due_date || '-'}</td>
                    <td>
                      <button class="link-btn" on:click={() => goToDetail(item.id)}>复核归档</button>
                    </td>
                  </tr>
                {/each}
              </tbody>
            </table>
          </div>
        </div>
      {/if}

      {#if canShowCompleted() && statistics.completed_list?.length > 0}
        <div class="list-section">
          <h3 class="section-title">
            已办结缺陷处理单
            <span class="section-subtitle">我复核完成归档的记录</span>
          </h3>
          <div class="list-container">
            <table class="data-table">
              <thead>
                <tr>
                  <th>缺陷单号</th>
                  <th>标题</th>
                  <th>严重程度</th>
                  <th>归档人</th>
                  <th>版本</th>
                  <th>审计备注</th>
                  <th>归档时间</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                {#each statistics.completed_list as item}
                  <tr class="table-row">
                    <td class="defect-no">{item.defect_no}</td>
                    <td class="defect-title">{item.title}</td>
                    <td>
                      <span class="severity-tag {getSeverityClass(item.severity)}">
                        {severityLabels[item.severity]}
                      </span>
                    </td>
                    <td>{getArchiveDisplayName(item)}</td>
                    <td><span class="version-badge">v{item.version}</span></td>
                    <td class="audit-remark-cell">{item.audit_remark || '-'}</td>
                    <td>{item.archive_time || '-'}</td>
                    <td>
                      <button class="link-btn" on:click={() => goToDetail(item.id)}>查看详情</button>
                    </td>
                  </tr>
                {/each}
              </tbody>
            </table>
          </div>
        </div>
      {/if}
    </div>
  {/if}
</div>

<style>
  .statistics-page {
    max-width: 1200px;
    margin: 0 auto;
  }

  .page-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 24px;
  }

  .page-title {
    margin: 0;
    font-size: 24px;
    color: #1a365d;
    font-weight: 600;
  }

  .user-context {
    font-size: 14px;
    color: #4a5568;
    display: flex;
    align-items: center;
    gap: 10px;
  }

  .role-tag {
    padding: 4px 10px;
    background: #ebf8ff;
    color: #2b6cb0;
    border-radius: 12px;
    font-weight: 500;
  }

  .user-name-tag {
    padding: 4px 10px;
    background: #f0fff4;
    color: #276749;
    border-radius: 12px;
    font-weight: 500;
  }

  .loading, .empty {
    text-align: center;
    padding: 60px;
    color: #718096;
    background: white;
    border-radius: 8px;
  }

  .statistics-content {
    display: flex;
    flex-direction: column;
    gap: 24px;
  }

  .stats-overview {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
    gap: 16px;
  }

  .stat-card {
    background: white;
    border-radius: 8px;
    padding: 20px;
    box-shadow: 0 1px 3px rgba(0,0,0,0.1);
    text-align: center;
    border-left: 4px solid #cbd5e0;
    transition: all 0.2s;
    position: relative;
  }

  .stat-card:hover {
    transform: translateY(-2px);
    box-shadow: 0 4px 12px rgba(0,0,0,0.15);
  }

  .stat-card.total { border-left-color: #1a365d; background: linear-gradient(135deg, #f7fafc 0%, #edf2f7 100%); }
  .stat-card.pending { border-left-color: #eab308; }
  .stat-card.processing { border-left-color: #2563eb; }
  .stat-card.archiving { border-left-color: #0891b2; }
  .stat-card.completed { border-left-color: #16a34a; }

  .stat-label {
    font-size: 14px;
    color: #4a5568;
    margin-bottom: 8px;
  }

  .stat-value {
    font-size: 36px;
    font-weight: 700;
    color: #1a365d;
    line-height: 1.2;
  }

  .stat-handler {
    font-size: 12px;
    color: #718096;
    margin-top: 8px;
  }

  .quick-action-btn {
    margin-top: 12px;
    padding: 6px 14px;
    background: linear-gradient(135deg, #3182ce 0%, #2c5282 100%);
    color: white;
    border: none;
    border-radius: 20px;
    font-size: 12px;
    font-weight: 500;
    cursor: pointer;
    transition: all 0.2s;
  }

  .quick-action-btn:hover {
    transform: scale(1.05);
    box-shadow: 0 2px 8px rgba(49, 130, 206, 0.4);
  }

  .stats-warnings {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
    gap: 16px;
  }

  .warning-card {
    background: white;
    border-radius: 8px;
    padding: 20px;
    box-shadow: 0 1px 3px rgba(0,0,0,0.1);
    display: flex;
    align-items: center;
    gap: 16px;
    transition: all 0.2s;
  }

  .warning-card:hover {
    transform: translateY(-2px);
    box-shadow: 0 4px 12px rgba(0,0,0,0.15);
  }

  .warning-card.high { border-left: 4px solid #dc2626; }
  .warning-card.danger { border-left: 4px solid #ef4444; }
  .warning-card.normal { border-left: 4px solid #f59e0b; }
  .warning-card.overdue { border-left: 4px solid #7c3aed; }

  .warning-icon {
    font-size: 32px;
  }

  .warning-info {
    flex: 1;
  }

  .warning-label {
    font-size: 14px;
    color: #4a5568;
    margin-bottom: 4px;
  }

  .warning-count {
    font-size: 28px;
    font-weight: 700;
    color: #1a365d;
  }

  .list-section {
    background: white;
    border-radius: 8px;
    padding: 24px;
    box-shadow: 0 1px 3px rgba(0,0,0,0.1);
  }

  .section-title {
    margin: 0 0 20px 0;
    font-size: 18px;
    color: #1a365d;
    font-weight: 600;
    display: flex;
    align-items: center;
    gap: 12px;
  }

  .section-subtitle {
    font-size: 14px;
    color: #718096;
    font-weight: normal;
  }

  .list-container {
    overflow-x: auto;
  }

  .data-table {
    width: 100%;
    border-collapse: collapse;
    font-size: 14px;
  }

  .data-table th {
    background: #f7fafc;
    padding: 12px;
    text-align: left;
    font-weight: 600;
    color: #2d3748;
    border-bottom: 2px solid #e2e8f0;
    white-space: nowrap;
  }

  .data-table td {
    padding: 12px;
    border-bottom: 1px solid #e2e8f0;
    vertical-align: top;
  }

  .table-row:hover {
    background: #f7fafc;
  }

  .defect-no {
    color: #3182ce;
    font-weight: 500;
    white-space: nowrap;
  }

  .defect-title {
    max-width: 220px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .audit-remark-cell {
    max-width: 180px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    color: #718096;
    font-size: 13px;
  }

  .version-badge {
    padding: 3px 9px;
    background: #edf2f7;
    color: #4a5568;
    border-radius: 10px;
    font-size: 12px;
    font-weight: 500;
    white-space: nowrap;
  }

  .overdue {
    color: #dc2626;
    font-weight: 500;
    white-space: nowrap;
  }

  .severity-tag, .warning-tag, .status-tag {
    display: inline-block;
    padding: 2px 10px;
    border-radius: 12px;
    font-size: 12px;
    white-space: nowrap;
  }

  .sev-high { background: #fff5f5; color: #c53030; }
  .sev-medium { background: #fffaf0; color: #c05621; }
  .sev-low { background: #f0fff4; color: #2f855a; }
  .status-pending { background: #fefce8; color: #a16207; }
  .status-reviewing { background: #dbeafe; color: #1d4ed8; }
  .status-completed { background: #dcfce7; color: #15803d; }
  .warn-high { background: #fee2e2; color: #dc2626; font-weight: 500; }
  .warn-normal { background: #fef3c7; color: #d97706; }
  .warn-low { background: #d1fae5; color: #059669; }

  .link-btn {
    background: none;
    border: none;
    color: #3182ce;
    cursor: pointer;
    padding: 4px 8px;
    font-size: 13px;
    white-space: nowrap;
  }

  .link-btn:hover {
    text-decoration: underline;
  }
</style>
