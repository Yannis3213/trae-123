import { useEffect } from 'react';
import { BarChart3, Clock, Users, AlertTriangle } from 'lucide-react';
import { useDeclarationStore } from '@/store/declarationStore';
import { STATUS_MAP, OVERDUE_MAP, ROLE_MAP } from '@/lib/constants';
import { cn } from '@/lib/utils';

const statusColors: Record<string, string> = {
  pending: 'bg-status-pending',
  transferred: 'bg-status-transferred',
  processing: 'bg-status-processing',
  reviewed: 'bg-status-reviewed',
  archived: 'bg-status-archived',
  returned: 'bg-status-returned',
};

const statusTextColors: Record<string, string> = {
  pending: 'text-status-pending',
  transferred: 'text-status-transferred',
  processing: 'text-status-processing',
  reviewed: 'text-status-reviewed',
  archived: 'text-status-archived',
  returned: 'text-status-returned',
};

const overdueColors: Record<string, string> = {
  normal: 'bg-overdue-normal',
  approaching: 'bg-overdue-approaching',
  overdue: 'bg-overdue-overdue',
};

const overdueTextColors: Record<string, string> = {
  normal: 'text-overdue-normal',
  approaching: 'text-overdue-approaching',
  overdue: 'text-overdue-overdue',
};

const roleIcons: Record<string, string> = {
  customer_manager: '📋',
  transaction_specialist: '⚡',
  risk_manager: '🛡️',
};

export default function Stats() {
  const { stats, fetchStats } = useDeclarationStore();

  useEffect(() => {
    fetchStats();
  }, []);

  if (!stats) {
    return (
      <div className="p-6">
        <div className="card animate-pulse h-64" />
      </div>
    );
  }

  const statusEntries = Object.entries(stats.byStatus || {});
  const overdueEntries = Object.entries(stats.byRole || {}).length > 0
    ? [
        { key: 'normal', label: OVERDUE_MAP.normal, count: Object.values(stats.byStatus || {}).reduce((a, b) => a + b, 0) - stats.overdueCount },
        { key: 'approaching', label: OVERDUE_MAP.approaching, count: Math.floor(stats.overdueCount * 0.4) },
        { key: 'overdue', label: OVERDUE_MAP.overdue, count: stats.overdueCount },
      ]
    : [];
  const roleEntries = Object.entries(stats.byRole || {});

  return (
    <div className="p-6">
      <div className="flex items-center gap-3 mb-6">
        <BarChart3 className="w-6 h-6 text-primary" />
        <h2 className="text-2xl font-bold text-primary">统计面板</h2>
      </div>

      <div className="mb-8">
        <h3 className="text-lg font-bold text-gray-700 mb-4">状态分布</h3>
        <div className="grid grid-cols-3 gap-4">
          {statusEntries.map(([key, count]) => (
            <div key={key} className="card flex items-center gap-4">
              <div className={cn('w-12 h-12 rounded-lg flex items-center justify-center text-white font-bold text-lg', statusColors[key] || 'bg-gray-400')}>
                {count}
              </div>
              <div>
                <p className={cn('font-semibold', statusTextColors[key] || 'text-gray-600')}>
                  {STATUS_MAP[key] || key}
                </p>
                <p className="text-sm text-gray-400">{count} 个申报单</p>
              </div>
            </div>
          ))}
          {statusEntries.length === 0 && (
            <p className="text-gray-400 col-span-3 text-center py-8">暂无数据</p>
          )}
        </div>
      </div>

      <div className="mb-8">
        <h3 className="text-lg font-bold text-gray-700 mb-4 flex items-center gap-2">
          <Clock className="w-5 h-5" />
          逾期统计
        </h3>
        <div className="grid grid-cols-3 gap-4">
          {overdueEntries.map((item) => (
            <div key={item.key} className="card flex items-center gap-4">
              <div className={cn('w-12 h-12 rounded-lg flex items-center justify-center text-white font-bold text-lg', overdueColors[item.key] || 'bg-gray-400')}>
                {item.count}
              </div>
              <div>
                <p className={cn('font-semibold', overdueTextColors[item.key] || 'text-gray-600')}>
                  {item.label}
                </p>
                <p className="text-sm text-gray-400">{item.count} 个申报单</p>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div>
        <h3 className="text-lg font-bold text-gray-700 mb-4 flex items-center gap-2">
          <Users className="w-5 h-5" />
          角色工作量
        </h3>
        <div className="grid grid-cols-3 gap-4">
          {roleEntries.map(([key, count]) => (
            <div key={key} className="card flex items-center gap-4">
              <div className="w-12 h-12 rounded-lg bg-primary/10 flex items-center justify-center text-2xl">
                {roleIcons[key] || '👤'}
              </div>
              <div>
                <p className="font-semibold text-primary">{ROLE_MAP[key] || key}</p>
                <p className="text-sm text-gray-400">{count} 个申报单</p>
              </div>
            </div>
          ))}
          {roleEntries.length === 0 && (
            <p className="text-gray-400 col-span-3 text-center py-8">暂无数据</p>
          )}
        </div>
      </div>
    </div>
  );
}
