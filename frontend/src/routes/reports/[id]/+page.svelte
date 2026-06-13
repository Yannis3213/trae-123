<script lang="ts">
  import { page } from '$app/stores';
  import { goto } from '$app/navigation';
  import { ArrowLeft, Clock, Check, X, AlertTriangle, Edit3 } from 'lucide-svelte';
  import { api } from '$lib/api';
  import { currentUser, userMap } from '$lib/stores/auth';
  import {
    STATUS_LABELS, STATUS_COLORS, MODULE_LABELS, ROLE_LABELS,
    type UserRole, type ReportStatus, type ReportModule, type ProcessingRecord
  } from '$lib/types';

  let report = $state<any>(null);
  let loading = $state(true);
  let error = $state('');
  let actionComment = $state('');
  let actionError = $state('');
  let actionLoading = $state(false);

  let editMode = $state(false);
  let editTitle = $state('');
  let editContent = $state<any>({});

  const id = $derived($page.params.id);

  const isEditable = $derived(
    report && (
      ($currentUser.role === 'registrar' && (report.status === 'draft' || report.status === 'returned') && report.currentHandlerId === $currentUser.id) ||
      ($currentUser.role === 'reviewer' && report.status === 'pending_review') ||
      ($currentUser.role === 'approver' && report.status === 'pending_approval')
    )
  );

  const showSubmit = $derived(report && $currentUser.role === 'registrar' && report.status === 'draft' && report.currentHandlerId === $currentUser.id);
  const showCorrect = $derived(report && $currentUser.role === 'registrar' && report.status === 'returned' && report.currentHandlerId === $currentUser.id);
  const showReview = $derived(report && $currentUser.role === 'reviewer' && report.status === 'pending_review');
  const showApprove = $derived(report && $currentUser.role === 'approver' && report.status === 'pending_approval');
  const showReturn = $derived(report && (
    ($currentUser.role === 'reviewer' && report.status === 'pending_review') ||
    ($currentUser.role === 'approver' && report.status === 'pending_approval')
  ));

  function enterEditMode() {
    if (!report) return;
    editTitle = report.title;
    editContent = typeof report.content === 'string' ? JSON.parse(report.content || '{}') : { ...(report.content || {}) };
    editMode = true;
    actionError = '';
  }

  function cancelEdit() {
    editMode = false;
    editTitle = '';
    editContent = {};
    actionError = '';
  }

  async function loadReport() {
    loading = true;
    error = '';
    try {
      const data = await api.getReport(id!);
      if (typeof data.content === 'string') {
        try {
          data.content = JSON.parse(data.content);
        } catch {
          data.content = {};
        }
      }
      report = data;
      editMode = false;
    } catch (e: any) {
      error = e.message || '加载报告详情失败';
    } finally {
      loading = false;
    }
  }

  async function handleAction(actionFn: (id: string, data: any) => Promise<any>, actionName: string) {
    actionError = '';
    actionLoading = true;
    try {
      await actionFn(id!, {
        operatorId: $currentUser.id,
        version: report?.version,
        comment: actionComment,
      });
      actionComment = '';
      await loadReport();
    } catch (e: any) {
      actionError = `${actionName}失败：${e.message}`;
    } finally {
      actionLoading = false;
    }
  }

  async function handleCorrectWithUpdate() {
    actionError = '';
    actionLoading = true;
    try {
      await api.correctWithUpdate(id!, {
        operatorId: $currentUser.id,
        title: editTitle,
        content: typeof editContent === 'string' ? editContent : JSON.stringify(editContent),
        version: report?.version,
        comment: actionComment || '补正后重新提交',
      });
      actionComment = '';
      editMode = false;
      await loadReport();
    } catch (e: any) {
      actionError = `补正提交失败：${e.message}`;
    } finally {
      actionLoading = false;
    }
  }

  function formatDate(dateStr: string): string {
    if (!dateStr) return '-';
    return new Date(dateStr).toLocaleDateString('zh-CN', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
  }

  $effect(() => {
    if (id) loadReport();
  });
</script>

<div class="space-y-6">
  {#if loading}
    <div class="bg-white rounded-lg border border-slate-200 p-12 text-center text-slate-400">
      加载中...
    </div>
  {:else if error}
    <div class="bg-red-50 border border-red-200 rounded-lg p-4 text-sm text-red-700">{error}</div>
  {:else if report}
    <div class="flex items-center justify-between">
      <div class="flex items-center gap-4">
        <button
          onclick={() => goto('/')}
          class="flex items-center gap-1 text-sm text-slate-500 hover:text-slate-700 transition-colors"
        >
          <ArrowLeft size={16} />
          返回列表
        </button>
        <div class="flex items-center gap-3">
          <h2 class="text-xl font-bold text-slate-800">{report.reportNo}</h2>
          <span class="inline-flex px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-600">
            {MODULE_LABELS[report.module as ReportModule] || report.module}
          </span>
          <span class="inline-flex px-2.5 py-0.5 rounded-full text-xs font-medium {STATUS_COLORS[report.status as ReportStatus] || ''}">
            {STATUS_LABELS[report.status as ReportStatus] || report.status}
          </span>
        </div>
      </div>
    </div>

    {#if report.status === 'returned' && !editMode}
      <div class="bg-amber-50 border border-amber-200 rounded-lg p-4 flex items-start gap-3">
        <AlertTriangle size={18} class="text-amber-500 shrink-0 mt-0.5" />
        <div>
          <div class="text-sm font-medium text-amber-800">该报告已被退回，需要补正</div>
          <div class="text-xs text-amber-600 mt-1">请点击下方"编辑补正"按钮修改内容后提交补正。</div>
        </div>
      </div>
    {/if}

    <div class="bg-white rounded-lg border border-slate-200 p-6">
      <h3 class="text-sm font-semibold text-slate-500 mb-4">基本信息</h3>
      <div class="grid grid-cols-4 gap-4">
        <div>
          <div class="text-xs text-slate-400">创建人</div>
          <div class="text-sm font-medium text-slate-700 mt-1">{$userMap[report.creatorId] || report.creatorId}</div>
        </div>
        <div>
          <div class="text-xs text-slate-400">创建时间</div>
          <div class="text-sm font-medium text-slate-700 mt-1">{formatDate(report.createdAt)}</div>
        </div>
        <div>
          <div class="text-xs text-slate-400">版本号</div>
          <div class="text-sm font-medium text-slate-700 mt-1">v{report.version}</div>
        </div>
        <div>
          <div class="text-xs text-slate-400">当前处理人</div>
          <div class="text-sm font-medium text-slate-700 mt-1">{$userMap[report.currentHandlerId] || report.currentHandlerId}（{ROLE_LABELS[report.currentHandlerRole as UserRole] || report.currentHandlerRole}）</div>
        </div>
      </div>

      {#if report.importBatchId}
        <div class="grid grid-cols-3 gap-4 mt-4 pt-4 border-t border-slate-100">
          <div>
            <div class="text-xs text-slate-400">导入批次号</div>
            <div class="text-sm font-medium text-slate-700 mt-1">{report.importBatchId}</div>
          </div>
          <div>
            <div class="text-xs text-slate-400">来源</div>
            <div class="text-sm font-medium text-slate-700 mt-1">{report.importSource || '-'}</div>
          </div>
          <div>
            <div class="text-xs text-slate-400">离线台账号</div>
            <div class="text-sm font-medium text-slate-700 mt-1">{report.offlineLedgerNo || '-'}</div>
          </div>
        </div>
      {/if}
    </div>

    {#if editMode}
      <div class="bg-white rounded-lg border border-amber-300 p-6">
        <div class="flex items-center justify-between mb-4">
          <h3 class="text-sm font-semibold text-amber-600 flex items-center gap-2">
            <Edit3 size={14} />
            补正编辑
          </h3>
          <button
            onclick={cancelEdit}
            class="text-sm text-slate-500 hover:text-slate-700"
          >
            取消编辑
          </button>
        </div>

        <div class="mb-4">
          <label class="text-sm font-medium text-slate-700 mb-1 block">报告标题</label>
          <input
            type="text"
            bind:value={editTitle}
            class="w-full border border-slate-300 rounded-lg px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
          />
        </div>

        {#if report.module === 'weekly'}
          <div class="space-y-4">
            <div>
              <label class="text-sm font-medium text-slate-700 mb-1 block">汇报周期 <span class="text-red-500">*</span></label>
              <input type="text" bind:value={editContent.reportingPeriod} class="w-full border border-slate-300 rounded-lg px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500" />
            </div>
            <div>
              <label class="text-sm font-medium text-slate-700 mb-1 block">进度概要 <span class="text-red-500">*</span></label>
              <textarea bind:value={editContent.progressSummary} rows={3} class="w-full border border-slate-300 rounded-lg px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 resize-none"></textarea>
            </div>
            <div>
              <label class="text-sm font-medium text-slate-700 mb-1 block">已完成事项 <span class="text-red-500">*</span></label>
              <textarea bind:value={editContent.completedItems} rows={3} class="w-full border border-slate-300 rounded-lg px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 resize-none"></textarea>
            </div>
            <div>
              <label class="text-sm font-medium text-slate-700 mb-1 block">下周计划 <span class="text-red-500">*</span></label>
              <textarea bind:value={editContent.nextWeekPlan} rows={3} class="w-full border border-slate-300 rounded-lg px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 resize-none"></textarea>
            </div>
            <div>
              <label class="text-sm font-medium text-slate-700 mb-1 block">存在问题 <span class="text-red-500">*</span></label>
              <textarea bind:value={editContent.issues} rows={2} class="w-full border border-slate-300 rounded-lg px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 resize-none"></textarea>
            </div>
          </div>
        {:else if report.module === 'deviation'}
          <div class="space-y-4">
            <div class="grid grid-cols-3 gap-4">
              <div>
                <label class="text-sm font-medium text-slate-700 mb-1 block">计划进度% <span class="text-red-500">*</span></label>
                <input type="number" bind:value={editContent.plannedProgress} class="w-full border border-slate-300 rounded-lg px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500" />
              </div>
              <div>
                <label class="text-sm font-medium text-slate-700 mb-1 block">实际进度% <span class="text-red-500">*</span></label>
                <input type="number" bind:value={editContent.actualProgress} class="w-full border border-slate-300 rounded-lg px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500" />
              </div>
              <div>
                <label class="text-sm font-medium text-slate-700 mb-1 block">偏差率% <span class="text-red-500">*</span></label>
                <input type="number" bind:value={editContent.deviationRate} class="w-full border border-slate-300 rounded-lg px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500" />
              </div>
            </div>
            <div>
              <label class="text-sm font-medium text-slate-700 mb-1 block">偏差原因 <span class="text-red-500">*</span></label>
              <textarea bind:value={editContent.deviationReason} rows={3} class="w-full border border-slate-300 rounded-lg px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 resize-none"></textarea>
            </div>
            <div>
              <label class="text-sm font-medium text-slate-700 mb-1 block">纠偏措施 <span class="text-red-500">*</span></label>
              <textarea bind:value={editContent.correctiveAction} rows={3} class="w-full border border-slate-300 rounded-lg px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 resize-none"></textarea>
            </div>
          </div>
        {:else if report.module === 'owner'}
          <div class="space-y-4">
            <div>
              <label class="text-sm font-medium text-slate-700 mb-1 block">达成里程碑 <span class="text-red-500">*</span> <span class="text-xs text-slate-400">（每行一条）</span></label>
              <textarea
                value={Array.isArray(editContent.milestoneAchieved) ? editContent.milestoneAchieved.join('\n') : (editContent.milestoneAchieved || '')}
                oninput={(e: any) => { editContent.milestoneAchieved = e.target.value.split('\n').filter((s: string) => s.trim()); }}
                rows={3}
                class="w-full border border-slate-300 rounded-lg px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 resize-none"
              ></textarea>
            </div>
            <div>
              <label class="text-sm font-medium text-slate-700 mb-1 block">风险预警 <span class="text-red-500">*</span> <span class="text-xs text-slate-400">（每行一条）</span></label>
              <textarea
                value={Array.isArray(editContent.riskWarnings) ? editContent.riskWarnings.join('\n') : (editContent.riskWarnings || '')}
                oninput={(e: any) => { editContent.riskWarnings = e.target.value.split('\n').filter((s: string) => s.trim()); }}
                rows={3}
                class="w-full border border-slate-300 rounded-lg px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 resize-none"
              ></textarea>
            </div>
            <div>
              <label class="text-sm font-medium text-slate-700 mb-1 block">总体评价 <span class="text-red-500">*</span></label>
              <textarea bind:value={editContent.overallAssessment} rows={3} class="w-full border border-slate-300 rounded-lg px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 resize-none"></textarea>
            </div>
            <div>
              <label class="text-sm font-medium text-slate-700 mb-1 block">业主意见 <span class="text-red-500">*</span></label>
              <textarea bind:value={editContent.ownerComments} rows={3} class="w-full border border-slate-300 rounded-lg px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 resize-none"></textarea>
            </div>
          </div>
        {/if}
      </div>
    {:else}
      <div class="bg-white rounded-lg border border-slate-200 p-6">
        <h3 class="text-sm font-semibold text-slate-500 mb-4">报告内容</h3>

        {#if report.module === 'weekly'}
          <div class="space-y-4">
            <div>
              <div class="text-xs text-slate-400 mb-1">汇报周期</div>
              <div class="text-sm text-slate-700 bg-slate-50 rounded-lg px-4 py-2">{report.content?.reportingPeriod || '-'}</div>
            </div>
            <div>
              <div class="text-xs text-slate-400 mb-1">进度概要</div>
              <div class="text-sm text-slate-700 bg-slate-50 rounded-lg px-4 py-2 whitespace-pre-wrap">{report.content?.progressSummary || '-'}</div>
            </div>
            <div>
              <div class="text-xs text-slate-400 mb-1">已完成事项</div>
              <div class="text-sm text-slate-700 bg-slate-50 rounded-lg px-4 py-2 whitespace-pre-wrap">{report.content?.completedItems || '-'}</div>
            </div>
            <div>
              <div class="text-xs text-slate-400 mb-1">下周计划</div>
              <div class="text-sm text-slate-700 bg-slate-50 rounded-lg px-4 py-2 whitespace-pre-wrap">{report.content?.nextWeekPlan || '-'}</div>
            </div>
            <div>
              <div class="text-xs text-slate-400 mb-1">存在问题</div>
              <div class="text-sm text-slate-700 bg-slate-50 rounded-lg px-4 py-2 whitespace-pre-wrap">{report.content?.issues || '-'}</div>
            </div>
          </div>
        {:else if report.module === 'deviation'}
          <div class="space-y-4">
            <div class="grid grid-cols-3 gap-4">
              <div>
                <div class="text-xs text-slate-400 mb-1">计划进度%</div>
                <div class="text-sm text-slate-700 bg-slate-50 rounded-lg px-4 py-2">{report.content?.plannedProgress ?? '-'}</div>
              </div>
              <div>
                <div class="text-xs text-slate-400 mb-1">实际进度%</div>
                <div class="text-sm text-slate-700 bg-slate-50 rounded-lg px-4 py-2">{report.content?.actualProgress ?? '-'}</div>
              </div>
              <div>
                <div class="text-xs text-slate-400 mb-1">偏差率%</div>
                <div class="text-sm font-semibold {report.content?.deviationRate > 10 ? 'text-red-600' : 'text-slate-700'} bg-slate-50 rounded-lg px-4 py-2">
                  {report.content?.deviationRate ?? '-'}
                </div>
              </div>
            </div>
            <div>
              <div class="text-xs text-slate-400 mb-1">偏差原因</div>
              <div class="text-sm text-slate-700 bg-slate-50 rounded-lg px-4 py-2 whitespace-pre-wrap">{report.content?.deviationReason || '-'}</div>
            </div>
            <div>
              <div class="text-xs text-slate-400 mb-1">纠偏措施</div>
              <div class="text-sm text-slate-700 bg-slate-50 rounded-lg px-4 py-2 whitespace-pre-wrap">{report.content?.correctiveAction || '-'}</div>
            </div>
          </div>
        {:else if report.module === 'owner'}
          <div class="space-y-4">
            <div>
              <div class="text-xs text-slate-400 mb-1">达成里程碑</div>
              <div class="text-sm text-slate-700 bg-slate-50 rounded-lg px-4 py-2">
                {#if Array.isArray(report.content?.milestoneAchieved) && report.content.milestoneAchieved.length > 0}
                  {report.content.milestoneAchieved.join('、')}
                {:else}
                  -
                {/if}
              </div>
            </div>
            <div>
              <div class="text-xs text-slate-400 mb-1">风险预警</div>
              <div class="text-sm text-slate-700 bg-slate-50 rounded-lg px-4 py-2">
                {#if Array.isArray(report.content?.riskWarnings) && report.content.riskWarnings.length > 0}
                  {report.content.riskWarnings.join('、')}
                {:else}
                  -
                {/if}
              </div>
            </div>
            <div>
              <div class="text-xs text-slate-400 mb-1">总体评价</div>
              <div class="text-sm text-slate-700 bg-slate-50 rounded-lg px-4 py-2 whitespace-pre-wrap">{report.content?.overallAssessment || '-'}</div>
            </div>
            <div>
              <div class="text-xs text-slate-400 mb-1">业主意见</div>
              <div class="text-sm text-slate-700 bg-slate-50 rounded-lg px-4 py-2 whitespace-pre-wrap">{report.content?.ownerComments || '-'}</div>
            </div>
          </div>
        {/if}
      </div>
    {/if}

    {#if report.processingRecords && report.processingRecords.length > 0}
      <div class="bg-white rounded-lg border border-slate-200 p-6">
        <h3 class="text-sm font-semibold text-slate-500 mb-4">处理记录</h3>
        <div class="space-y-0">
          {#each report.processingRecords as record, i}
            <div class="flex gap-4">
              <div class="flex flex-col items-center">
                <div class="w-3 h-3 rounded-full {i === report.processingRecords.length - 1 ? 'bg-amber-500' : 'bg-slate-300'} shrink-0 mt-1.5"></div>
                {#if i < report.processingRecords.length - 1}
                  <div class="w-0.5 flex-1 bg-slate-200 mt-1"></div>
                {/if}
              </div>
              <div class="pb-6 flex-1">
                <div class="flex items-center gap-2 mb-1">
                  <span class="text-sm font-medium text-slate-700">{$userMap[record.operatorId] || record.operatorId}</span>
                  <span class="text-xs text-slate-400">{ROLE_LABELS[record.operatorRole as keyof typeof ROLE_LABELS] || record.operatorRole}</span>
                  <span class="text-xs px-2 py-0.5 rounded bg-slate-100 text-slate-600">{record.action}</span>
                </div>
                <div class="text-xs text-slate-400 mb-1">
                  {STATUS_LABELS[record.fromStatus as ReportStatus] || record.fromStatus} → {STATUS_LABELS[record.toStatus as ReportStatus] || record.toStatus}
                </div>
                {#if record.comment}
                  <div class="text-sm text-slate-600 bg-slate-50 rounded px-3 py-1.5 mt-1">{record.comment}</div>
                {/if}
                <div class="text-xs text-slate-400 mt-1">{formatDate(record.processedAt)}</div>
              </div>
            </div>
          {/each}
        </div>
      </div>
    {/if}

    {#if isEditable}
      <div class="bg-white rounded-lg border border-slate-200 p-6">
        <h3 class="text-sm font-semibold text-slate-500 mb-4">操作</h3>

        {#if actionError}
          <div class="bg-red-50 border border-red-200 rounded-lg p-3 text-sm text-red-700 mb-4">{actionError}</div>
        {/if}

        {#if editMode}
          <div class="mb-4">
            <label class="text-sm text-slate-600 mb-1 block">补正说明</label>
            <textarea
              bind:value={actionComment}
              rows={2}
              class="w-full border border-slate-300 rounded-lg px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 resize-none"
              placeholder="请输入补正说明（可选）"
            ></textarea>
          </div>
          <div class="flex items-center gap-3">
            <button
              onclick={handleCorrectWithUpdate}
              disabled={actionLoading}
              class="px-5 py-2 bg-amber-600 text-white rounded-lg text-sm font-medium hover:bg-amber-700 disabled:opacity-50 transition-colors flex items-center gap-2"
            >
              <Check size={14} />
              {actionLoading ? '提交中...' : '保存并提交补正'}
            </button>
            <button
              onclick={cancelEdit}
              disabled={actionLoading}
              class="px-5 py-2 border border-slate-300 text-slate-700 rounded-lg text-sm font-medium hover:bg-slate-50 disabled:opacity-50 transition-colors"
            >
              取消
            </button>
          </div>
        {:else}
          <div class="mb-4">
            <label class="text-sm text-slate-600 mb-1 block">审批意见</label>
            <textarea
              bind:value={actionComment}
              rows={3}
              class="w-full border border-slate-300 rounded-lg px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 resize-none"
              placeholder="请输入审批意见（可选）"
            ></textarea>
          </div>

          <div class="flex items-center gap-3">
            {#if showSubmit}
              <button
                onclick={() => handleAction(api.submitReport, '提交')}
                disabled={actionLoading}
                class="px-5 py-2 bg-amber-600 text-white rounded-lg text-sm font-medium hover:bg-amber-700 disabled:opacity-50 transition-colors"
              >
                提交
              </button>
            {/if}

            {#if showCorrect}
              <button
                onclick={enterEditMode}
                class="px-5 py-2 bg-amber-600 text-white rounded-lg text-sm font-medium hover:bg-amber-700 transition-colors flex items-center gap-2"
              >
                <Edit3 size={14} />
                编辑补正
              </button>
            {/if}

            {#if showReview}
              <button
                onclick={() => handleAction(api.reviewReport, '审核通过')}
                disabled={actionLoading}
                class="px-5 py-2 bg-emerald-600 text-white rounded-lg text-sm font-medium hover:bg-emerald-700 disabled:opacity-50 transition-colors flex items-center gap-1"
              >
                <Check size={14} />
                审核通过
              </button>
            {/if}

            {#if showApprove}
              <button
                onclick={() => handleAction(api.approveReport, '复核归档')}
                disabled={actionLoading}
                class="px-5 py-2 bg-emerald-600 text-white rounded-lg text-sm font-medium hover:bg-emerald-700 disabled:opacity-50 transition-colors flex items-center gap-1"
              >
                <Check size={14} />
                复核归档
              </button>
            {/if}

            {#if showReturn}
              <button
                onclick={() => handleAction(api.returnReport, '退回')}
                disabled={actionLoading}
                class="px-5 py-2 bg-red-600 text-white rounded-lg text-sm font-medium hover:bg-red-700 disabled:opacity-50 transition-colors flex items-center gap-1"
              >
                <X size={14} />
                退回
              </button>
            {/if}
          </div>
        {/if}
      </div>
    {/if}
  {/if}
</div>
