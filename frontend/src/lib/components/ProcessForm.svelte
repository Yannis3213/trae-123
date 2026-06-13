<script>
  import { createEventDispatcher } from 'svelte';
  import { records } from '../stores/records';

  const dispatch = createEventDispatcher();

  export let recordId;
  export let action;
  export let record;
  export let show = false;

  let evidenceType = '';
  let pendingFile = null;
  let uploadedEvidences = [];
  let anomalyReason = '';
  let remarks = '';
  let submitting = false;
  let uploading = false;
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

  const evidenceTypeOptions = {
    'submit': [
      { value: 'registration', label: '登记材料' }
    ],
    'verify': [
      { value: 'verification', label: '核验材料' }
    ],
    'archive': [
      { value: 'review', label: '复核材料' }
    ]
  };

  const actionEvidenceRequirements = {
    'submit': 'registration',
    'verify': 'verification',
    'archive': 'review'
  };

  const handleFileSelect = (e) => {
    const files = Array.from(e.target.files);
    if (files.length > 0) {
      pendingFile = files[0];
    }
  };

  const getDefaultEvidenceType = () => {
    const required = actionEvidenceRequirements[action];
    if (required) return required;
    return '';
  };

  const handleUploadEvidence = async () => {
    if (!pendingFile) {
      error = '请选择要上传的文件';
      return;
    }
    if (!evidenceType) {
      error = '请选择证据类型';
      return;
    }

    uploading = true;
    error = '';

    try {
      const response = await records.uploadAttachmentWithType(recordId, pendingFile, evidenceType);
      const attachment = response.data || response;
      uploadedEvidences = [...uploadedEvidences, attachment];
      pendingFile = null;
      evidenceType = getDefaultEvidenceType();
    } catch (err) {
      error = err.message || '上传失败';
    } finally {
      uploading = false;
    }
  };

  const removeUploadedEvidence = (index) => {
    uploadedEvidences = uploadedEvidences.filter((_, i) => i !== index);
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
        version: record?.version || 1,
        evidenceIds: uploadedEvidences.map(e => e.id)
      };

      const result = await records.processRecord(recordId, action, formData);
      dispatch('success', result);
      resetForm();
    } catch (err) {
      error = err.message || '操作失败';
    } finally {
      submitting = false;
    }
  };

  const resetForm = () => {
    evidenceType = '';
    pendingFile = null;
    uploadedEvidences = [];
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
  $: requireEvidence = !!actionEvidenceRequirements[action];
  $: availableEvidenceTypes = evidenceTypeOptions[action] || [
    { value: 'registration', label: '登记材料' },
    { value: 'verification', label: '核验材料' },
    { value: 'review', label: '复核材料' }
  ];
  $: {
    if (show && action) {
      evidenceType = getDefaultEvidenceType();
    }
  }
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

        {#if requireEvidence}
          <div class="form-group">
            <label>上传证据材料</label>
            <div class="evidence-hint">
              请先上传{actionEvidenceRequirements[action] === 'registration' ? '登记材料' : actionEvidenceRequirements[action] === 'verification' ? '核验材料' : '复核材料'}，再提交处理
            </div>

            <div class="upload-row">
              <div class="upload-input-group">
                <select 
                  bind:value={evidenceType}
                  class="form-select form-select-sm"
                >
                  {#each availableEvidenceTypes as et}
                    <option value={et.value}>{et.label}</option>
                  {/each}
                </select>

                <div class="file-upload-small">
                  <input 
                    type="file" 
                    accept="image/*,.pdf,.doc,.docx"
                    on:change={handleFileSelect}
                    class="file-input"
                    id="evidence-file-upload"
                  />
                  <label for="evidence-file-upload" class="file-label-small">
                    {pendingFile ? pendingFile.name : '选择文件'}
                  </label>
                </div>

                <button 
                  class="btn btn-outline"
                  on:click={handleUploadEvidence}
                  disabled={uploading || !pendingFile}
                >
                  {uploading ? '上传中...' : '上传'}
                </button>
              </div>
            </div>

            {#if uploadedEvidences.length > 0}
              <div class="file-list">
                <div class="file-list-title">
                  已上传 ({uploadedEvidences.length})
                </div>
                {#each uploadedEvidences as file, index}
                  <div class="file-item">
                    <span class="file-icon">{file.file_type?.startsWith('image/') ? '🖼️' : '📄'}</span>
                    <span class="file-name">{file.file_name}</span>
                    <span class="file-type-tag">{file.evidence_type === 'registration' ? '登记' : file.evidence_type === 'verification' ? '核验' : '复核'}</span>
                    <button type="button" class="remove-file" on:click={() => removeUploadedEvidence(index)}>×</button>
                  </div>
                {/each}
              </div>
            {/if}
          </div>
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
          disabled={submitting || uploading}
        >
          {submitting ? '处理中...' : '确认提交'}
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
    max-width: 560px;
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

  .evidence-hint {
    background: #eff6ff;
    color: #1e40af;
    padding: 10px 14px;
    border-radius: 6px;
    font-size: 13px;
    margin-bottom: 12px;
  }

  .upload-row {
    margin-bottom: 12px;
  }

  .upload-input-group {
    display: flex;
    gap: 8px;
    align-items: center;
  }

  .form-select,
  .form-select-sm,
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

  .form-select-sm {
    padding: 8px 12px;
    font-size: 13px;
    flex: 0 0 auto;
    min-width: 100px;
  }

  .form-select:focus,
  .form-select-sm:focus,
  .form-textarea:focus {
    border-color: #2563eb;
    box-shadow: 0 0 0 3px rgba(37, 99, 235, 0.1);
  }

  .form-textarea {
    resize: vertical;
  }

  .file-upload-small {
    flex: 1;
  }

  .file-input {
    display: none;
  }

  .file-label-small {
    display: block;
    padding: 8px 12px;
    border: 1px solid #d1d5db;
    border-radius: 6px;
    font-size: 13px;
    cursor: pointer;
    text-align: center;
    color: #6b7280;
    background: white;
    transition: all 0.2s;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .file-label-small:hover {
    border-color: #2563eb;
    color: #2563eb;
  }

  .file-list {
    margin-top: 12px;
    padding-top: 12px;
    border-top: 1px solid #f3f4f6;
  }

  .file-list-title {
    font-size: 13px;
    font-weight: 500;
    color: #374151;
    margin-bottom: 8px;
  }

  .file-item {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 8px 12px;
    background: #f9fafb;
    border-radius: 6px;
    font-size: 13px;
    margin-bottom: 6px;
  }

  .file-icon {
    font-size: 16px;
  }

  .file-name {
    flex: 1;
    color: #374151;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .file-type-tag {
    background: #dbeafe;
    color: #1d4ed8;
    padding: 2px 8px;
    border-radius: 4px;
    font-size: 11px;
    font-weight: 500;
  }

  .remove-file {
    background: none;
    border: none;
    font-size: 18px;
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

  .btn-outline {
    background: white;
    color: #2563eb;
    border: 1px solid #2563eb;
    padding: 8px 16px;
    font-size: 13px;
    flex: 0 0 auto;
  }

  .btn-outline:hover:not(:disabled) {
    background: #eff6ff;
  }
</style>
