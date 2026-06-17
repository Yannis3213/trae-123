import { component$, useSignal, useTask$ } from '@builder.io/qwik';
import { useNavigate } from '@builder.io/qwik-city';
import { api } from '@/utils/api';
import { getUser } from '@/utils/auth';
import { showToast } from '@/components/Toast';
import type { UserInfo, BatchImportResponse, FailDetail } from '@/types';
import { RoleMap } from '@/types';

export default component$(() => {
  const nav = useNavigate();
  const user = useSignal<UserInfo | null>(null);
  const loading = useSignal(false);
  const file = useSignal<File | null>(null);
  const dragging = useSignal(false);
  const importResult = useSignal<BatchImportResponse | null>(null);

  useTask$(async () => {
    user.value = getUser();
    if (!user.value) {
      nav('/login');
      return;
    }
    if (user.value.role !== 'advisor' && user.value.role !== 'manager') {
      nav('/');
      return;
    }
  });

  const handleFileSelect = (e: Event) => {
    const target = e.target as HTMLInputElement;
    if (target.files && target.files[0]) {
      const selectedFile = target.files[0];
      if (!selectedFile.name.endsWith('.csv')) {
        showToast('error', '请上传CSV格式文件');
        return;
      }
      file.value = selectedFile;
      importResult.value = null;
    }
  };

  const handleDrop = (e: DragEvent) => {
    e.preventDefault();
    dragging.value = false;
    
    if (e.dataTransfer?.files && e.dataTransfer.files[0]) {
      const droppedFile = e.dataTransfer.files[0];
      if (!droppedFile.name.endsWith('.csv')) {
        showToast('error', '请上传CSV格式文件');
        return;
      }
      file.value = droppedFile;
      importResult.value = null;
    }
  };

  const handleDragOver = (e: DragEvent) => {
    e.preventDefault();
    dragging.value = true;
  };

  const handleDragLeave = (e: DragEvent) => {
    e.preventDefault();
    dragging.value = false;
  };

  const handleImport = async () => {
    if (!file.value) {
      showToast('warning', '请先选择要导入的文件');
      return;
    }

    loading.value = true;
    try {
      const res = await api.batchImport(file.value) as { code: number; message: string; data?: BatchImportResponse };
      
      if (res.code === 0 && res.data) {
        importResult.value = res.data;
        if (res.data.failCount === 0) {
          showToast('success', `批量导入成功，共导入 ${res.data.successCount} 条`);
        } else if (res.data.successCount === 0) {
          showToast('error', `批量导入失败，全部 ${res.data.failCount} 条数据有误`);
        } else {
          showToast('warning', `部分导入成功：成功 ${res.data.successCount} 条，失败 ${res.data.failCount} 条`);
        }
      } else {
        showToast('error', res.message);
      }
    } catch (e) {
      showToast('error', '导入失败，请检查文件格式');
    } finally {
      loading.value = false;
    }
  };

  const downloadTemplate = () => {
    const template = `客户姓名,身份证号,优先级,截止日期,责任人,备注
张三,310101199001011234,high,2025-06-30,李顾问,测试数据1
李四,310101199102022345,medium,2025-07-15,,测试数据2
王五,310101199203033456,low,2025-07-31,李顾问,`;
    
    const blob = new Blob(['\uFEFF' + template], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = '开户复核单导入模板.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    
    showToast('success', '模板下载成功');
  };

  const handleQueryResult = async (batchId: number) => {
    try {
      const res = await api.getBatchResult(batchId) as { code: number; message: string; data?: BatchImportResponse };
      if (res.code === 0 && res.data) {
        importResult.value = res.data;
        showToast('success', '已刷新导入结果');
      } else {
        showToast('error', res.message);
      }
    } catch (e) {
      showToast('error', '查询失败');
    }
  };

  const resetForm = () => {
    file.value = null;
    importResult.value = null;
  };

  return (
    <div class="space-y-6">
      <div class="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 class="text-xl font-semibold text-neutral-700">批量导入开户复核单</h1>
          <p class="text-sm text-neutral-500 mt-1">支持CSV格式批量导入开户复核单数据</p>
        </div>
        <div class="flex items-center gap-2">
          <button class="btn-secondary" onClick$={downloadTemplate}>
            <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
            </svg>
            下载模板
          </button>
          <button class="btn-secondary" onClick$={() => nav('/')}>
            返回列表
          </button>
        </div>
      </div>

      <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div class="lg:col-span-2 space-y-6">
          <div class="card p-6">
            <h2 class="text-lg font-semibold text-neutral-700 mb-4">上传文件</h2>
            
            <div 
              class={`border-2 border-dashed rounded-lg p-8 text-center transition-colors ${
                dragging.value 
                  ? 'border-primary-500 bg-primary-50' 
                  : file.value 
                    ? 'border-success-300 bg-success-50' 
                    : 'border-neutral-300 hover:border-primary-400 hover:bg-neutral-50'
              }`}
              onDrop$={handleDrop}
              onDragOver$={handleDragOver}
              onDragLeave$={handleDragLeave}
            >
              {file.value ? (
                <div class="space-y-3">
                  <div class="w-16 h-16 mx-auto bg-success-100 rounded-full flex items-center justify-center">
                    <svg class="w-8 h-8 text-success-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                  </div>
                  <div>
                    <p class="font-medium text-neutral-700">{file.value.name}</p>
                    <p class="text-sm text-neutral-500">{(file.value.size / 1024).toFixed(2)} KB</p>
                  </div>
                  <button 
                    class="text-sm text-primary-600 hover:text-primary-700"
                    onClick$={resetForm}
                  >
                    重新选择
                  </button>
                </div>
              ) : (
                <div class="space-y-3">
                  <div class="w-16 h-16 mx-auto bg-neutral-100 rounded-full flex items-center justify-center">
                    <svg class="w-8 h-8 text-neutral-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
                    </svg>
                  </div>
                  <div>
                    <p class="font-medium text-neutral-700">拖拽CSV文件到此处</p>
                    <p class="text-sm text-neutral-500">或点击下方按钮选择文件</p>
                  </div>
                  <label class="inline-block">
                    <input 
                      type="file" 
                      accept=".csv"
                      class="hidden"
                      onChange$={handleFileSelect}
                    />
                    <span class="btn-primary inline-block cursor-pointer">
                      选择文件
                    </span>
                  </label>
                </div>
              )}
            </div>

            <div class="flex justify-end gap-3 pt-6 border-t border-neutral-100 mt-6">
              <button 
                class="btn-secondary"
                onClick$={resetForm}
                disabled={loading.value}
              >
                重置
              </button>
              <button 
                class="btn-primary"
                disabled={loading.value || !file.value}
                onClick$={handleImport}
              >
                {loading.value ? (
                  <>
                    <svg class="animate-spin w-5 h-5" fill="none" viewBox="0 0 24 24">
                      <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                      <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                    </svg>
                    导入中...
                  </>
                ) : '开始导入'}
              </button>
            </div>
          </div>

          {importResult.value && (
            <div class="card p-6">
              <div class="flex items-center justify-between mb-4">
                <h2 class="text-lg font-semibold text-neutral-700">导入结果</h2>
                <button 
                  class="text-sm text-primary-600 hover:text-primary-700"
                  onClick$={() => handleQueryResult(importResult.value!.batchId)}
                >
                  刷新结果
                </button>
              </div>

              <div class="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
                <div class="p-4 bg-neutral-50 rounded-lg text-center">
                  <p class="text-2xl font-bold text-neutral-700">{importResult.value.totalCount}</p>
                  <p class="text-sm text-neutral-500">总条数</p>
                </div>
                <div class="p-4 bg-success-50 rounded-lg text-center">
                  <p class="text-2xl font-bold text-success-700">{importResult.value.successCount}</p>
                  <p class="text-sm text-success-600">成功</p>
                </div>
                <div class="p-4 bg-danger-50 rounded-lg text-center">
                  <p class="text-2xl font-bold text-danger-700">{importResult.value.failCount}</p>
                  <p class="text-sm text-danger-600">失败</p>
                </div>
                <div class="p-4 bg-primary-50 rounded-lg text-center">
                  <p class="text-2xl font-bold text-primary-700">
                    {importResult.value.totalCount > 0 
                      ? Math.round((importResult.value.successCount / importResult.value.totalCount) * 100) 
                      : 0}%
                  </p>
                  <p class="text-sm text-primary-600">成功率</p>
                </div>
              </div>

              {importResult.value.details && importResult.value.details.length > 0 && (
                <div>
                  <h3 class="text-base font-medium text-neutral-700 mb-3">失败详情</h3>
                  <div class="overflow-x-auto">
                    <table class="w-full text-sm">
                      <thead>
                        <tr class="table-header">
                          <th class="px-4 py-2 text-left">行号</th>
                          <th class="px-4 py-2 text-left">内容</th>
                          <th class="px-4 py-2 text-left">失败原因</th>
                        </tr>
                      </thead>
                      <tbody class="divide-y divide-neutral-200">
                        {importResult.value.details.map((item: FailDetail, idx: number) => (
                          <tr key={idx} class="hover:bg-neutral-50">
                            <td class="px-4 py-2 text-danger-600 font-mono">{item.row}</td>
                            <td class="px-4 py-2 text-neutral-600 max-w-xs truncate" title={item.content}>
                              {item.content}
                            </td>
                            <td class="px-4 py-2 text-danger-600">{item.reason}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              <div class="mt-4 p-3 bg-neutral-50 rounded-lg">
                <p class="text-sm text-neutral-600">
                  <span class="font-medium">批次号：</span>
                  <span class="font-mono text-primary-600">{importResult.value.batchNo}</span>
                </p>
              </div>
            </div>
          )}
        </div>

        <div class="space-y-6">
          <div class="card p-6">
            <h2 class="text-lg font-semibold text-neutral-700 mb-4">操作说明</h2>
            <div class="space-y-4 text-sm text-neutral-600">
              <div class="flex gap-3">
                <span class="flex-shrink-0 w-6 h-6 bg-primary-100 text-primary-700 rounded-full flex items-center justify-center text-xs font-medium">1</span>
                <p>点击「下载模板」获取标准CSV导入模板</p>
              </div>
              <div class="flex gap-3">
                <span class="flex-shrink-0 w-6 h-6 bg-primary-100 text-primary-700 rounded-full flex items-center justify-center text-xs font-medium">2</span>
                <p>按照模板格式填写开户复核单数据</p>
              </div>
              <div class="flex gap-3">
                <span class="flex-shrink-0 w-6 h-6 bg-primary-100 text-primary-700 rounded-full flex items-center justify-center text-xs font-medium">3</span>
                <p>上传填写好的CSV文件，点击「开始导入」</p>
              </div>
              <div class="flex gap-3">
                <span class="flex-shrink-0 w-6 h-6 bg-primary-100 text-primary-700 rounded-full flex items-center justify-center text-xs font-medium">4</span>
                <p>查看导入结果，失败数据可根据原因修正后重新导入</p>
              </div>
            </div>
          </div>

          <div class="card p-6">
            <h2 class="text-lg font-semibold text-neutral-700 mb-4">字段说明</h2>
            <div class="space-y-3 text-sm">
              <div class="p-3 bg-neutral-50 rounded-lg">
                <p class="font-medium text-neutral-700">客户姓名 <span class="text-danger-500">*</span></p>
                <p class="text-neutral-500 text-xs mt-1">客户真实姓名，必填</p>
              </div>
              <div class="p-3 bg-neutral-50 rounded-lg">
                <p class="font-medium text-neutral-700">身份证号 <span class="text-danger-500">*</span></p>
                <p class="text-neutral-500 text-xs mt-1">18位身份证号码，必填</p>
              </div>
              <div class="p-3 bg-neutral-50 rounded-lg">
                <p class="font-medium text-neutral-700">优先级 <span class="text-danger-500">*</span></p>
                <p class="text-neutral-500 text-xs mt-1">high/medium/low 或 高/中/低，必填</p>
              </div>
              <div class="p-3 bg-neutral-50 rounded-lg">
                <p class="font-medium text-neutral-700">截止日期 <span class="text-danger-500">*</span></p>
                <p class="text-neutral-500 text-xs mt-1">格式：YYYY-MM-DD，必填</p>
              </div>
              <div class="p-3 bg-neutral-50 rounded-lg">
                <p class="font-medium text-neutral-700">责任人</p>
                <p class="text-neutral-500 text-xs mt-1">责任人员姓名，默认为当前登录用户</p>
              </div>
              <div class="p-3 bg-neutral-50 rounded-lg">
                <p class="font-medium text-neutral-700">备注</p>
                <p class="text-neutral-500 text-xs mt-1">审计备注信息，选填</p>
              </div>
            </div>
          </div>

          <div class="card p-6">
            <h2 class="text-lg font-semibold text-neutral-700 mb-4">异常入口</h2>
            <div class="space-y-3 text-sm">
              <button 
                class="w-full text-left p-3 bg-warning-50 hover:bg-warning-100 rounded-lg transition-colors"
                onClick$={() => nav('/')}
              >
                <p class="font-medium text-warning-700">查看缺料单据</p>
                <p class="text-xs text-warning-600 mt-1">筛选异常标签为「缺料」的复核单</p>
              </button>
              <button 
                class="w-full text-left p-3 bg-danger-50 hover:bg-danger-100 rounded-lg transition-colors"
                onClick$={() => nav('/')}
              >
                <p class="font-medium text-danger-700">查看超时单据</p>
                <p class="text-xs text-danger-600 mt-1">筛选异常标签为「超时」的复核单</p>
              </button>
              {user.value?.role === 'manager' && (
                <button 
                  class="w-full text-left p-3 bg-primary-50 hover:bg-primary-100 rounded-lg transition-colors"
                  onClick$={() => nav('/audit')}
                >
                  <p class="font-medium text-primary-700">批量审计查询</p>
                  <p class="text-xs text-primary-600 mt-1">查看所有操作审计日志</p>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
});
