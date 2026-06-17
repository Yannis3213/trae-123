import { LogOut, AlertTriangle, Clock, User } from 'lucide-react';
import { useAuthStore } from '../store/authStore';
import { useApplicationStore } from '../store/applicationStore';
import { ROLE_LABELS, STATUS_LABELS } from '../types';

export function Header() {
  const { user, logout } = useAuthStore();
  const { monthlyBoard } = useApplicationStore();

  const urgentItems = monthlyBoard.filter((item) => item.warningLevel === 'danger' && item.status !== 'synced');

  return (
    <header className="bg-primary-900 text-white shadow-lg">
      <div className="px-6 py-4">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="font-display text-2xl font-bold tracking-wide">
              汽车4S店-月底集中处理试驾申请系统
            </h1>
            <p className="text-primary-300 text-sm mt-1">
              规范化试驾申请审批流程 · 明确岗位职责 · 提高月底处理效率
            </p>
          </div>

          <div className="flex items-center gap-4">
            {user && (
              <div className="flex items-center gap-3 bg-primary-800 px-4 py-2 rounded-lg">
                <div className="w-8 h-8 bg-primary-700 rounded-full flex items-center justify-center">
                  <User className="w-4 h-4" />
                </div>
                <div className="text-right">
                  <p className="text-sm font-medium">{user.name}</p>
                  <p className="text-xs text-primary-300">{ROLE_LABELS[user.role]}</p>
                </div>
              </div>
            )}
            <button
              onClick={logout}
              className="p-2 hover:bg-primary-800 rounded-lg transition-colors"
              title="退出登录"
            >
              <LogOut className="w-5 h-5" />
            </button>
          </div>
        </div>
      </div>

      {urgentItems.length > 0 && (
        <div className="bg-accent-500 px-6 py-2">
          <div className="flex items-center gap-4 overflow-x-auto">
            <div className="flex items-center gap-2 text-white font-medium whitespace-nowrap">
              <AlertTriangle className="w-4 h-4" />
              月底预警 ({urgentItems.length}项):
            </div>
            <div className="flex items-center gap-3">
              {urgentItems.slice(0, 5).map((item) => (
                <div
                  key={item.applicationId}
                  className="flex items-center gap-2 bg-accent-600 px-3 py-1 rounded text-xs whitespace-nowrap"
                >
                  <span className="font-medium">{item.customerName}</span>
                  <span className="text-accent-200">-</span>
                  <span>{item.carModel}</span>
                  <span className="text-accent-200">|</span>
                  <span className="flex items-center gap-1">
                    <Clock className="w-3 h-3" />
                    {item.deadline}
                  </span>
                  <span className="text-accent-200">|</span>
                  <span className="bg-white/20 px-1.5 py-0.5 rounded">
                    {STATUS_LABELS[item.status]}
                  </span>
                </div>
              ))}
              {urgentItems.length > 5 && (
                <span className="text-white text-xs">
                  还有 {urgentItems.length - 5} 项...
                </span>
              )}
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
