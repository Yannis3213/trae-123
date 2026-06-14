<script lang="ts">
  import { goto } from '$app/navigation';
  import { onMount } from 'svelte';
  import { userStore } from '$lib/stores';
  import { createInspection } from '$lib/utils/api';

  let currentUser: typeof userStore;
  let loading = false;

  let form = {
    material_name: '',
    material_spec: '',
    quantity: 0,
    supplier: '',
    project_name: '',
    remarks: '',
    deadline: ''
  };

  let errors: Record<string, string> = {};

  function validate(): boolean {
    errors = {};
    if (!form.material_name.trim()) {
      errors.material_name = '请输入材料名称';
    }
    if (!form.material_spec.trim()) {
      errors.material_spec = '请输入规格型号';
    }
    if (!form.quantity || form.quantity <= 0) {
      errors.quantity = '请输入有效数量';
    }
    if (!form.supplier.trim()) {
      errors.supplier = '请输入供应商';
    }
    if (!form.project_name.trim()) {
      errors.project_name = '请输入项目名称';
    }
    return Object.keys(errors).length === 0;
  }

  async function handleSubmit() {
    if (!validate()) return;
    loading = true;
    try {
      const res = await createInspection({
        material_name: form.material_name,
        material_spec: form.material_spec,
        quantity: Number(form.quantity),
        supplier: form.supplier,
        project_name: form.project_name,
        remarks: form.remarks || undefined,
        deadline: form.deadline || undefined
      });
      if (res.success && res.data) {
        goto(`/inspections/${res.data.id}`);
      } else {
        alert(res.message);
      }
    } finally {
      loading = false;
    }
  }

  onMount(async () => {
    currentUser = userStore;
    const user = await userStore.load();
    if (!user) {
      goto('/login');
      return;
    }
    if (user.role !== 'registrar') {
      goto('/');
    }
  });
</script>

<div class="create-page">
  <div class="page-header">
    <button class="btn-back" on:click={() => goto('/')}>← 返回列表</button>
    <h2>新建材料报验单</h2>
  </div>

  <div class="form-card">
    <div class="form-section">
      <h3>基本信息</h3>

      <div class="form-row">
        <div class="form-group">
          <label>材料名称 <span class="required">*</span></label>
          <input
            type="text"
            bind:value={form.material_name}
            placeholder="如：钢筋 HRB400"
            class={errors.material_name ? 'error' : ''}
          />
          {#if errors.material_name}
            <span class="error-text">{errors.material_name}</span>
          {/if}
        </div>
        <div class="form-group">
          <label>规格型号 <span class="required">*</span></label>
          <input
            type="text"
            bind:value={form.material_spec}
            placeholder="如：Φ25mm"
            class={errors.material_spec ? 'error' : ''}
          />
          {#if errors.material_spec}
            <span class="error-text">{errors.material_spec}</span>
          {/if}
        </div>
      </div>

      <div class="form-row">
        <div class="form-group">
          <label>数量 <span class="required">*</span></label>
          <input
            type="number"
            bind:value={form.quantity}
            min="1"
            class={errors.quantity ? 'error' : ''}
          />
          {#if errors.quantity}
            <span class="error-text">{errors.quantity}</span>
          {/if}
        </div>
        <div class="form-group">
          <label>供应商 <span class="required">*</span></label>
          <input
            type="text"
            bind:value={form.supplier}
            placeholder="如：宝钢集团"
            class={errors.supplier ? 'error' : ''}
          />
          {#if errors.supplier}
            <span class="error-text">{errors.supplier}</span>
          {/if}
        </div>
      </div>

      <div class="form-group">
        <label>项目名称 <span class="required">*</span></label>
        <input
          type="text"
          bind:value={form.project_name}
          placeholder="如：城东安置房项目"
          class={errors.project_name ? 'error' : ''}
        />
        {#if errors.project_name}
          <span class="error-text">{errors.project_name}</span>
        {/if}
      </div>

      <div class="form-group">
        <label>截止日期</label>
        <input
          type="datetime-local"
          bind:value={form.deadline}
        />
        <span class="hint">可选：设置报验单处理截止日期，用于到期预警</span>
      </div>

      <div class="form-group">
        <label>备注</label>
        <textarea
          rows="3"
          bind:value={form.remarks}
          placeholder="可选：填写材料报验相关备注信息"
        ></textarea>
      </div>
    </div>

    <div class="form-actions">
      <button class="btn-cancel" on:click={() => goto('/')}>取消</button>
      <button class="btn-primary" on:click={handleSubmit} disabled={loading}>
        {loading ? '创建中...' : '创建报验单'}
      </button>
    </div>
  </div>
</div>

<style>
  .create-page {
    max-width: 800px;
    margin: 0 auto;
  }

  .page-header {
    display: flex;
    align-items: center;
    gap: 20px;
    margin-bottom: 20px;
  }

  .btn-back {
    background: none;
    border: none;
    color: #6b7280;
    cursor: pointer;
    font-size: 14px;
    padding: 8px 0;
  }

  .btn-back:hover {
    color: #3b82f6;
  }

  .page-header h2 {
    margin: 0;
    font-size: 22px;
    color: #1f2937;
  }

  .form-card {
    background: white;
    border-radius: 10px;
    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.1);
    padding: 24px;
  }

  .form-section h3 {
    margin: 0 0 20px 0;
    padding-bottom: 12px;
    border-bottom: 1px solid #f3f4f6;
    font-size: 16px;
    color: #1f2937;
  }

  .form-row {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 16px;
    margin-bottom: 16px;
  }

  .form-group {
    display: flex;
    flex-direction: column;
    gap: 6px;
    margin-bottom: 16px;
  }

  .form-group label {
    font-size: 13px;
    font-weight: 500;
    color: #374151;
  }

  .required {
    color: #ef4444;
  }

  .form-group input,
  .form-group textarea {
    padding: 10px 12px;
    border: 1px solid #d1d5db;
    border-radius: 6px;
    font-size: 14px;
    font-family: inherit;
    transition: border-color 0.2s;
  }

  .form-group input:focus,
  .form-group textarea:focus {
    outline: none;
    border-color: #3b82f6;
    box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.1);
  }

  .form-group input.error,
  .form-group textarea.error {
    border-color: #ef4444;
  }

  .error-text {
    font-size: 12px;
    color: #ef4444;
  }

  .hint {
    font-size: 12px;
    color: #9ca3af;
  }

  .form-actions {
    display: flex;
    justify-content: flex-end;
    gap: 12px;
    padding-top: 20px;
    border-top: 1px solid #f3f4f6;
    margin-top: 24px;
  }

  .btn-cancel {
    padding: 10px 20px;
    border: 1px solid #d1d5db;
    background: white;
    border-radius: 6px;
    cursor: pointer;
    font-size: 14px;
    color: #6b7280;
  }

  .btn-cancel:hover {
    background: #f9fafb;
  }

  .btn-primary {
    padding: 10px 24px;
    background: #3b82f6;
    color: white;
    border: none;
    border-radius: 6px;
    cursor: pointer;
    font-size: 14px;
    font-weight: 500;
  }

  .btn-primary:hover {
    background: #2563eb;
  }

  .btn-primary:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
</style>
