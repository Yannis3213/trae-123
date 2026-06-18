import { component$, useSignal, useVisibleTask$ } from '@builder.io/qwik';
import { Link } from '@builder.io/qwik-city';
import { useAuth } from '../../stores/auth-store';
import { apiGet } from '../../utils/api';
import {
  STATUS_LABELS,
  STATUS_COLORS,
  WARNING_LABELS,
  WARNING_COLORS,
  WARNING_DOT_COLORS,
  type OrderStatus,
  type WarningLevel,
} from '../../utils/constants';

interface Stats {
  pending: number;
  inspecting: number;
  completed: number;
  failed: number;
  archived: number;
  total: number;
}

interface WarningItem {
  orderId: string;
  orderNo: string;
  projectName: string;
  hazardDescription: string;
  dueDate: string;
  assigneeName: string;
  level: WarningLevel;
  daysRemaining: number;
}

interface WarningGrouped {
  normal: WarningItem[];
  approaching: WarningItem[];
  overdue: WarningItem[];
}

interface OperationLogDTO {
  id: string;
  orderId: string;
  operatorName: string;
  operatorRole: string;
  action: string;
  fromStatus: string;
  toStatus: string;
  detail: string;
  exceptionReason: string;
  createdAt: string;
}

const STATUS_BORDER_COLORS: Record<OrderStatus, string> = {
  pending: 'border-l-yellow-500',
  inspecting: 'border-l-blue-500',
  completed: 'border-l-green-500',
  failed: 'border-l-red-500',
  archived: 'border-l-gray-400',
};

const ROLE_BADGE_STYLES: Record<string, string> = {
  clerk: 'bg-blue-100 text-blue-800',
  supervisor: 'bg-amber-100 text-amber-800',
  manager: 'bg-green-100 text-green-800',
};

const ROLE_BADGE_LABELS: Record<string, string> = {
  clerk: '登记员',
  supervisor: '审核主管',
  manager: '复核负责人',
};

export default component$(() => {
  const stats = useSignal<Stats | null>(null);
  const warnings = useSignal<WarningGrouped | null>(null);
  const logs = useSignal<OperationLogDTO[] | null>(null);
  const statsLoading = useSignal(true);
  const warningsLoading = useSignal(true);
  const logsLoading = useSignal(true);
  const statsError = useSignal('');
  const warningsError = useSignal('');
  const logsError = useSignal('');
  const auth = useAuth();

  useVisibleTask$(async () => {
    try {
      const res = await apiGet<Stats>('/dashboard/stats', auth.token);
      if (res.success) {
        stats.value = res.data;
      } else {
        statsError.value = '获取统计数据失败';
      }
    } catch {
      statsError.value = '网络错误，无法获取统计数据';
    } finally {
      statsLoading.value = false;
    }
  });

  useVisibleTask$(async () => {
    try {
      const res = await apiGet<{ all: WarningItem[]; grouped: WarningGrouped }>('/dashboard/warnings', auth.token);
      if (res.success) {
        warnings.value = res.data.grouped;
      } else {
        warningsError.value = '获取预警信息失败';
      }
    } catch {
      warningsError.value = '网络错误，无法获取预警信息';
    } finally {
      warningsLoading.value = false;
    }
  });

  useVisibleTask$(async () => {
    try {
      const res = await apiGet<OperationLogDTO[]>('/dashboard/recent-logs?limit=10', auth.token);
      if (res.success) {
        logs.value = res.data;
      } else {
        logsError.value = '获取操作日志失败';
      }
    } catch {
      logsError.value = '网络错误，无法获取操作日志';
    } finally {
      logsLoading.value = false;
    }
  });

  const statusKeys: OrderStatus[] = ['pending', 'inspecting', 'completed', 'failed', 'archived'];

  return (
    <div class="p-6 max-w-7xl mx-auto space-y-8">
      <div>
        <h1 class="text-2xl font-bold text-[#1e293b]">仪表盘</h1>
        <p class="text-sm text-gray-500 mt-1">
          欢迎回来，{auth.displayName || '用户'}
        </p>
      </div>

      <section>
        <h2 class="text-lg font-semibold text-[#1e293b] mb-4">整改单状态概览</h2>
        {statsLoading.value ? (
          <div class="grid grid-cols-2 md:grid-cols-5 gap-4">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} class="bg-white rounded-lg border-l-4 border-l-gray-200 p-5 shadow-sm animate-pulse">
                <div class="h-8 bg-gray-200 rounded w-1/2 mb-2" />
                <div class="h-4 bg-gray-200 rounded w-2/3" />
              </div>
            ))}
          </div>
        ) : statsError.value ? (
          <div class="bg-red-50 text-red-700 rounded-lg p-4">{statsError.value}</div>
        ) : stats.value ? (
          <div class="grid grid-cols-2 md:grid-cols-5 gap-4">
            {statusKeys.map((key) => (
              <div
                key={key}
                class={`bg-white rounded-lg border-l-4 ${STATUS_BORDER_COLORS[key]} p-5 shadow-sm hover:shadow-md transition-shadow`}
              >
                <p class="text-3xl font-bold text-[#1e293b]">
                  {stats.value![key]}
                </p>
                <p class="text-sm text-gray-500 mt-1">{STATUS_LABELS[key]}</p>
              </div>
            ))}
          </div>
        ) : null}
      </section>

      <section>
        <h2 class="text-lg font-semibold text-[#1e293b] mb-4">预警提醒</h2>
        {warningsLoading.value ? (
          <div class="grid grid-cols-1 md:grid-cols-3 gap-6">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} class="bg-white rounded-lg p-4 shadow-sm animate-pulse">
                <div class="h-5 bg-gray-200 rounded w-1/3 mb-4" />
                <div class="space-y-3">
                  {Array.from({ length: 2 }).map((_, j) => (
                    <div key={j} class="h-16 bg-gray-100 rounded" />
                  ))}
                </div>
              </div>
            ))}
          </div>
        ) : warningsError.value ? (
          <div class="bg-red-50 text-red-700 rounded-lg p-4">{warningsError.value}</div>
        ) : warnings.value ? (
          <div class="grid grid-cols-1 md:grid-cols-3 gap-6">
            {(['normal', 'approaching', 'overdue'] as WarningLevel[]).map((level) => {
              const items = warnings.value![level] || [];
              return (
                <div key={level} class="bg-white rounded-lg shadow-sm overflow-hidden">
                  <div class={`px-4 py-3 border-b ${WARNING_COLORS[level]} flex items-center gap-2`}>
                    <span class={`w-2.5 h-2.5 rounded-full ${WARNING_DOT_COLORS[level]}`} />
                    <span class="font-semibold text-sm">
                      {WARNING_LABELS[level]}（{items.length}）
                    </span>
                  </div>
                  <div class="p-4 space-y-3 max-h-80 overflow-y-auto">
                    {items.length === 0 ? (
                      <p class="text-sm text-gray-400 text-center py-4">暂无{WARNING_LABELS[level]}整改单</p>
                    ) : (
                      items.map((item) => (
                        <Link
                          key={item.orderId}
                          href={`/orders/${item.orderId}`}
                          class="block p-3 rounded-lg border border-gray-100 hover:border-gray-300 hover:shadow-sm transition-all"
                        >
                          <div class="flex items-center justify-between mb-1">
                            <span class="text-sm font-medium text-[#1e293b]">{item.orderNo}</span>
                            <span
                              class={`text-xs px-2 py-0.5 rounded-full ${
                                level === 'overdue'
                                  ? 'bg-red-100 text-red-700'
                                  : level === 'approaching'
                                    ? 'bg-orange-100 text-orange-700'
                                    : 'bg-green-100 text-green-700'
                              }`}
                            >
                              {item.daysRemaining < 0
                                ? `逾期${Math.abs(item.daysRemaining)}天`
                                : item.daysRemaining === 0
                                  ? '今日到期'
                                  : `剩余${item.daysRemaining}天`}
                            </span>
                          </div>
                          <p class="text-xs text-gray-600 truncate">{item.projectName}</p>
                          <div class="flex items-center justify-between mt-2 text-xs text-gray-400">
                            <span>负责人：{item.assigneeName}</span>
                            <span>{item.dueDate}</span>
                          </div>
                        </Link>
                      ))
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ) : null}
      </section>

      <section>
        <h2 class="text-lg font-semibold text-[#1e293b] mb-4">最近操作记录</h2>
        {logsLoading.value ? (
          <div class="bg-white rounded-lg p-6 shadow-sm animate-pulse space-y-4">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} class="flex gap-4">
                <div class="w-3 h-3 bg-gray-200 rounded-full mt-1.5 shrink-0" />
                <div class="flex-1 space-y-2">
                  <div class="h-4 bg-gray-200 rounded w-1/2" />
                  <div class="h-3 bg-gray-200 rounded w-3/4" />
                </div>
              </div>
            ))}
          </div>
        ) : logsError.value ? (
          <div class="bg-red-50 text-red-700 rounded-lg p-4">{logsError.value}</div>
        ) : logs.value && logs.value.length > 0 ? (
          <div class="bg-white rounded-lg p-6 shadow-sm">
            <div class="relative">
              <div class="absolute left-[5px] top-2 bottom-2 w-0.5 bg-gray-200" />
              <div class="space-y-5">
                {logs.value.map((log) => (
                  <div key={log.id} class="relative flex gap-4 pl-4">
                    <div class="absolute left-0 top-1.5 w-2.5 h-2.5 rounded-full bg-[#d97706] ring-4 ring-white z-10" />
                    <div class="flex-1 min-w-0">
                      <div class="flex flex-wrap items-center gap-2 mb-1">
                        <span class="text-sm font-medium text-[#1e293b]">{log.operatorName}</span>
                        <span
                          class={`text-xs px-2 py-0.5 rounded-full font-medium ${ROLE_BADGE_STYLES[log.operatorRole] || 'bg-gray-100 text-gray-600'}`}
                        >
                          {ROLE_BADGE_LABELS[log.operatorRole] || log.operatorRole}
                        </span>
                        <span class="text-sm text-gray-600">{log.action}</span>
                      </div>
                      <div class="flex flex-wrap items-center gap-1 text-xs text-gray-500">
                        {log.fromStatus && (
                          <>
                            <span class={`inline-block px-1.5 py-0.5 rounded text-xs ${STATUS_COLORS[log.fromStatus as OrderStatus]}`}>
                              {STATUS_LABELS[log.fromStatus as OrderStatus]}
                            </span>
                            <span class="text-gray-400">→</span>
                          </>
                        )}
                        {log.toStatus && (
                          <span class={`inline-block px-1.5 py-0.5 rounded text-xs ${STATUS_COLORS[log.toStatus as OrderStatus]}`}>
                            {STATUS_LABELS[log.toStatus as OrderStatus]}
                          </span>
                        )}
                      </div>
                      {log.detail && (
                        <p class="text-xs text-gray-500 mt-1 truncate">{log.detail}</p>
                      )}
                      {log.exceptionReason && (
                        <p class="text-xs text-red-500 mt-1 truncate">异常原因：{log.exceptionReason}</p>
                      )}
                      <p class="text-xs text-gray-400 mt-1">{new Date(log.createdAt).toLocaleString('zh-CN')}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <div class="bg-white rounded-lg p-8 shadow-sm text-center">
            <p class="text-gray-400 text-sm">暂无操作记录</p>
          </div>
        )}
      </section>
    </div>
  );
});
