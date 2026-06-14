import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Clock, AlertTriangle, AlertCircle, ArrowRight } from 'lucide-react';
import useStore from '../store/useStore';
import type { WarningItem } from '../../shared/types';

function formatRemaining(hours: number) {
  const d = Math.floor(Math.abs(hours) / 24);
  const h = Math.floor(Math.abs(hours) % 24);
  if (hours < 0) return `逾期 ${d}天${h}小时`;
  return `剩余 ${d}天${h}小时`;
}

function WarningColumn({
  title,
  items,
  headerBg,
  headerText,
  icon: Icon,
}: {
  title: string;
  items: WarningItem[];
  headerBg: string;
  headerText: string;
  icon: React.ElementType;
}) {
  return (
    <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
      <div className={`${headerBg} px-4 py-3 flex items-center gap-2`}>
        <Icon size={18} className={headerText} />
        <h3 className={`font-semibold ${headerText}`}>{title}</h3>
        <span className={`text-xs ${headerText} opacity-80 ml-auto`}>{items.length} 条</span>
      </div>
      <div className="divide-y divide-gray-100 max-h-[calc(100vh-250px)] overflow-y-auto">
        {items.length === 0 ? (
          <div className="px-4 py-8 text-center text-gray-400 text-sm">暂无记录</div>
        ) : (
          items.map((item) => (
            <Link
              key={item.recordId}
              to={`/records/${item.recordId}`}
              className="block px-4 py-3 hover:bg-gray-50 transition-colors"
            >
              <div className="flex items-center justify-between mb-1">
                <span className="text-sm font-medium text-gray-800">{item.recordNo}</span>
                <ArrowRight size={14} className="text-gray-400" />
              </div>
              <div className="text-sm text-gray-600">{item.productName}</div>
              <div className="flex items-center justify-between mt-1.5">
                <span className="text-xs text-gray-400">处理人：{item.currentHandler}</span>
                <span className={`text-xs font-medium ${
                  item.remainingHours < 0
                    ? 'text-red-600'
                    : item.remainingHours < 48
                    ? 'text-warning-600'
                    : 'text-green-600'
                }`}>
                  {formatRemaining(item.remainingHours)}
                </span>
              </div>
            </Link>
          ))
        )}
      </div>
    </div>
  );
}

export default function WarningPage() {
  const { warnings, myWarnings, refreshAll, loading } = useStore();
  const [warningQueue, setWarningQueue] = useState<'all' | 'mine'>('all');

  useEffect(() => {
    refreshAll();
  }, []);

  const currentWarnings = warningQueue === 'mine' ? myWarnings : warnings;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold text-gray-800">到期预警</h2>
        <div className="inline-flex bg-white rounded-lg border border-gray-200 overflow-hidden">
          <button
            onClick={() => setWarningQueue('all')}
            className={`px-4 py-2 text-sm transition-colors ${
              warningQueue === 'all'
                ? 'bg-primary-600 text-white'
                : 'text-gray-600 hover:bg-gray-100'
            }`}
          >
            全部预警
          </button>
          <button
            onClick={() => setWarningQueue('mine')}
            className={`px-4 py-2 text-sm transition-colors border-l border-gray-200 ${
              warningQueue === 'mine'
                ? 'bg-primary-600 text-white'
                : 'text-gray-600 hover:bg-gray-100'
            }`}
          >
            我的预警
          </button>
        </div>
      </div>

      {loading && !currentWarnings ? (
        <div className="flex items-center justify-center py-20 text-gray-400">加载中...</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          <WarningColumn
            title="正常"
            items={currentWarnings?.normal || []}
            headerBg="bg-green-50"
            headerText="text-green-700"
            icon={Clock}
          />
          <WarningColumn
            title="临期"
            items={currentWarnings?.nearExpiry || []}
            headerBg="bg-amber-50"
            headerText="text-amber-700"
            icon={AlertTriangle}
          />
          <WarningColumn
            title="逾期"
            items={currentWarnings?.overdue || []}
            headerBg="bg-red-50"
            headerText="text-red-700"
            icon={AlertCircle}
          />
        </div>
      )}
    </div>
  );
}
