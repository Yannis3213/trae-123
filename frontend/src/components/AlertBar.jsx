import useStore from '../store';

export default function AlertBar() {
  const { alerts, setFilter, fetchApplications } = useStore();

  const items = [
    { key: '', label: '全部', color: 'bg-gray-500', hoverColor: 'hover:bg-gray-600' },
    { key: 'normal', label: '正常', count: alerts.normal || 0, color: 'bg-[#38a169]', hoverColor: 'hover:bg-[#2f855a]' },
    { key: 'warning', label: '临期/异常', count: alerts.warning || 0, color: 'bg-[#d69e2e]', hoverColor: 'hover:bg-[#b7791f]' },
    { key: 'overdue', label: '逾期', count: alerts.overdue || 0, color: 'bg-[#e53e3e]', hoverColor: 'hover:bg-[#c53030]' },
  ];

  const handleClick = (key) => {
    setFilter('alertType', key);
    fetchApplications();
  };

  return (
    <div className="bg-white border-b border-gray-200 px-6 py-2.5 flex items-center gap-4">
      <span className="text-sm font-medium text-gray-600">到期预警：</span>
      <div className="flex gap-3">
        {items.map((item) => (
          <button
            key={item.key}
            onClick={() => handleClick(item.key)}
            className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-white text-sm font-medium ${item.color} ${item.hoverColor} transition-colors cursor-pointer`}
          >
            <span>{item.label}</span>
            {item.count !== undefined && (
              <span className="bg-white bg-opacity-30 px-2 py-0.5 rounded-full text-xs">
                {item.count}
              </span>
            )}
          </button>
        ))}
      </div>
    </div>
  );
}
