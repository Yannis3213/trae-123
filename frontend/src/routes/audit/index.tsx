import { component$, useSignal, useTask$ } from '@builder.io/qwik';
import { useNavigate } from '@builder.io/qwik-city';
import { api } from '@/utils/api';
import { getUser } from '@/utils/auth';
import { showToast } from '@/components/Toast';
import type { UserInfo, AuditStatsResponse, AuditLogDetail, AuditLogListResponse, ReviewStatus } from '@/types';
import { StatusMap, RoleMap } from '@/types';

export default component$(() => {
  const nav = useNavigate();
  const user = useSignal<UserInfo | null>(null);
  const loading = useSignal(true);
  const statsLoading = useSignal(true);
  const stats = useSignal<AuditStatsResponse | null>(null);
  const logs = useSignal<AuditLogDetail[]>([]);
  const total = useSignal(0);
  
  const filterOperator = useSignal('');
  const filterStartTime = useSignal('');
  const filterEndTime = useSignal('');
  const page = useSignal(1);
  const pageSize = useSignal(10);

  useTask$(async () => {
    user.value = getUser();
    if (!user.value) {
      nav('/login');
      return;
    }
    if (user.value.role !== 'manager') {
      nav('/');
      return;
    }
    await fetchStats();
    await fetchLogs();
  });

  const fetchStats = async () => {
    statsLoading.value = true;
    try {
      const res = await api.getAuditStats() as { code: number; message: string; data?: AuditStatsResponse };
      if (res.code === 0 && res.data) {
        stats.value = res.data;
      } else {
        showToast('error', res.message);
      }
    } catch (e) {
      showToast('error', '获取统计数据失败');
    } finally {
      statsLoading.value = false;
    }
  };

  const fetchLogs = async () => {
    loading.value = true;
    try {
      const params = {
        operator: filterOperator.value,
        startTime: filterStartTime.value,
        endTime: filterEndTime.value,
        page: page.value,
        pageSize: pageSize.value,
      };
      const res = await api.getAuditLogs(params) as { code: number; message: string; data?: AuditLogListResponse };
      if (res.code === 0 && res.data) {
        logs.value = res.data.list;
        total.value = res.data.total;
      } else {
        showToast('error', res.message);
      }
    } catch (e) {
      showToast('error', '获取审计日志失败');
    } finally {
      loading.value = false;
    }
  };

  const handleFilter = () => {
    page.value = 1;
    fetchLogs();
  };

  const handleReset = () => {
    filterOperator.value = '';
    filterStartTime.value = '';
    filterEndTime.value = '';
    page.value = 1;
    fetchLogs();
  };

  const totalPages = Math.ceil(total.value / pageSize.value);

  return (
    <div class="space-y-6">
      <div class="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 class="text-xl font-semibold text-neutral-700">审计查询</h1>
          <p class="text-sm text-neutral-500 mt-1">查看开户复核单的操作审计记录和统计数据</p>
        </div>
        <div class="flex items-center gap-2">
          <button class="btn-secondary" onClick$={fetchStats}>
            <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
            </svg>
            刷新
          </button>
          <button class="btn-secondary" onClick$={() => nav('/')}>
            返回列表
          </button>
        </div>
      </div>

      <div class="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-4">
        {statsLoading.value ? (
          Array.from({ length: 6 }).map((_, idx) => (
            <div key={idx} class="card p-4 animate-pulse">
              <div class="h-4 bg-neutral-200 rounded w-20 mb-2"></div>
              <div class="h-8 bg-neutral-200 rounded w-12"></div>
            </div>
          ))
        ) : stats.value ? (
          <>
            <div class="card p-4">
              <p class="text-sm text-neutral-500 mb-1">总单数</p>
              <p class="text-2xl font-bold text-neutral-700">{stats.value.totalCount}</p>
            </div>
            <div class="card p-4">
              <p class="text-sm text-neutral-500 mb-1">待派发</p>
              <p class="text-2xl font-bold text-warning-600">{stats.value.pendingCount}</p>
            </div>
            <div class="card p-4">
              <p class="text-sm text-neutral-500 mb-1">处理中</p>
              <p class="text-2xl font-bold text-primary-600">{stats.value.processingCount}</p>
            </div>
            <div class="card p-4">
              <p class="text-sm text-neutral-500 mb-1">已关闭</p>
              <p class="text-2xl font-bold text-success-600">{stats.value.closedCount}</p>
            </div>
            <div class="card p-4">
              <p class="text-sm text-neutral-500 mb-1">超时</p>
              <p class="text-2xl font-bold text-danger-600">{stats.value.timeoutCount}</p>
            </div>
            <div class="card p-4">
              <p class="text-sm text-neutral-500 mb-1">缺料</p>
              <p class="text-2xl font-bold text-warning-600">{stats.value.missingCount}</p>
            </div>
          </>
        ) : null}
      </div>

      {stats.value && (
        <div class="card p-6">
          <h2 class="text-lg font-semibold text-neutral-700 mb-4">异常统计</h2>
          <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
            {Object.entries(stats.value.exceptionStats).map(([key, value]) => (
              <div key={key} class="flex items-center justify-between p-4 bg-neutral-50 rounded-lg">
                <div class="flex items-center gap-3">
                  <span class={`w-3 h-3 rounded-full ${
                    key === '缺料' ? 'bg-warning-500' : key === '超时' ? 'bg-danger-500' : 'bg-neutral-400'
                  }`}></span>
                  <span class="font-medium text-neutral-700">{key}</span>
                </div>
                <span class="text-2xl font-bold text-neutral-700">{value}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      <div class="card p-4">
        <div class="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div>
            <label class="label">操作人</label>
            <input 
              type="text" 
              class="input" 
              placeholder="请输入操作人"
              value={filterOperator.value}
              onInput$={(e) => filterOperator.value = (e.target as HTMLInputElement).value}
            />
          </div>
          <div>
            <label class="label">开始时间</label>
            <input 
              type="date" 
              class="input"
              value={filterStartTime.value}
              onInput$={(e) => filterStartTime.value = (e.target as HTMLInputElement).value}
            />
          </div>
          <div>
            <label class="label">结束时间</label>
            <input 
              type="date" 
              class="input"
              value={filterEndTime.value}
              onInput$={(e) => filterEndTime.value = (e.target as HTMLInputElement).value}
            />
          </div>
          <div class="flex items-end gap-2">
            <button class="btn-primary flex-1" onClick$={handleFilter}>
              查询
            </button>
            <button class="btn-secondary flex-1" onClick$={handleReset}>
              重置
            </button>
          </div>
        </div>
      </div>

      <div class="card overflow-hidden">
        <div class="p-4 border-b border-neutral-200">
          <h2 class="text-lg font-semibold text-neutral-700">审计日志</h2>
          <p class="text-sm text-neutral-500 mt-1">共 {total.value} 条记录</p>
        </div>
        
        <div class="overflow-x-auto">
          <table class="w-full">
            <thead>
              <tr class="table-header">
                <th class="px-4 py-3 text-left">时间</th>
                <th class="px-4 py-3 text-left">操作人</th>
                <th class="px-4 py-3 text-left">操作</th>
                <th class="px-4 py-3 text-left">单据编号</th>
                <th class="px-4 py-3 text-left">客户名称</th>
                <th class="px-4 py-3 text-left">状态变化</th>
                <th class="px-4 py-3 text-left">备注</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-neutral-200">
              {loading.value ? (
                <tr>
                  <td colspan="7" class="px-4 py-12 text-center text-neutral-500">
                    <div class="flex items-center justify-center gap-2">
                      <svg class="animate-spin w-5 h-5" fill="none" viewBox="0 0 24 24">
                        <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                        <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                      </svg>
                      加载中...
                    </div>
                  </td>
                </tr>
              ) : logs.value.length === 0 ? (
                <tr>
                  <td colspan="7" class="px-4 py-12 text-center text-neutral-500">
                    暂无审计记录
                  </td>
                </tr>
              ) : (
                logs.value.map((log: AuditLogDetail) => (
                  <tr key={log.id} class="hover:bg-neutral-50 transition-colors">
                    <td class="px-4 py-3 text-sm text-neutral-500 whitespace-nowrap">
                      {log.createdAt}
                    </td>
                    <td class="px-4 py-3">
                      <span class="text-sm font-medium text-neutral-700">
                        {RoleMap[log.operator] || log.operator}
                      </span>
                    </td>
                    <td class="px-4 py-3">
                      <span class={`text-sm px-2 py-1 rounded ${
                        log.operation.includes('通过') || log.operation.includes('办结') ? 'bg-success-100 text-success-700' :
                        log.operation.includes('退回') ? 'bg-danger-100 text-danger-700' :
                        log.operation.includes('创建') ? 'bg-primary-100 text-primary-700' :
                        'bg-neutral-100 text-neutral-700'
                      }`}>
                        {log.operation}
                      </span>
                    </td>
                    <td class="px-4 py-3">
                      <span class="text-sm font-mono text-primary-600 cursor-pointer hover:underline"
                        onClick$={() => nav(`/review/${log.reviewId}`)}
                      >
                        {log.orderNo}
                      </span>
                    </td>
                    <td class="px-4 py-3 text-sm text-neutral-700">
                      {log.customerName}
                    </td>
                    <td class="px-4 py-3">
                      {log.oldStatus && log.newStatus ? (
                        <div class="flex items-center gap-1 text-sm">
                          <span class="px-2 py-0.5 rounded bg-neutral-100 text-neutral-600">
                            {StatusMap[log.oldStatus as ReviewStatus]?.label || log.oldStatus}
                          </span>
                          <svg class="w-4 h-4 text-neutral-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M14 5l7 7m0 0l-7 7m7-7H3" />
                          </svg>
                          <span class="px-2 py-0.5 rounded bg-primary-100 text-primary-700">
                            {StatusMap[log.newStatus as ReviewStatus]?.label || log.newStatus}
                          </span>
                        </div>
                      ) : (
                        <span class="text-sm text-neutral-400">-</span>
                      )}
                    </td>
                    <td class="px-4 py-3">
                      <span class="text-sm text-neutral-600 max-w-xs truncate block" title={log.remark}>
                        {log.remark || '-'}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {totalPages > 1 && (
          <div class="flex items-center justify-between px-4 py-4 border-t border-neutral-200">
            <div class="text-sm text-neutral-500">
              显示 {(page.value - 1) * pageSize.value + 1} - {Math.min(page.value * pageSize.value, total.value)} 条，共 {total.value} 条
            </div>
            <div class="flex items-center gap-2">
              <button 
                class="btn-secondary px-3 py-1.5 text-sm"
                disabled={page.value === 1}
                onClick$={() => { page.value--; fetchLogs(); }}
              >
                上一页
              </button>
              <span class="text-sm text-neutral-600">
                {page.value} / {totalPages}
              </span>
              <button 
                class="btn-secondary px-3 py-1.5 text-sm"
                disabled={page.value === totalPages}
                onClick$={() => { page.value++; fetchLogs(); }}
              >
                下一页
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
});
