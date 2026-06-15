import { useState } from 'preact/hooks';
import useStore from '../store';

export default function AlertBar() {
  const { alerts, alertsByRole, setFilter, fetchApplications, currentUser } = useStore();
  const [activeTab, setActiveTab] = useState('all');

  const currentRole = currentUser?.role || 'manager';

  const items = [
    { key: '', label: '全部', color: 'bg-gray-500', hoverColor: 'hover:bg-gray-600' },
    { key: 'normal', label: '正常', count: alerts.normal || 0, color: 'bg-[#38a169]', hoverColor: 'hover:bg-[#2f855a]' },
    { key: 'warning', label: '临期/异常', count: alerts.warning || 0, color: 'bg-[#d69e2e]', hoverColor: 'hover:bg-[#b7791f]' },
    { key: 'overdue', label: '逾期', count: alerts.overdue || 0, color: 'bg-[#e53e3e]', hoverColor: 'hover:bg-[#c53030]' },
  ];

  const roleItems = [
    { key: 'all', label: '全部角色' },
    { key: 'manager', label: '客户经理' },
    { key: 'supervisor', label: '运营主管' },
    { key: 'president', label: '支行行长' },
  ];

  const handleClick = (key) => {
    setFilter('alertType', key);
    fetchApplications();
  };

  const getCountsForRole = (role) => {
    if (role === 'all') return alerts;
    return alertsByRole?.[role] || { normal: 0, warning: 0, overdue: 0 };
  };

  const currentCounts = getCountsForRole(activeTab);

  return (
    <div className="bg-white border-b border-gray-200 px-6 py-2.5">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <span className="text-sm font-medium text-gray-600">到期预警：</span>
          <div className="flex gap-3">
            {items.map((item) => {
              const count = item.key ? currentCounts[item.key] : null;
              const isActive = item.key === useStore.getState().filters.alertType;
              return (
                <button
                  key={item.key}
                  onClick={() => handleClick(item.key)}
                  className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-white text-sm font-medium transition-colors cursor-pointer ${item.color} ${item.hoverColor} ${isActive ? 'ring-2 ring-offset-1 ring-[#1a365d]' : ''}`}
                >
                  <span>{item.label}</span>
                  {count !== undefined && count !== null && (
                    <span className="bg-white bg-opacity-30 px-2 py-0.5 rounded-full text-xs">
                      {count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs text-gray-500">按责任人节点：</span>
          <div className="flex gap-1">
            {roleItems.map((r) => (
              <button
                key={r.key}
                onClick={() => setActiveTab(r.key)}
                className={`px-3 py-1 text-xs rounded-md transition-colors ${
                  activeTab === r.key
                    ? 'bg-[#1a365d] text-white'
                    : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                }`}
              >
                {r.label}
                {r.key !== 'all' && (
                  <span className="ml-1">
                    ({(alertsByRole?.[r.key]?.normal || 0) + (alertsByRole?.[r.key]?.warning || 0) + (alertsByRole?.[r.key]?.overdue || 0)})
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
