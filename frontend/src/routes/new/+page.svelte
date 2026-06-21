<script lang="ts">
  import { currentUser, isLoggedIn, metaInfo } from '$lib/stores';
  import { api } from '$lib/api';
  import { goto } from '$app/navigation';
  import type { ChangeType, Attachment, AuditNote } from '$lib/types';
  import { onMount } from 'svelte';
  import { browser } from '$app/environment';

  onMount(() => {
    if (!$isLoggedIn) goto('/login');
    if ($currentUser && $currentUser.role !== 'hr_specialist') goto('/');
  });

  let form = {
    employee_id: '',
    employee_name: '',
    employee_department: '',
    current_position: '',
    current_salary: '' as any,
    change_type: 'transfer_and_salary' as ChangeType,
    target_department: '',
    target_position: '',
    target_salary: '' as any,
    effective_date: new Date().toISOString().slice(0, 10),
    urgency: 'normal' as 'low' | 'normal' | 'high',
    due_date: '',
  };

  let error = '';
  let submitting = false;
  let change_type_opts: { value: ChangeType; label: string }[] = [];
  let urgency_opts: { value: string; label: string }[] = [];

  let tempAttachments: { file_name: string; file_type: string }[] = [];
  let newAttachmentName = '';
  let auditNoteContent = '';

  onMount(() => {
    change_type_opts = [
      { value: 'transfer', label: '调岗' },
      { value: 'salary_adjust', label: '调薪' },
      { value: 'transfer_and_salary', label: '调岗调薪' },
    ];
    urgency_opts = [
      { value: 'low', label: '低' },
      { value: 'normal', label: '普通' },
      { value: 'high', label: '紧急' },
    ];
  });

  $: showTransfer = form.change_type === 'transfer' || form.change_type === 'transfer_and_salary';
  $: showSalary = form.change_type === 'salary_adjust' || form.change_type === 'transfer_and_salary';

  function addTempAttachment() {
    if (!newAttachmentName.trim()) return;
    tempAttachments.push({
      file_name: newAttachmentName.trim(),
      file_type: newAttachmentName.endsWith('.pdf') ? 'application/pdf' :
                 newAttachmentName.endsWith('.xlsx') ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' :
                 'application/octet-stream',
    });
    newAttachmentName = '';
  }

  function removeTempAttachment(idx: number) {
    tempAttachments.splice(idx, 1);
    tempAttachments = [...tempAttachments];
  }

  async function submit() {
    error = '';
    submitting = true;

    if (!form.employee_id || !form.employee_name || !form.employee_department || !form.current_position || !form.current_salary) {
      error = '请填写员工基础信息';
      submitting = false;
      return;
    }
    if (!form.effective_date) {
      error = '请选择生效日期';
      submitting = false;
      return;
    }
    if (showTransfer && (!form.target_department || !form.target_position)) {
      error = '请填写目标部门和目标岗位';
      submitting = false;
      return;
    }
    if (showSalary && !form.target_salary) {
      error = '请填写目标薪酬';
      submitting = false;
      return;
    }

    try {
      const payload: any = {
        employee_id: form.employee_id,
        employee_name: form.employee_name,
        employee_department: form.employee_department,
        current_position: form.current_position,
        current_salary: Number(form.current_salary),
        change_type: form.change_type,
        effective_date: form.effective_date,
        urgency: form.urgency,
      };
      if (form.due_date) payload.due_date = form.due_date;
      if (showTransfer) {
        payload.target_department = form.target_department;
        payload.target_position = form.target_position;
      }
      if (showSalary) {
        payload.target_salary = Number(form.target_salary);
      }

      const res = await api.createRequest(payload);
      const requestId = res.request.id;

      for (const att of tempAttachments) {
        await api.addAttachment(requestId, {
          file_name: att.file_name,
          file_type: att.file_type,
          file_size: Math.floor(Math.random() * 300000) + 50000,
        });
      }

      if (auditNoteContent.trim()) {
        await api.addAuditNote(requestId, {
          note_type: 'comment',
          content: auditNoteContent.trim(),
        });
      }

      goto(`/change-requests/${requestId}`);
    } catch (e: any) {
      error = e?.body?.error ?? '提交失败，请稍后再试';
    } finally {
      submitting = false;
    }
  }
</script>

<h2 style="margin-top: 0;">异动申请登记</h2>

{#if error}
  <div class="alert alert-error">{error}</div>
{/if}

<div class="card">
  <div class="card-header">
    <h3 class="card-title">调岗调薪信息</h3>
  </div>
  <div class="card-body">
    <div class="grid-3">
      <div class="form-group">
        <label class="form-label">员工工号</label>
        <input class="form-input" placeholder="例如：E1001" bind:value={form.employee_id} />
      </div>
      <div class="form-group">
        <label class="form-label">员工姓名</label>
        <input class="form-input" placeholder="请输入员工姓名" bind:value={form.employee_name} />
      </div>
      <div class="form-group">
        <label class="form-label">所属部门</label>
        <input class="form-input" placeholder="例如：研发部" bind:value={form.employee_department} />
      </div>
    </div>

    <div class="grid-3">
      <div class="form-group">
        <label class="form-label">当前岗位</label>
        <input class="form-input" placeholder="例如：初级工程师" bind:value={form.current_position} />
      </div>
      <div class="form-group">
        <label class="form-label">当前薪酬（元/月）</label>
        <input class="form-input" type="number" placeholder="例如：12000" bind:value={form.current_salary} />
      </div>
      <div class="form-group">
        <label class="form-label">异动类型</label>
        <select class="form-select" bind:value={form.change_type}>
          {#each change_type_opts as opt}
            <option value={opt.value}>{opt.label}</option>
          {/each}
        </select>
      </div>
    </div>

    {#if showTransfer}
      <div class="divider"></div>
      <h4 style="margin-top: 0;">调岗信息</h4>
      <div class="grid-2">
        <div class="form-group">
          <label class="form-label">目标部门</label>
          <input class="form-input" placeholder="例如：研发部" bind:value={form.target_department} />
        </div>
        <div class="form-group">
          <label class="form-label">目标岗位</label>
          <input class="form-input" placeholder="例如：高级工程师" bind:value={form.target_position} />
        </div>
      </div>
    {/if}

    {#if showSalary}
      <div class="divider"></div>
      <h4 style="margin-top: 0;">调薪信息</h4>
      <div class="grid-2">
        <div class="form-group">
          <label class="form-label">目标薪酬（元/月）</label>
          <input class="form-input" type="number" placeholder="例如：18000" bind:value={form.target_salary} />
        </div>
      </div>
    {/if}

    <div class="divider"></div>
    <h4 style="margin-top: 0;">其他信息</h4>
    <div class="grid-3">
      <div class="form-group">
        <label class="form-label">生效日期</label>
        <input class="form-input" type="date" bind:value={form.effective_date} />
      </div>
      <div class="form-group">
        <label class="form-label">截止日期（可选）</label>
        <input class="form-input" type="date" bind:value={form.due_date} />
      </div>
      <div class="form-group">
        <label class="form-label">紧急度</label>
        <select class="form-select" bind:value={form.urgency}>
          {#each urgency_opts as opt}
            <option value={opt.value}>{opt.label}</option>
          {/each}
        </select>
      </div>
    </div>
  </div>
</div>

<div class="card mt-4">
  <div class="card-header">
    <h3 class="card-title">附件材料（登记时同步上传）</h3>
  </div>
  <div class="card-body">
    <div class="flex gap-2 mb-3">
      <input class="form-input" placeholder="输入文件名（例如：调岗审批单.pdf）" bind:value={newAttachmentName} />
      <button class="btn btn-primary" on:click={addTempAttachment}>添加附件</button>
    </div>
    {#if tempAttachments.length > 0}
      <table class="data-table">
        <thead>
          <tr>
            <th>文件名</th>
            <th>类型</th>
            <th>操作</th>
          </tr>
        </thead>
        <tbody>
          {#each tempAttachments as att, idx (idx)}
            <tr>
              <td>📎 {att.file_name}</td>
              <td>{att.file_type}</td>
              <td>
                <button class="btn btn-sm btn-danger" on:click={() => removeTempAttachment(idx)}>删除</button>
              </td>
            </tr>
          {/each}
        </tbody>
      </table>
    {:else}
      <div class="text-sm text-muted">暂无附件，可在登记时同步添加</div>
    {/if}
  </div>
</div>

<div class="card mt-4">
  <div class="card-header">
    <h3 class="card-title">登记备注（审计备注，提交后自动写入审计轨迹）</h3>
  </div>
  <div class="card-body">
    <textarea class="form-textarea" rows="3" placeholder="可填写登记说明、特殊情况备注等，将作为审计备注保存" bind:value={auditNoteContent}></textarea>
    <div class="text-sm text-muted mt-2">备注提交后将以「备注」类型写入异动申请的审计备注</div>
  </div>
</div>

<div class="mt-4 flex gap-2">
  <button class="btn btn-primary btn-lg" on:click={submit} disabled={submitting}>
    {submitting ? '提交中...' : '提交异动申请'}
  </button>
  <button class="btn btn-lg" on:click={() => goto('/')}>返回列表</button>
</div>
