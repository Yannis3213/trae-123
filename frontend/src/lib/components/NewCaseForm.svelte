<script lang="ts">
  import { caseApi } from '$lib/api/cases';
  import type { CreateCaseRequest, Priority } from '$lib/types';

  let loading = false;
  let error = '';

  let form: CreateCaseRequest = {
    customerName: '',
    insuranceType: '',
    claimAmount: 0,
    reportContent: '',
    priority: 'MEDIUM',
    deadline: ''
  };

  const insuranceTypes = ['重疾险', '医疗险', '意外险', '寿险', '车险', '财产险', '其他'];
  const priorities: { value: Priority; label: string }[] = [
    { value: 'LOW', label: '低' },
    { value: 'MEDIUM', label: '中' },
    { value: 'HIGH', label: '高' },
    { value: 'URGENT', label: '紧急' }
  ];

  async function handleSubmit() {
    if (!form.customerName || !form.insuranceType || !form.claimAmount || !form.reportContent || !form.deadline) {
      error = '请填写所有必填项';
      return;
    }

    loading = true;
    error = '';

    try {
      await caseApi.create(form);
      dispatch('created');
    } catch (e) {
      error = '创建失败，请重试';
    } finally {
      loading = false;
    }
  }

  import { createEventDispatcher } from 'svelte';
  const dispatch = createEventDispatcher();
</script>

<form on:submit|preventDefault={handleSubmit} class="space-y-5">
  {#if error}
    <div class="p-3 bg-red-50 text-red-700 rounded-lg text-sm">
      {error}
    </div>
  {/if}

  <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
    <div>
      <label class="block text-sm font-medium text-gray-700 mb-1.5">
        客户姓名 <span class="text-red-500">*</span>
      </label>
      <input
        type="text"
        bind:value={form.customerName}
        placeholder="请输入客户姓名"
        class="w-full px-3 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500 outline-none"
      />
    </div>
    <div>
      <label class="block text-sm font-medium text-gray-700 mb-1.5">
        险种 <span class="text-red-500">*</span>
      </label>
      <select
        bind:value={form.insuranceType}
        class="w-full px-3 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500 outline-none"
      >
        <option value="">请选择险种</option>
        {#each insuranceTypes as type}
          <option value={type}>{type}</option>
        {/each}
      </select>
    </div>
  </div>

  <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
    <div>
      <label class="block text-sm font-medium text-gray-700 mb-1.5">
        报案金额（元） <span class="text-red-500">*</span>
      </label>
      <input
        type="number"
        bind:value={form.claimAmount}
        placeholder="请输入报案金额"
        min="0"
        class="w-full px-3 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500 outline-none"
      />
    </div>
    <div>
      <label class="block text-sm font-medium text-gray-700 mb-1.5">
        优先级 <span class="text-red-500">*</span>
      </label>
      <div class="flex gap-2">
        {#each priorities as p}
          <button
            type="button"
            on:click={() => form.priority = p.value}
            class="flex-1 py-2.5 px-3 rounded-lg border text-sm font-medium transition-colors {
              form.priority === p.value
                ? 'bg-primary-600 text-white border-primary-600'
                : 'bg-white text-gray-600 border-gray-300 hover:border-gray-400'
            }"
          >
            {p.label}
          </button>
        {/each}
      </div>
    </div>
  </div>

  <div>
    <label class="block text-sm font-medium text-gray-700 mb-1.5">
      截止时间 <span class="text-red-500">*</span>
    </label>
    <input
      type="date"
      bind:value={form.deadline}
      class="w-full px-3 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500 outline-none"
    />
  </div>

  <div>
    <label class="block text-sm font-medium text-gray-700 mb-1.5">
      报案内容 <span class="text-red-500">*</span>
    </label>
    <textarea
      bind:value={form.reportContent}
      rows={4}
      placeholder="请详细描述报案情况"
      class="w-full px-3 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500 outline-none resize-none"
    />
  </div>

  <div class="flex justify-end gap-3 pt-2">
    <button
      type="button"
      on:click={() => dispatch('cancel')}
      class="px-5 py-2.5 text-gray-600 hover:bg-gray-100 rounded-lg font-medium transition-colors"
    >
      取消
    </button>
    <button
      type="submit"
      disabled={loading}
      class="px-5 py-2.5 bg-primary-600 text-white rounded-lg font-medium hover:bg-primary-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
    >
      {loading ? '提交中...' : '创建案件'}
    </button>
  </div>
</form>
