<script>
  import { goto } from '$app/navigation';
  import { toast } from '$lib/stores';
  import { api, formatDateTime } from '$lib/api';
  import { onMount } from 'svelte';

  let batches = [];
  let total = 0;
  let page = 1;
  let pageSize = 20;
  let loading = false;
  let showDetail = false;
  let currentBatch = null;
  let batchDetails = [];
  let uploading = false;

  onMount(() => {
    loadBatches();
  });

  async function loadBatches() {
    loading = true;
    try {
      const data = await api.get(`/batch?page=${page}&page_size=${pageSize}`);
      batches = data.items;
      total = data.total;
    } catch (err) {
      toast.error(err.message || '加载失败');
    } finally {
      loading = false;
    }
  }

  async function handleFileUpload(e) {
    const file = e.target.files?.[0];
    if (!file) return;

    uploading = true;
    const formData = new FormData();
    formData.append('file', file);

    try {
      const result = await api.upload('/batch/upload', formData);
      toast.success(`导入完成：成功${result.success_count}条，失败${result.fail_count}条`);
      loadBatches();
    } catch (err) {
      toast.error(err.message || '导入失败');
    } finally {
      uploading = false;
      e.target.value = '';
    }
  }

  async function viewBatchDetail(batch) {
    try {
      const data = await api.get(`/batch/${batch.id}`);
      currentBatch = data.batch;
      batchDetails = data.details;
      showDetail = true;
    } catch (err) {
      toast.error(err.message || '加载详情失败');
    }
  }

  function closeDetail() {
    showDetail = false;
    currentBatch = null;
    batchDetails = [];
  }

  function goToApp(appId) {
    goto(`/applications/${appId}`);
  }

  function getStatusClass(status) {
    if (status === 'completed') return 'badge badge-approved';
    if (status === 'processing') return 'badge badge-accepted';
    return 'badge badge-returned';
  }

  $: totalPages = Math.ceil(total / pageSize);

  function goToPage(p) {
    if (p < 1 || p > totalPages) return;
    page = p;
    loadBatches();
  }
</script>

<div class="page-header">
  <div>
    <h1>批量导入</h1>
    <p style="color: var(--gray-500); font-size: 13px; margin-top: 4px;">
      旅行社批量导入结算申请单，查看导入结果和失败原因
    </p>
  </div>
  <div style="display: flex; gap: 8px;">
    <label for="file-upload" style="cursor: pointer;">
      <input
        id="file-upload"
        type="file"
        accept=".csv,.xlsx"
        style="display: none;"
        on:change={handleFileUpload}
        disabled={uploading}
      />
      <button class="primary" disabled={uploading}>
        {uploading ? '导入中...' : '📥 选择文件导入'}
      </button>
    </label>
  </div>
</div>

<div class="card">
  <p style="color: var(--gray-600); margin-bottom: 16px; font-size: 13px;">
    💡 提示：支持 CSV 格式文件，表头需包含：申请单号、供应商名称、团号、结算金额、结算类型、币种
  </p>

  {#if loading}
    <div style="text-align: center; padding: 40px; color: var(--gray-500);">加载中...</div>
  {:else}
    <table>
      <thead>
        <tr>
          <th>导入批次号</th>
          <th>文件名</th>
          <th>总条数</th>
          <th>成功</th>
          <th>失败</th>
          <th>状态</th>
          <th>导入人</th>
          <th>导入时间</th>
          <th>操作</th>
        </tr>
      </thead>
      <tbody>
        {#each batches as batch}
          <tr>
            <td><strong>{batch.import_no}</strong></td>
            <td>{batch.file_name}</td>
            <td>{batch.total_count}</td>
            <td style="color: var(--success);">{batch.success_count}</td>
            <td style="color: var(--danger);">{batch.fail_count}</td>
            <td>
              <span class={getStatusClass(batch.status)}>
                {batch.status === 'completed' ? '已完成' : batch.status === 'processing' ? '处理中' : '失败'}
              </span>
            </td>
            <td>{batch.imported_by || '-'}</td>
            <td>{formatDateTime(batch.created_at)}</td>
            <td>
              <button style="padding: 4px 10px; font-size: 12px;" on:click={() => viewBatchDetail(batch)}>
                查看详情
              </button>
            </td>
          </tr>
        {/each}
        {#if batches.length === 0}
          <tr>
            <td colspan="9" style="text-align: center; padding: 40px; color: var(--gray-500);">
              暂无导入记录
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

{#if showDetail && currentBatch}
  <div class="modal-overlay" on:click|self={closeDetail}>
    <div class="modal" style="max-width: 800px; width: 95%;">
      <div class="modal-header">
        <h3>导入详情 - {currentBatch.import_no}</h3>
        <button class="close-btn" on:click={closeDetail}>×</button>
      </div>
      <div class="modal-body">
        <div class="stats-grid" style="grid-template-columns: repeat(4, 1fr); margin-bottom: 20px;">
          <div class="stat-card" style="padding: 12px;">
            <div class="number" style="font-size: 22px;">{currentBatch.total_count}</div>
            <div class="label">总条数</div>
          </div>
          <div class="stat-card" style="padding: 12px;">
            <div class="number" style="font-size: 22px; color: var(--success);">{currentBatch.success_count}</div>
            <div class="label">成功</div>
          </div>
          <div class="stat-card" style="padding: 12px;">
            <div class="number" style="font-size: 22px; color: var(--danger);">{currentBatch.fail_count}</div>
            <div class="label">失败</div>
          </div>
          <div class="stat-card" style="padding: 12px;">
            <div class="number" style="font-size: 22px;">
              {currentBatch.total_count > 0 ? Math.round(currentBatch.success_count / currentBatch.total_count * 100) : 0}%
            </div>
            <div class="label">成功率</div>
          </div>
        </div>

        <h4 style="margin-bottom: 12px; font-size: 14px;">明细列表</h4>
        <div style="max-height: 400px; overflow-y: auto;">
          <table>
            <thead>
              <tr>
                <th>行号</th>
                <th>申请单号</th>
                <th>状态</th>
                <th>失败原因</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {#each batchDetails as detail}
                <tr>
                  <td>{detail.row_number}</td>
                  <td>{detail.application_no || '-'}</td>
                  <td>
                    <span class={detail.success ? 'badge badge-approved' : 'badge badge-returned'}>
                      {detail.success ? '成功' : '失败'}
                    </span>
                  </td>
                  <td style="color: var(--danger); font-size: 13px;">
                    {detail.fail_reason || '-'}
                  </td>
                  <td>
                    {#if detail.success && detail.application_id}
                      <button style="padding: 2px 8px; font-size: 12px;" on:click={() => goToApp(detail.application_id)}>
                        查看
                      </button>
                    {:else}
                      -
                    {/if}
                  </td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
      </div>
      <div class="modal-footer">
        <button on:click={closeDetail}>关闭</button>
      </div>
    </div>
  </div>
{/if}
