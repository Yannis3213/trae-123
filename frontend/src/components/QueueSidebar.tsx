import { UserPlus, Wrench, UserCheck, ClipboardList } from 'lucide-react';
import { useApplicationStore } from '../store/applicationStore';
import { ROLE_LABELS, UserRole } from '../types';
import { useAuthStore } from '../store/authStore';

interface QueueSidebarProps {
  activeQueue: string | null;
  onQueueChange: (queue: string | null) => void;
}

export function QueueSidebar({ activeQueue, onQueueChange }: QueueSidebarProps) {
  const { queueStats } = useApplicationStore();
  const { user, switchRole } = useAuthStore();

  const queues = [
    { id: 'advisor', label: '服务顾问建单', icon: UserPlus, role: 'advisor' as UserRole, count: queueStats?.advisor || 0 },
    { id: 'technician', label: '维修技师推进', icon: Wrench, role: 'technician' as UserRole, count: queueStats?.technician || 0 },
    { id: 'manager', label: '售后经理复核', icon: UserCheck, role: 'manager' as UserRole, count: queueStats?.manager || 0 },
  ];

  return (
    <div className="w-64 bg-white border-r border-gray-200 p-4 flex flex-col">
      <div className="flex items-center gap-2 mb-6">
        <ClipboardList className="w-6 h-6 text-primary-700" />
        <h2 className="font-display text-lg font-bold text-primary-900">职责队列</h2>
      </div>

      <div className="space-y-2">
        {queues.map((queue) => (
          <button
            key={queue.id}
            onClick={() => {
              onQueueChange(activeQueue === queue.id ? null : queue.id);
              if (user && user.role !== queue.role) {
                switchRole(queue.role);
              }
            }}
            className={`w-full flex items-center justify-between p-3 rounded-lg transition-all duration-200 ${
              activeQueue === queue.id
                ? 'bg-primary-100 text-primary-900 border border-primary-300'
                : 'hover:bg-gray-100 text-gray-700 border border-transparent'
            }`}
          >
            <div className="flex items-center gap-3">
              <queue.icon className="w-5 h-5" />
              <span className="text-sm font-medium">{queue.label}</span>
            </div>
            <span
              className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                queue.count > 0
                  ? 'bg-accent-500 text-white'
                  : 'bg-gray-200 text-gray-600'
              }`}
            >
              {queue.count}
            </span>
          </button>
        ))}
      </div>

      {user && (
        <div className="mt-auto pt-4 border-t border-gray-200">
          <p className="text-xs text-gray-500 mb-2">当前身份</p>
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 bg-primary-100 rounded-full flex items-center justify-center">
              <span className="text-primary-700 font-medium text-sm">
                {user.name.charAt(0)}
              </span>
            </div>
            <div>
              <p className="text-sm font-medium text-gray-900">{user.name}</p>
              <p className="text-xs text-gray-500">{ROLE_LABELS[user.role]}</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
