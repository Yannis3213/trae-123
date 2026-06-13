<script>
  import { onMount } from 'svelte';
  import { auth } from '$lib/stores/auth';
  import { records } from '$lib/stores/records';
  import { goto } from '$app/navigation';
  import { canCreateDraft } from '$lib/utils/role';

  let patient_name = '';
  let patient_id_card = '';
  let examination_type = '';
  let loading = false;
  let error = '';

  const examinationTypes = [
    '常规验光',
    '眼底检查',
    '眼压测量',
    '综合检查',
    '角膜地形图',
    '视野检查'
  ];

  const handleSubmit = async (e) => {
    e.preventDefault();
    loading = true;
    error = '';

    try {
      await records.createRecord({
        patient_name,
        patient_id_card,
        examination_type
      });
      goto('/records');
    } catch (err) {
      error = err.message || '创建失败';
    } finally {
      loading = false;
    }
  };

  onMount(() => {
    if (!$auth.isAuthenticated) {
      goto('/login');
      return;
    }
    if (!$auth.user || !canCreateDraft($auth.user.role)) {
      alert('只有验光师可以创建检查记录');
      goto('/records');
    }
  });

  $: currentUser = $auth.user;
</script>

<div class="record-form-page">
  <div class="form-container">
    <div class="form-header">
      <h1>新建检查记录</h1>
      <p class="subtitle">登记患者的眼科检查信息</p>
    </div>

    {#if error}
      <div class="error-message">{error}</div>
    {/if}

    <form on:submit={handleSubmit} class="record-form">
      <div class="form-group">
        <label for="patient_name">患者姓名 *</label>
        <input
          type="text"
          id="patient_name"
          bind:value={patient_name}
          required
          placeholder="请输入患者姓名"
          class="form-input"
        />
      </div>

      <div class="form-group">
        <label for="patient_id_card">身份证号 *</label>
        <input
          type="text"
          id="patient_id_card"
          bind:value={patient_id_card}
          required
          placeholder="请输入身份证号"
          class="form-input"
          maxlength="18"
        />
      </div>

      <div class="form-group">
        <label for="examination_type">检查类型 *</label>
        <select
          id="examination_type"
          bind:value={examination_type}
          required
          class="form-input"
        >
          <option value="">请选择检查类型</option>
          {#each examinationTypes as type}
            <option value={type}>{type}</option>
          {/each}
        </select>
      </div>

      <div class="form-actions">
        <button
          type="button"
          class="btn btn-secondary"
          on:click={() => goto('/records')}
          disabled={loading}
        >
          取消
        </button>
        <button
          type="submit"
          class="btn btn-primary"
          disabled={loading || !patient_name || !patient_id_card || !examination_type}
        >
          {loading ? '创建中...' : '创建草稿'}
        </button>
      </div>
    </form>
  </div>
</div>

<style>
  .record-form-page {
    padding: 20px;
    max-width: 600px;
    margin: 0 auto;
  }

  .form-container {
    background: white;
    border-radius: 8px;
    padding: 30px;
    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.1);
  }

  .form-header {
    margin-bottom: 30px;
  }

  .form-header h1 {
    margin: 0 0 8px 0;
    font-size: 24px;
    font-weight: 600;
    color: #111827;
  }

  .subtitle {
    margin: 0;
    color: #6b7280;
    font-size: 14px;
  }

  .error-message {
    background: #fef2f2;
    color: #dc2626;
    padding: 12px 16px;
    border-radius: 6px;
    margin-bottom: 20px;
  }

  .record-form {
    display: flex;
    flex-direction: column;
    gap: 20px;
  }

  .form-group {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .form-group label {
    font-size: 14px;
    font-weight: 500;
    color: #374151;
  }

  .form-input {
    padding: 10px 12px;
    border: 1px solid #d1d5db;
    border-radius: 6px;
    font-size: 14px;
    outline: none;
    transition: border-color 0.2s, box-shadow 0.2s;
  }

  .form-input:focus {
    border-color: #2563eb;
    box-shadow: 0 0 0 3px rgba(37, 99, 235, 0.1);
  }

  .form-input:disabled {
    background: #f3f4f6;
    cursor: not-allowed;
  }

  .form-actions {
    display: flex;
    justify-content: flex-end;
    gap: 12px;
    margin-top: 20px;
  }

  .btn {
    padding: 10px 20px;
    border: none;
    border-radius: 6px;
    font-size: 14px;
    font-weight: 500;
    cursor: pointer;
    transition: all 0.2s;
  }

  .btn:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }

  .btn-primary {
    background: #2563eb;
    color: white;
  }

  .btn-primary:hover:not(:disabled) {
    background: #1d4ed8;
  }

  .btn-secondary {
    background: #e5e7eb;
    color: #374151;
  }

  .btn-secondary:hover:not(:disabled) {
    background: #d1d5db;
  }
</style>
