<script lang="ts">
  import type { ExperimentReservation, MaterialItem, SafetyConfirmation, User } from '$lib/types';

  export let mode: 'create' | 'edit' = 'create';
  export let user: User;
  export let existing: ExperimentReservation | null = null;
  export let submitting = false;
  export let errorMsg = '';

  const timeSlots = [
    '第1-2节 (08:00-09:40)',
    '第3-4节 (10:00-11:40)',
    '第5-6节 (14:00-15:40)',
    '第7-8节 (16:00-17:40)',
    '第9-10节 (19:00-20:40)',
  ];

  let course_name = existing?.course_name || '';
  let experiment_name = existing?.experiment_name || '';
  let lab_room = existing?.lab_room || '';
  let class_name = existing?.class_name || '';
  let student_count = existing?.student_count || 30;
  let scheduled_date = existing?.scheduled_date || '';
  let scheduled_time_slot = existing?.scheduled_time_slot || '';
  let experiment_purpose = existing?.experiment_purpose || '';
  let experiment_content = existing?.experiment_content || '';
  let remark = '';

  let materials: MaterialItem[] = existing?.materials?.length
    ? existing.materials.map((m) => ({ ...m }))
    : [{ name: '', spec: '', quantity: 1, unit: '个' }];

  let safety_briefing = existing?.safety?.safety_briefing ?? false;
  let equipment_check = existing?.safety?.equipment_check ?? false;
  let emergency_kit_check = existing?.safety?.emergency_kit_check ?? false;

  $: ta_name = user?.name || '';
  $: ta_id = user?.id || '';

  function addMaterial() {
    materials = [...materials, { name: '', spec: '', quantity: 1, unit: '个' }];
  }

  function removeMaterial(i: number) {
    materials = materials.filter((_, idx) => idx !== i);
  }

  function updateMaterial(i: number, field: keyof MaterialItem, value: any) {
    const next = materials.slice();
    next[i] = { ...next[i], [field]: value };
    materials = next;
  }

  export function getPayload() {
    const safety: SafetyConfirmation = {
      safety_briefing,
      equipment_check,
      emergency_kit_check,
      operator_name: ta_name,
      operator_id: ta_id,
      confirmed_at: safety_briefing && equipment_check && emergency_kit_check ? new Date().toISOString() : undefined,
    };

    const base = {
      course_name: course_name.trim(),
      experiment_name: experiment_name.trim(),
      lab_room: lab_room.trim(),
      class_name: class_name.trim(),
      student_count: Number(student_count) || 0,
      ta_name,
      ta_id,
      scheduled_date: scheduled_date.trim(),
      scheduled_time_slot,
      materials: materials.filter((m) => m.name.trim() !== ''),
      safety,
      experiment_purpose: experiment_purpose.trim(),
      experiment_content: experiment_content.trim(),
    };

    if (mode === 'create') {
      return {
        operator_id: ta_id,
        ...base,
      };
    }
    return {
      reservation_id: existing!.id,
      version: existing!.version,
      operator_id: ta_id,
      ...Object.fromEntries(
        Object.entries(base).filter(([, v]) => v !== undefined && v !== null && v !== '')
      ),
      remark: remark.trim() || undefined,
    };
  }

  export function validate(): string | null {
    if (!course_name.trim()) return '请填写课程名称';
    if (!experiment_name.trim()) return '请填写实验项目名称';
    if (!lab_room.trim()) return '请填写实验室';
    if (!class_name.trim()) return '请填写班级';
    if (!student_count || Number(student_count) <= 0) return '学生人数必须大于0';
    if (!scheduled_date.trim()) return '请选择预约日期';
    if (!scheduled_time_slot) return '请选择时间节次';
    if (!experiment_purpose.trim()) return '请填写实验目的';
    if (!experiment_content.trim()) return '请填写实验内容';
    if (materials.filter((m) => m.name.trim()).length === 0) return '请至少填写一项耗材';
    return null;
  }
</script>

<div>
  {#if errorMsg}
    <div class="alert alert-error" style="margin-bottom:16px;">{errorMsg}</div>
  {/if}

  <div class="section-title">① 实验预约信息</div>

  <div class="form-row">
    <div class="form-group">
      <label class="form-label">课程名称 <span class="required">*</span></label>
      <input class="form-input" placeholder="如：有机化学实验" bind:value={course_name} />
    </div>
    <div class="form-group">
      <label class="form-label">实验项目 <span class="required">*</span></label>
      <input class="form-input" placeholder="如：乙酸乙酯的制备" bind:value={experiment_name} />
    </div>
    <div class="form-group">
      <label class="form-label">实验室 <span class="required">*</span></label>
      <input class="form-input" placeholder="如：化学实验楼A301" bind:value={lab_room} />
    </div>
    <div class="form-group">
      <label class="form-label">班级 <span class="required">*</span></label>
      <input class="form-input" placeholder="如：化学2023级1班" bind:value={class_name} />
    </div>
    <div class="form-group">
      <label class="form-label">学生人数 <span class="required">*</span></label>
      <input type="number" class="form-input" min="1" bind:value={student_count} />
    </div>
    <div class="form-group">
      <label class="form-label">实验助教</label>
      <input class="form-input" disabled value={ta_name} />
    </div>
    <div class="form-group">
      <label class="form-label">预约日期 <span class="required">*</span></label>
      <input type="date" class="form-input" bind:value={scheduled_date} />
    </div>
    <div class="form-group">
      <label class="form-label">时间节次 <span class="required">*</span></label>
      <select class="form-select" bind:value={scheduled_time_slot}>
        <option value="">请选择</option>
        {#each timeSlots as slot}
          <option value={slot}>{slot}</option>
        {/each}
      </select>
    </div>
  </div>

  <div class="form-row">
    <div class="form-group" style="grid-column:1 / -1;">
      <label class="form-label">实验目的 <span class="required">*</span></label>
      <textarea class="form-textarea" bind:value={experiment_purpose} placeholder="简要说明实验教学目的"></textarea>
    </div>
    <div class="form-group" style="grid-column:1 / -1;">
      <label class="form-label">实验内容 <span class="required">*</span></label>
      <textarea class="form-textarea" style="min-height:120px;" bind:value={experiment_content} placeholder="详细描述实验步骤、流程、关键注意事项等"></textarea>
    </div>
  </div>

  <div class="section-title" style="margin-top:24px;">② 耗材申领清单</div>

  <div class="table-wrapper" style="margin-bottom:10px;">
    <table>
      <thead>
        <tr>
          <th style="width:60px;">序号</th>
          <th>耗材名称 <span class="required">*</span></th>
          <th>规格型号</th>
          <th style="width:120px;">数量</th>
          <th style="width:100px;">单位</th>
          <th style="width:80px;">操作</th>
        </tr>
      </thead>
      <tbody>
        {#each materials as m, i}
          <tr>
            <td style="text-align:center;">{i + 1}</td>
            <td>
              <input
                class="form-input"
                placeholder="耗材名称"
                value={m.name}
                on:input={(e) => updateMaterial(i, 'name', (e.target as HTMLInputElement).value)}
              />
            </td>
            <td>
              <input
                class="form-input"
                placeholder="规格型号"
                value={m.spec}
                on:input={(e) => updateMaterial(i, 'spec', (e.target as HTMLInputElement).value)}
              />
            </td>
            <td>
              <input
                type="number"
                class="form-input"
                min="1"
                value={m.quantity}
                on:input={(e) => updateMaterial(i, 'quantity', Number((e.target as HTMLInputElement).value))}
              />
            </td>
            <td>
              <input
                class="form-input"
                placeholder="个/瓶/套"
                value={m.unit}
                on:input={(e) => updateMaterial(i, 'unit', (e.target as HTMLInputElement).value)}
              />
            </td>
            <td>
              <button class="btn btn-sm btn-danger" on:click={() => removeMaterial(i)} disabled={materials.length <= 1}>删除</button>
            </td>
          </tr>
        {/each}
      </tbody>
    </table>
  </div>
  <button class="btn btn-sm" on:click={addMaterial}>+ 添加一行耗材</button>

  <div class="section-title" style="margin-top:24px;">③ 安全确认</div>

  <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:12px;margin-bottom:16px;">
    <div style="padding:14px;border:1px solid var(--color-border);border-radius:8px;">
      <label class="checkbox-group">
        <input type="checkbox" bind:checked={safety_briefing} />
        <span style="font-weight:500;">安全培训与交底已完成</span>
      </label>
      <div style="font-size:12px;color:var(--color-text-muted);margin-top:4px;margin-left:24px;">
        对学生开展实验前安全教育、风险告知和应急流程说明
      </div>
    </div>
    <div style="padding:14px;border:1px solid var(--color-border);border-radius:8px;">
      <label class="checkbox-group">
        <input type="checkbox" bind:checked={equipment_check} />
        <span style="font-weight:500;">仪器设备状态已检查</span>
      </label>
      <div style="font-size:12px;color:var(--color-text-muted);margin-top:4px;margin-left:24px;">
        玻璃器皿、仪器、电气设备、通风系统等已完好可用
      </div>
    </div>
    <div style="padding:14px;border:1px solid var(--color-border);border-radius:8px;">
      <label class="checkbox-group">
        <input type="checkbox" bind:checked={emergency_kit_check} />
        <span style="font-weight:500;">应急药箱与防护用品已就位</span>
      </label>
      <div style="font-size:12px;color:var(--color-text-muted);margin-top:4px;margin-left:24px;">
        急救包、洗眼器、灭火器、护目镜、手套等已确认
      </div>
    </div>
  </div>

  {#if mode === 'edit'}
    <div class="form-group">
      <label class="form-label">补正备注（将写入审计轨迹）</label>
      <textarea class="form-textarea" bind:value={remark} placeholder="说明补正原因或变更内容"></textarea>
    </div>
  {/if}

  <div style="font-size:12px;color:var(--color-text-muted);">
    提交人：<b>{ta_name}</b>（{ta_id}）· 提交后版本号自动递增，审计轨迹同步记录。
  </div>
</div>
