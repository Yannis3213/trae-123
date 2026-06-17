import { AlertTriangle, Clock, User, ChevronRight } from 'lucide-react';
import { MonthlyBoardItem, STATUS_LABELS, WarningLevel } from '../types';
import { useApplicationStore } from '../store/applicationStore';
import { useNavigate } from 'react-router-dom';

export function MonthlyBoard() {
  const { monthlyBoard } = useApplicationStore();
  const navigate = useNavigate();

  const warningStyles: Record<WarningLevel, string> = {
    normal: 'border-l-gray-300 bg-white',
    warning: 'border-l-yellow-400 bg-yellow-50',
    danger: 'border-l-red-500 bg-red-50',
  };

  const warningIcons: Record<WarningLevel, React.ReactNode> = {
    normal: null,
    warning: <AlertTriangle className="w-4 h-4 text-yellow-600" />,
    danger: <AlertTriangle className="w-4 h-4 text-red-600" />,
  };

  if (monthlyBoard.length === 0) {
    return (
      <div className="bg-white rounded-lg border border-gray-200 p-6 text-center text-gray-500">
        暂无月底队列数据
      </div>
    );
  }

  return (
    <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
      <div className="px-4 py-3 bg-gray-50 border-b border-gray-200">
        <h3 className="font-semibold text-gray-900">月底队列看板</h3>
        <p className="text-xs text-gray-500 mt-1">
          责任人 · 截止时间 · 预警等级 · 状态
        </p>
      </div>
      <div className="divide-y divide-gray-100 max-h-96 overflow-y-auto">
        {monthlyBoard.map((item) => (
          <div
            key={item.applicationId}
            className={`flex items-center justify-between px-4 py-3 border-l-4 cursor-pointer hover:bg-gray-50 transition-colors ${warningStyles[item.warningLevel]}`}
            onClick={() => navigate(`/applications/${item.applicationId}`)}
          >
            <div className="flex items-center gap-3">
              {warningIcons[item.warningLevel]}
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-medium text-gray-900">{item.customerName}</span>
                  <span className="text-gray-400">-</span>
                  <span className="text-gray-600 text-sm">{item.carModel}</span>
                </div>
                <div className="flex items-center gap-3 mt-1 text-xs text-gray-500">
                  <span className="flex items-center gap-1">
                    <User className="w-3 h-3" />
                    {item.responsiblePerson}
                  </span>
                  <span className="flex items-center gap-1">
                    <Clock className="w-3 h-3" />
                    截止: {item.deadline}
                  </span>
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span
                className={`px-2 py-0.5 rounded text-xs font-medium ${
                  item.status === 'synced'
                    ? 'bg-green-100 text-green-700'
                    : item.status === 'review_passed'
                    ? 'bg-blue-100 text-blue-700'
                    : 'bg-yellow-100 text-yellow-700'
                }`}
              >
                {STATUS_LABELS[item.status]}
              </span>
              <ChevronRight className="w-4 h-4 text-gray-400" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
