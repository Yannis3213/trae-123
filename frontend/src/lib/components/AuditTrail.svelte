<script>
  import { onMount } from 'svelte';
  import { records } from '../stores/records';
  import { formatDate } from '../utils/date';
  import { ROLE_LABELS } from '../utils/role';

  export let recordId;

  let auditLogs = [];
  let loading = false;
  let error = '';

  const actionLabels = {
    'create': '创建记录',
    'update': '更新记录',
    'submit': '提交复核',
    'approve': '核验通过',
    'reject': '退回修改',
    'archive': '归档',
    'upload_attachment': '上传附件',
    'delete_attachment': '删除附件'
  };

  const loadAuditTrail = async () => {
    if (!recordId) return;
    
    loading = true;
    error = '';
    try {
      auditLogs = await records.fetchAuditTrail(recordId);
    } catch (err) {
      error = err.message || '加载审计轨迹失败';
    } finally {
      loading = false;
    }
  };

  onMount(() => {
    loadAuditTrail();
  });

  $: if (recordId) {
    loadAuditTrail();
  }
</script>

<div class="audit-trail">
  <div class="section-header">
    <h3>审计轨迹</h3>
  </div>

  {#if loading}
    <div class="loading">加载中...</div>
  {:else if error}
    <div class="error-message">{error}</div>
  {:else if auditLogs.length === 0}
    <div class="empty-state">暂无审计记录</div>
  {:else}
    <div class="timeline">
      {#each auditLogs as log, index (log.id)}
        <div class="timeline-item">
          <div class="timeline-marker {index === 0 ? 'first' : ''}">
            <div class="marker-dot"></div>
            {#if index < auditLogs.length - 1}
              <div class="marker-line"></div>
            {/if}
          </div>
          <div class="timeline-content">
            <div class="timeline-header">
              <span class="action-badge">
                {actionLabels[log.action] || log.action}
              </span>
              <span class="timestamp">{formatDate(log.created_at)}</span>
            </div>
            <div class="timeline-body">
              <p class="operator">
                操作人: {log.operator_name || '-'} 
                ({log.operator_role ? ROLE_LABELS[log.operator_role] || log.operator_role : '未知角色'})
              </p>
              {#if log.remarks}
                <p class="remarks">备注: {log.remarks}</p>
              {/if}
              {#if log.anomaly_reason}
                <p class="anomaly">异常原因: {log.anomaly_reason}</p>
              {/if}
              {#if log.metadata && Object.keys(log.metadata).length > 0}
                <div class="metadata">
                  {#each Object.entries(log.metadata) as [key, value]}
                    <span class="meta-item">
                      <span class="meta-key">{key}:</span>
                      <span class="meta-value">{JSON.stringify(value)}</span>
                    </span>
                  {/each}
                </div>
              {/if}
            </div>
          </div>
        </div>
      {/each}
    </div>
  {/if}
</div>

<style>
  .audit-trail {
    background: white;
    border-radius: 8px;
    padding: 20px;
  }

  .section-header h3 {
    margin: 0 0 20px 0;
    font-size: 18px;
    font-weight: 600;
    color: #111827;
  }

  .loading,
  .empty-state {
    text-align: center;
    padding: 40px 20px;
    color: #9ca3af;
  }

  .error-message {
    background: #fef2f2;
    color: #dc2626;
    padding: 12px 16px;
    border-radius: 6px;
    margin-bottom: 16px;
  }

  .timeline {
    position: relative;
  }

  .timeline-item {
    display: flex;
    gap: 16px;
    margin-bottom: 24px;
  }

  .timeline-item:last-child {
    margin-bottom: 0;
  }

  .timeline-marker {
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: center;
    width: 20px;
    flex-shrink: 0;
  }

  .marker-dot {
    width: 12px;
    height: 12px;
    border-radius: 50%;
    background: #2563eb;
    border: 2px solid white;
    box-shadow: 0 0 0 2px #2563eb;
    z-index: 1;
  }

  .timeline-marker.first .marker-dot {
    background: #22c55e;
    box-shadow: 0 0 0 2px #22c55e;
  }

  .marker-line {
    width: 2px;
    flex: 1;
    background: #e5e7eb;
    margin-top: 4px;
  }

  .timeline-content {
    flex: 1;
    background: #f9fafb;
    border-radius: 8px;
    padding: 16px;
  }

  .timeline-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 12px;
  }

  .action-badge {
    display: inline-block;
    padding: 4px 12px;
    background: #dbeafe;
    color: #1d4ed8;
    border-radius: 12px;
    font-size: 12px;
    font-weight: 500;
  }

  .timestamp {
    font-size: 12px;
    color: #6b7280;
  }

  .timeline-body p {
    margin: 4px 0;
    font-size: 13px;
    color: #374151;
  }

  .operator {
    font-weight: 500;
  }

  .remarks {
    color: #4b5563;
  }

  .anomaly {
    color: #dc2626;
    background: #fef2f2;
    padding: 8px 12px;
    border-radius: 4px;
    margin-top: 8px !important;
  }

  .metadata {
    margin-top: 8px;
    padding-top: 8px;
    border-top: 1px dashed #e5e7eb;
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }

  .meta-item {
    font-size: 11px;
    background: white;
    padding: 4px 8px;
    border-radius: 4px;
    color: #6b7280;
  }

  .meta-key {
    color: #9ca3af;
    margin-right: 4px;
  }

  .meta-value {
    color: #374151;
    font-family: monospace;
  }
</style>
