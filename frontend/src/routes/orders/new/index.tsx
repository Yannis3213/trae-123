import { component$, useSignal, $ } from '@builder.io/qwik';
import { useNavigate } from '@builder.io/qwik-city';
import { useAuth } from '../../../stores/auth-store';
import { apiPost } from '../../../utils/api';

export default component$(() => {
  const nav = useNavigate();
  const auth = useAuth();
  const projectName = useSignal('');
  const hazardDescription = useSignal('');
  const dueDate = useSignal('');
  const loading = useSignal(false);
  const error = useSignal('');

  const handleSubmit = $(async () => {
    if (!projectName.value || !hazardDescription.value || !dueDate.value) {
      error.value = '请填写所有必填字段';
      return;
    }
    loading.value = true;
    error.value = '';
    try {
      await apiPost('/orders', auth.token, {
        projectName: projectName.value,
        hazardDescription: hazardDescription.value,
        dueDate: dueDate.value,
      });
      nav('/orders');
    } catch (e: any) {
      error.value = e.message || '创建失败';
    } finally {
      loading.value = false;
    }
  });

  return (
    <div class="p-6 max-w-2xl mx-auto">
      <div class="flex items-center gap-3 mb-6">
        <button
          onClick$={() => nav('/orders')}
          class="px-3 py-2 text-sm text-slate-600 hover:text-slate-800 transition-colors"
        >
          ← 返回列表
        </button>
      </div>

      <div class="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
        <h2 class="text-lg font-semibold text-slate-800 mb-6">新建安全整改单</h2>

        {error.value && (
          <div class="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg text-red-700 text-sm">
            {error.value}
          </div>
        )}

        <div class="space-y-5">
          <div>
            <label class="block text-sm font-medium text-slate-700 mb-2">
              项目名称 <span class="text-red-500">*</span>
            </label>
            <input
              type="text"
              value={projectName.value}
              onInput$={(e) => { projectName.value = (e.target as HTMLInputElement).value; }}
              class="w-full px-4 py-3 border-2 border-gray-200 rounded-xl focus:border-amber-500 focus:outline-none transition-colors text-sm"
              placeholder="请输入项目名称"
            />
          </div>

          <div>
            <label class="block text-sm font-medium text-slate-700 mb-2">
              隐患描述 <span class="text-red-500">*</span>
            </label>
            <textarea
              value={hazardDescription.value}
              onInput$={(e) => { hazardDescription.value = (e.target as HTMLTextAreaElement).value; }}
              rows={4}
              class="w-full px-4 py-3 border-2 border-gray-200 rounded-xl focus:border-amber-500 focus:outline-none transition-colors text-sm resize-none"
              placeholder="请详细描述安全隐患情况"
            />
          </div>

          <div>
            <label class="block text-sm font-medium text-slate-700 mb-2">
              到期日期 <span class="text-red-500">*</span>
            </label>
            <input
              type="date"
              value={dueDate.value}
              onInput$={(e) => { dueDate.value = (e.target as HTMLInputElement).value; }}
              class="w-full px-4 py-3 border-2 border-gray-200 rounded-xl focus:border-amber-500 focus:outline-none transition-colors text-sm"
            />
          </div>

          <div class="pt-4 flex gap-3">
            <button
              onClick$={handleSubmit}
              disabled={loading.value}
              class="px-6 py-3 bg-amber-600 hover:bg-amber-700 text-white font-medium rounded-xl transition-colors disabled:opacity-50"
            >
              {loading.value ? '提交中...' : '提交'}
            </button>
            <button
              onClick$={() => nav('/orders')}
              class="px-6 py-3 bg-gray-100 hover:bg-gray-200 text-slate-700 font-medium rounded-xl transition-colors"
            >
              取消
            </button>
          </div>
        </div>
      </div>
    </div>
  );
});
