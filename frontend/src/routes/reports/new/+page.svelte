<script lang="ts">
  import { goto } from '$app/navigation';
  import { ArrowLeft } from 'lucide-svelte';
  import { api } from '$lib/api';
  import { currentUser } from '$lib/stores/auth';
  import { MODULE_LABELS, type ReportModule } from '$lib/types';

  let title = $state('');
  let module = $state<ReportModule>('weekly');
  let saving = $state(false);
  let submitting = $state(false);
  let error = $state('');

  let weeklyContent = $state({
    reportingPeriod: '',
    progressSummary: '',
    completedItems: '',
    nextWeekPlan: '',
    issues: '',
  });

  let deviationContent = $state({
    plannedProgress: '',
    actualProgress: '',
    deviationRate: '',
    deviationReason: '',
    correctiveAction: '',
  });

  let ownerContent = $state({
    milestoneAchieved: '',
    riskWarnings: '',
    overallAssessment: '',
    ownerComments: '',
  });

  const contentMap = $derived.by(() => {
    if (module === 'weekly') return weeklyContent;
    if (module === 'deviation') return deviationContent;
    return ownerContent;
  });

  async function handleSave(isSubmit: boolean) {
    if (!title.trim()) {
      error = '请填写报告标题';
      return;
    }

    const action = isSubmit ? submitting : saving;
    if (isSubmit) submitting = true; else saving = true;
    error = '';

    try {
      const report = await api.createReport({
        title: title.trim(),
        module,
        content: JSON.stringify(contentMap),
        creatorId: $currentUser.id,
      });

      if (isSubmit) {
        await api.submitReport(report.id, {
          operatorId: $currentUser.id,
          operatorRole: $currentUser.role,
          version: report.version,
          comment: '',
        });
      }

      goto('/');
    } catch (e: any) {
      error = e.message || '保存失败';
    } finally {
      saving = false;
      submitting = false;
    }
  }
</script>

<div class="max-w-3xl mx-auto space-y-6">
  <div class="flex items-center gap-4">
    <button
      onclick={() => goto('/')}
      class="flex items-center gap-1 text-sm text-slate-500 hover:text-slate-700 transition-colors"
    >
      <ArrowLeft size={16} />
      返回列表
    </button>
    <h2 class="text-xl font-bold text-slate-800">新建进度报告</h2>
  </div>

  {#if error}
    <div class="bg-red-50 border border-red-200 rounded-lg p-4 text-sm text-red-700">{error}</div>
  {/if}

  <div class="bg-white rounded-lg border border-slate-200 p-6 space-y-5">
    <div>
      <label class="text-sm font-medium text-slate-700 mb-1 block">报告标题 <span class="text-red-500">*</span></label>
      <input
        type="text"
        bind:value={title}
        class="w-full border border-slate-300 rounded-lg px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
        placeholder="请输入报告标题"
      />
    </div>

    <div>
      <label class="text-sm font-medium text-slate-700 mb-1 block">报告模块</label>
      <div class="flex gap-3">
        {#each Object.entries(MODULE_LABELS) as [key, label]}
          <button
            onclick={() => module = key as ReportModule}
            class="px-4 py-2 rounded-lg text-sm font-medium transition-colors {module === key ? 'bg-amber-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}"
          >
            {label}
          </button>
        {/each}
      </div>
    </div>
  </div>

  <div class="bg-white rounded-lg border border-slate-200 p-6">
    <h3 class="text-sm font-semibold text-slate-500 mb-4">报告内容</h3>

    {#if module === 'weekly'}
      <div class="space-y-4">
        <div>
          <label class="text-sm text-slate-600 mb-1 block">汇报周期</label>
          <input type="text" bind:value={weeklyContent.reportingPeriod} class="w-full border border-slate-300 rounded-lg px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500" placeholder="例如：2024年第15周（4月8日-4月14日）" />
        </div>
        <div>
          <label class="text-sm text-slate-600 mb-1 block">进度概要</label>
          <textarea bind:value={weeklyContent.progressSummary} rows={3} class="w-full border border-slate-300 rounded-lg px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 resize-none" placeholder="请描述本周进度概要"></textarea>
        </div>
        <div>
          <label class="text-sm text-slate-600 mb-1 block">已完成事项</label>
          <textarea bind:value={weeklyContent.completedItems} rows={3} class="w-full border border-slate-300 rounded-lg px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 resize-none" placeholder="请列出本周已完成事项"></textarea>
        </div>
        <div>
          <label class="text-sm text-slate-600 mb-1 block">下周计划</label>
          <textarea bind:value={weeklyContent.nextWeekPlan} rows={3} class="w-full border border-slate-300 rounded-lg px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 resize-none" placeholder="请描述下周工作计划"></textarea>
        </div>
        <div>
          <label class="text-sm text-slate-600 mb-1 block">存在问题</label>
          <textarea bind:value={weeklyContent.issues} rows={3} class="w-full border border-slate-300 rounded-lg px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 resize-none" placeholder="请描述存在的问题"></textarea>
        </div>
      </div>
    {:else if module === 'deviation'}
      <div class="space-y-4">
        <div class="grid grid-cols-3 gap-4">
          <div>
            <label class="text-sm text-slate-600 mb-1 block">计划进度%</label>
            <input type="number" bind:value={deviationContent.plannedProgress} class="w-full border border-slate-300 rounded-lg px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500" placeholder="0" />
          </div>
          <div>
            <label class="text-sm text-slate-600 mb-1 block">实际进度%</label>
            <input type="number" bind:value={deviationContent.actualProgress} class="w-full border border-slate-300 rounded-lg px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500" placeholder="0" />
          </div>
          <div>
            <label class="text-sm text-slate-600 mb-1 block">偏差率%</label>
            <input type="number" bind:value={deviationContent.deviationRate} class="w-full border border-slate-300 rounded-lg px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500" placeholder="0" />
          </div>
        </div>
        <div>
          <label class="text-sm text-slate-600 mb-1 block">偏差原因</label>
          <textarea bind:value={deviationContent.deviationReason} rows={3} class="w-full border border-slate-300 rounded-lg px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 resize-none" placeholder="请描述偏差原因"></textarea>
        </div>
        <div>
          <label class="text-sm text-slate-600 mb-1 block">纠偏措施</label>
          <textarea bind:value={deviationContent.correctiveAction} rows={3} class="w-full border border-slate-300 rounded-lg px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 resize-none" placeholder="请描述纠偏措施"></textarea>
        </div>
      </div>
    {:else if module === 'owner'}
      <div class="space-y-4">
        <div>
          <label class="text-sm text-slate-600 mb-1 block">达成里程碑（多个用逗号分隔）</label>
          <input type="text" bind:value={ownerContent.milestoneAchieved} class="w-full border border-slate-300 rounded-lg px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500" placeholder="里程碑1，里程碑2" />
        </div>
        <div>
          <label class="text-sm text-slate-600 mb-1 block">风险预警（多个用逗号分隔）</label>
          <input type="text" bind:value={ownerContent.riskWarnings} class="w-full border border-slate-300 rounded-lg px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500" placeholder="风险1，风险2" />
        </div>
        <div>
          <label class="text-sm text-slate-600 mb-1 block">总体评价</label>
          <textarea bind:value={ownerContent.overallAssessment} rows={3} class="w-full border border-slate-300 rounded-lg px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 resize-none" placeholder="请描述总体评价"></textarea>
        </div>
        <div>
          <label class="text-sm text-slate-600 mb-1 block">业主意见</label>
          <textarea bind:value={ownerContent.ownerComments} rows={3} class="w-full border border-slate-300 rounded-lg px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 resize-none" placeholder="请描述业主意见"></textarea>
        </div>
      </div>
    {/if}
  </div>

  <div class="flex items-center gap-3">
    <button
      onclick={() => handleSave(false)}
      disabled={saving || submitting}
      class="px-6 py-2.5 border border-slate-300 text-slate-700 rounded-lg text-sm font-medium hover:bg-slate-50 disabled:opacity-50 transition-colors"
    >
      {saving ? '保存中...' : '保存草稿'}
    </button>
    <button
      onclick={() => handleSave(true)}
      disabled={saving || submitting}
      class="px-6 py-2.5 bg-amber-600 text-white rounded-lg text-sm font-medium hover:bg-amber-700 disabled:opacity-50 transition-colors"
    >
      {submitting ? '提交中...' : '直接提交'}
    </button>
  </div>
</div>
