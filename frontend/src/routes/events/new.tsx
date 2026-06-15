import { createSignal, For, type Component } from 'solid-js';
import { useNavigate, A } from '@solidjs/router';
import { Layout } from '@/components/Layout';
import { api } from '@/lib/api';
import { getCurrentUser } from '@/lib/auth';
import type { EventType, EventLevel } from '@/lib/types';

interface FormData {
  patient_name: string;
  patient_id: string;
  department: string;
  event_type: EventType;
  event_level: EventLevel;
  description: string;
  event_date: string;
}

const NewEvent: Component = () => {
  const navigate = useNavigate();
  const [formData, setFormData] = createSignal<FormData>({
    patient_name: '',
    patient_id: '',
    department: '',
    event_type: 'adverse',
    event_level: 'general',
    description: '',
    event_date: new Date().toISOString().slice(0, 16),
  });
  const [attachments, setAttachments] = createSignal<File[]>([]);
  const [errors, setErrors] = createSignal<Record<string, string>>({});
  const [submitting, setSubmitting] = createSignal(false);

  const handleInput = <K extends keyof FormData>(field: K, value: FormData[K]) => {
    setFormData({ ...formData(), [field]: value });
    if (errors()[field as string]) {
      setErrors({ ...errors(), [field]: '' });
    }
  };

  const handleFileChange = (e: Event) => {
    const target = e.target as HTMLInputElement;
    if (target.files) {
      setAttachments([...attachments(), ...Array.from(target.files)]);
    }
  };

  const removeAttachment = (index: number) => {
    setAttachments(attachments().filter((_, i) => i !== index));
  };

  const validate = (): boolean => {
    const newErrors: Record<string, string> = {};
    if (!formData().patient_name.trim()) newErrors.patient_name = '请输入患者姓名';
    if (!formData().patient_id.trim()) newErrors.patient_id = '请输入患者ID';
    if (!formData().department.trim()) newErrors.department = '请选择科室';
    if (!formData().description.trim()) newErrors.description = '请输入事件描述';
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e: Event) => {
    e.preventDefault();
    if (!validate()) return;

    setSubmitting(true);
    try {
      const response = await api.createEvent({
        ...formData(),
        created_by: getCurrentUser()?.name || '',
      });

      if (response.code === 200 && response.data) {
        alert('创建成功');
        navigate(`/events/${response.data.id}`);
      } else {
        alert(response.message || '创建失败');
      }
    } catch {
      alert('创建失败，请重试');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Layout>
      <div class="space-y-6">
        <div class="flex items-center gap-3">
          <A href="/events" class="text-gray-500 hover:text-gray-700">
            ← 返回列表
          </A>
          <h1 class="text-2xl font-bold text-gray-900">新建事件单</h1>
        </div>

        <div class="card max-w-3xl">
          <form onSubmit={handleSubmit} class="space-y-6">
            <div class="grid grid-cols-2 gap-6">
              <div>
                <label class="label">
                  患者姓名 <span class="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={formData().patient_name}
                  onInput={(e) => handleInput('patient_name', e.target.value)}
                  class={`input ${errors().patient_name ? 'border-red-500' : ''}`}
                  placeholder="请输入患者姓名"
                />
                {errors().patient_name && (
                  <p class="text-red-500 text-xs mt-1">{errors().patient_name}</p>
                )}
              </div>
              <div>
                <label class="label">
                  患者ID <span class="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={formData().patient_id}
                  onInput={(e) => handleInput('patient_id', e.target.value)}
                  class={`input ${errors().patient_id ? 'border-red-500' : ''}`}
                  placeholder="请输入患者ID"
                />
                {errors().patient_id && (
                  <p class="text-red-500 text-xs mt-1">{errors().patient_id}</p>
                )}
              </div>
            </div>

            <div class="grid grid-cols-2 gap-6">
              <div>
                <label class="label">
                  所属科室 <span class="text-red-500">*</span>
                </label>
                <select
                  value={formData().department}
                  onInput={(e) => handleInput('department', e.target.value)}
                  class={`input ${errors().department ? 'border-red-500' : ''}`}
                >
                  <option value="">请选择科室</option>
                  <For each={api.getDepartments()}>
                    {(dept) => <option value={dept}>{dept}</option>}
                  </For>
                </select>
                {errors().department && (
                  <p class="text-red-500 text-xs mt-1">{errors().department}</p>
                )}
              </div>
              <div>
                <label class="label">事件日期</label>
                <input
                  type="datetime-local"
                  value={formData().event_date}
                  onInput={(e) => handleInput('event_date', e.target.value)}
                  class="input"
                />
              </div>
            </div>

            <div class="grid grid-cols-2 gap-6">
              <div>
                <label class="label">事件类型</label>
                <div class="flex gap-4">
                  <For each={api.getEventTypes()}>
                    {(type) => (
                      <label class="flex items-center gap-2 cursor-pointer">
                        <input
                          type="radio"
                          checked={formData().event_type === type.value}
                          onInput={() => handleInput('event_type', type.value)}
                          class="w-4 h-4 text-primary-600"
                        />
                        <span>{type.label}</span>
                      </label>
                    )}
                  </For>
                </div>
              </div>
              <div>
                <label class="label">事件等级</label>
                <div class="flex gap-4">
                  <For each={api.getEventLevels()}>
                    {(level) => (
                      <label class="flex items-center gap-2 cursor-pointer">
                        <input
                          type="radio"
                          checked={formData().event_level === level.value}
                          onInput={() => handleInput('event_level', level.value)}
                          class="w-4 h-4 text-primary-600"
                        />
                        <span>{level.label}</span>
                      </label>
                    )}
                  </For>
                </div>
              </div>
            </div>

            <div>
              <label class="label">
                事件描述 <span class="text-red-500">*</span>
              </label>
              <textarea
                value={formData().description}
                onInput={(e) => handleInput('description', e.target.value)}
                class={`input resize-none ${errors().description ? 'border-red-500' : ''}`}
                rows={4}
                placeholder="请详细描述事件经过..."
              />
              {errors().description && (
                <p class="text-red-500 text-xs mt-1">{errors().description}</p>
              )}
            </div>

            <div>
              <label class="label">附件上传</label>
              <div class="border-2 border-dashed border-gray-300 rounded-lg p-6 text-center">
                <input
                  type="file"
                  multiple
                  onInput={handleFileChange}
                  class="hidden"
                  id="attachment-upload"
                />
                <label for="attachment-upload" class="cursor-pointer">
                  <div class="text-3xl mb-2">📎</div>
                  <div class="text-sm text-gray-600">点击或拖拽上传附件</div>
                  <div class="text-xs text-gray-400 mt-1">支持 PDF、图片、Word 等格式</div>
                </label>
              </div>
              {attachments().length > 0 && (
                <div class="mt-3 space-y-2">
                  <For each={attachments()}>
                    {(file, index) => (
                      <div class="flex items-center justify-between p-3 bg-gray-50 rounded">
                        <div class="flex items-center gap-2">
                          <span>📄</span>
                          <span class="text-sm">{file.name}</span>
                          <span class="text-xs text-gray-400">
                            ({(file.size / 1024).toFixed(1)} KB)
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => removeAttachment(index())}
                          class="text-red-500 hover:text-red-700 text-sm"
                        >
                          删除
                        </button>
                      </div>
                    )}
                  </For>
                </div>
              )}
            </div>

            <div class="flex justify-end gap-3 pt-4 border-t">
              <A href="/events" class="btn-secondary">
                取消
              </A>
              <button type="submit" disabled={submitting()} class="btn-primary disabled:opacity-50">
                {submitting() ? '提交中...' : '提交'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </Layout>
  );
};

export default NewEvent;
