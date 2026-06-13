<script>
  import { createEventDispatcher } from 'svelte';
  import { records } from '../stores/records';
  import { auth } from '../stores/auth';

  const dispatch = createEventDispatcher();

  export let recordId;
  export let action;
  export let record;
  export let show = false;

  let evidenceFiles = [];
  let anomalyReason = '';
  let remarks = '';
  let submitting = false;
  let error = '';

  const anomalyReasons = [
    { value: 'data_incomplete', label: '数据不完整' },
    { value: 'measurement_error', label: '测量误差' },
    { value: 'equipment_issue', label: '设备问题' },
    { value: 'patient_condition', label: '患者情况异常' },
    { value: 'other', label: '其他' }
  ];

  const actionLabels = {
    'verify': '核验通过',
    'reject': '退回修改',
    'archive': '归档',
    'submit': '提交复核',
    'return': '退回补正'
  };

  const handleFileChange = (e) => {
    evidenceFiles = Array.from(e.target.files);
  };

  const removeFile = (index) => {
    evidenceFiles = evidenceFiles.filter((_, i) => i !== index);
  };

  const handleSubmit = async () => {
    if ((action === 'reject' || action === 'return') && !anomalyReason) {
      error = '请选择异常原因';
      return;
    }

    submitting = true;
    error = '';

    try {
      const formData = {
        anomaly_reason: anomalyReason || null,
        remarks: remarks || null,
        version: record?.version || 1
      };

      const result = await records.processRecord(recordId, action, formData);

      for (const file of evidenceFiles) {
        await records.uploadAttachment(recordId, file);
      }

      dispatch('success', result);
      resetForm();
    } catch (err) {
      error = err.message || '操作失败';
    } finally {
      submitting = false;
    }
  };

  const resetForm = () => {
    evidenceFiles = [];
    anomalyReason = '';
    remarks = '';
    error = '';
  };

  const handleClose = () => {
    resetForm();
    dispatch('close');
  };

  $: actionLabel = actionLabels[action] || action;
  $: requireReason = action === 'reject' || action === 'return';
</script>

{#if show}
  <div class="modal-overlay" on:click={handleClose}>
    <div class="modal-content" on:click|stopPropagation>
      <div class="modal-header">
        <h3>{actionLabel}</h3>
        <button class="close-btn" on:click={handleClose}>×</button>
      </div>

      <div class="modal-body">
        {#if error}
          <div class="error-message">{error}</div>
        {/if}

        {#if requireReason}
          <div class="form-group">
            <label class="required">异常原因</label>
            <select 
              bind:value={anomalyReason}
              class="form-select"
            >
              <option value="">请选择异常原因</option>
              {#each anomalyReasons as reason}
                <option value={reason.value}>{reason.label}</option>
              {/each}
            </select>
          </div>
        {/if}

        <div class="form-group">
          <label>上传证据</label>
          <div class="file-upload">
            <input 
              type="file" 
              multiple
              accept="image/*,.pdf,.doc,.docx"
              on:change={handleFileChange}
              class="file-input"
              id="evidence-upload"
            />
            <label for="evidence-upload" class="file-label">
              <span class="upload-icon">📎</span>
              <span>点击或拖拽上传文件</span>
            </label>
          </div>
          
          {#if evidenceFiles.length > 0}
            <div class="file-list">
              {#each evidenceFiles as file, index}
                <div class="file-item">
                  <span class="file-name">{file.name}</span>
                  <span class="file-size">({(file.size / 1024).toFixed(1)} KB)</span>
                  <button type="button" class="remove-file" on:click={() => removeFile(index)}>×</button>
                </div>
              {/each}
            </div>
          {/if}
        </div>

        <div class="form-group">
          <label>备注</label>
          <textarea 
            bind:value={remarks}
            class="form-textarea"
            rows="3"
            placeholder="请输入备注信息（可选）"
          ></textarea>
        </div>
      </div>

      <div class="modal-footer">
        <button 
          class="btn btn-secondary"
          on:click={handleClose}
          disabled={submitting}
        >
          取消
        </button>
        <button 
          class="btn btn-primary"
          on:click={handleSubmit}
          disabled={submitting}
        >
          {submitting ? '处理中...' : '确认'}
        </button>
      </div>
    </div>
  </div>
{/if}

<style>
  .modal-overlay {
    position: fixed;
    inset: 0;
    background: rgba(0, 0, 0, 0.5);
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: 1000;
  }

  .modal-content {
    background: white;
    border-radius: 12px;
    width: 100%;
    max-width: 500px;
    max-height: 90vh;
    overflow-y: auto;
    box-shadow: 0 20px 25px -5px rgba(0, 0, 0, 0.1);
  }

  .modal-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 20px 24px;
    border-bottom: 1px solid #e5e7eb;
  }

  .modal-header h3 {
    margin: 0;
    font-size: 18px;
    font-weight: 600;
    color: #111827;
  }

  .close-btn {
    background: none;
    border: none;
    font-size: 28px;
    cursor: pointer;
    color: #6b7280;
    line-height: 1;
    padding: 0;
    width: 32px;
    height: 32px;
    border-radius: 6px;
    transition: background 0.2s;
  }

  .close-btn:hover {
    background: #f3f4f6;
  }

  .modal-body {
    padding: 24px;
  }

  .error-message {
    background: #fef2f2;
    color: #dc2626;
    padding: 12px 16px;
    border-radius: 6px;
    margin-bottom: 16px;
    font-size: 14px;
  }

  .form-group {
    margin-bottom: 20px;
  }

  .form-group label {
    display: block;
    margin-bottom: 8px;
    font-size: 14px;
    font-weight: 500;
    color: #374151;
  }

  .form-group label.required::after {
    content: ' *';
    color: #ef4444;
  }

  .form-select,
  .form-textarea {
    width: 100%;
    padding: 10px 14px;
    border: 1px solid #d1d5db;
    border-radius: 6px;
    font-size: 14px;
    outline: none;
    transition: border-color 0.2s, box-shadow 0.2s;
    font-family: inherit;
  }

  .form-select:focus,
  .form-textarea:focus {
    border-color: #2563eb;
    box-shadow: 0 0 0 3px rgba(37, 99, 235, 0.1);
  }

  .form-textarea {
    resize: vertical;
  }

  .file-upload {
    margin-bottom: 12px;
  }

  .file-input {
    display: none;
  }

  .file-label {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    padding: 24px;
    border: 2px dashed #d1d5db;
    border-radius: 8px;
    cursor: pointer;
    transition: all 0.2s;
    color: #6b7280;
  }

  .file-label:hover {
    border-color: #2563eb;
    background: #eff6ff;
  }

  .upload-icon {
    font-size: 24px;
    margin-bottom: 8px;
  }

  .file-list {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .file-item {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 8px 12px;
    background: #f9fafb;
    border-radius: 6px;
    font-size: 13px;
  }

  .file-name {
    flex: 1;
    color: #374151;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .file-size {
    color: #6b7280;
    font-size: 12px;
  }

  .remove-file {
    background: none;
    border: none;
    font-size: 20px;
    cursor: pointer;
    color: #9ca3af;
    line-height: 1;
    padding: 0 4px;
  }

  .remove-file:hover {
    color: #ef4444;
  }

  .modal-footer {
    display: flex;
    justify-content: flex-end;
    gap: 12px;
    padding: 16px 24px;
    border-top: 1px solid #e5e7eb;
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

  .btn-secondary {
    background: #f3f4f6;
    color: #374151;
  }

  .btn-secondary:hover:not(:disabled) {
    background: #e5e7eb;
  }

  .btn-primary {
    background: #2563eb;
    color: white;
  }

  .btn-primary:hover:not(:disabled) {
    background: #1d4ed8;
  }
</style>
