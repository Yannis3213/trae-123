import { useState } from 'preact/hooks';
import { route } from 'preact-router';
import useStore from '../store';

const STATUS_MAP = {
  pending_review: { label: '待确认', color: 'bg-blue-100 text-blue-800' },
  credit_checking: { label: '征信核查中', color: 'bg-purple-100 text-purple-800' },
  abnormal: { label: '异常', color: 'bg-red-100 text-red-800' },
  reviewed: { label: '已复查', color: 'bg-green-100 text-green-800' },
  returned: { label: '退回补正', color: 'bg-orange-100 text-orange-800' },
  pending_confirm: { label: '待确认放款', color: 'bg-teal-100 text-teal-800' },
  disbursed: { label: '已放款', color: 'bg-emerald-100 text-emerald-800' },
};

function getDueDateColor(dateStr, status) {
  if (!dateStr) return 'text-gray-500';
  if (status === 'disbursed') return 'text-gray-400';
  const due = new Date(dateStr);
  const now = new Date();
  const diff = (due - now) / (1000 * 60 * 60 * 24);
  if (diff < 0) return 'text-[#e53e3e] font-semibold';
  if (diff <= 3) return 'text-[#d69e2e] font-semibold';
  return 'text-[#38a169]';
}

function getAlertBadge(alertType) {
  if (alertType === 'overdue') return <span className="ml-1 px-1.5 py-0.5 bg-red-500 text-white text-[10px] rounded">逾期</span>;
  if (alertType === 'warning') return <span className="ml-1 px-1.5 py-0.5 bg-yellow-500 text-white text-[10px] rounded">临期</span>;
  return null;
}

export default function ApplicationList() {
  const { applications, filters, setFilter, batchUpdate, fetchApplications, currentUser, setShowCreateModal } = useStore();
  const [selected, setSelected] = useState([]);
  const [loading, setLoading] = useState(false);

  const role = currentUser?.role || 'manager';
  const visibleApps = role === 'manager'
    ? applications
    : applications.filter((a) => a.current_role === role || a.status === 'disbursed');

  const toggleSelect = (id) => {
    setSelected((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const toggleAll = () => {
    if (selected.length === visibleApps.length) {
      setSelected([]);
    } else {
      setSelected(visibleApps.map((a) => a.id));
    }
  };

  const handleBatch = async (targetStatus) => {
    if (selected.length === 0) return;
    setLoading(true);
    try {
      await batchUpdate(selected, targetStatus);
      setSelected([]);
    } catch (e) {
      console.error(e);
    }
    setLoading(false);
  };

  const getBatchAction = () => {
    if (role === 'supervisor') return { label: '批量审核通过', status: 'credit_checking' };
    if (role === 'president') return { label: '批量确认放款', status: 'disbursed' };
    return null;
  };

  const batchAction = getBatchAction();

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center justify-between mb-3 px-1">
        <div className="flex items-center gap-3">
          <select
            value={filters.status}
            onChange={(e) => {
              setFilter('status', e.target.value);
              fetchApplications();
            }}
            className="border border-gray-300 rounded-lg px-3 py-1.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#1a365d]"
          >
            <option value="">全部状态</option>
            {Object.entries(STATUS_MAP).map(([key, val]) => (
              <option key={key} value={key}>
                {val.label}
              </option>
            ))}
          </select>
          {role === 'manager' && (
            <button
              onClick={() => setShowCreateModal(true)}
              className="px-3 py-1.5 bg-[#d69e2e] text-white text-sm rounded-lg hover:bg-[#b7791f] transition-colors font-medium"
            >
              + 新建进件
            </button>
          )}
        </div>
        <div className="flex items-center gap-2">
          {selected.length > 0 && batchAction && (
            <>
              <span className="text-sm text-gray-500">已选 {selected.length} 项</span>
              <button
                onClick={() => handleBatch(batchAction.status)}
                disabled={loading}
                className="px-3 py-1.5 bg-[#1a365d] text-white text-sm rounded-lg hover:bg-[#2a4a7f] transition-colors disabled:opacity-50"
              >
                {batchAction.label}
              </button>
            </>
          )}
        </div>
      </div>

      <div className="flex-1 overflow-auto bg-white rounded-lg border border-gray-200">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 sticky top-0 z-10">
            <tr className="border-b border-gray-200">
              <th className="w-10 px-3 py-3 text-center">
                <input
                  type="checkbox"
                  checked={selected.length === visibleApps.length && visibleApps.length > 0}
                  onChange={toggleAll}
                  className="w-4 h-4 rounded border-gray-300"
                />
              </th>
              <th className="px-3 py-3 text-left font-medium text-gray-600">申请人</th>
              <th className="px-3 py-3 text-left font-medium text-gray-600">金额</th>
              <th className="px-3 py-3 text-left font-medium text-gray-600">用途</th>
              <th className="px-3 py-3 text-left font-medium text-gray-600">状态</th>
              <th className="px-3 py-3 text-left font-medium text-gray-600">当前处理人</th>
              <th className="px-3 py-3 text-left font-medium text-gray-600">到期日</th>
              <th className="px-3 py-3 text-center font-medium text-gray-600">操作</th>
            </tr>
          </thead>
          <tbody>
            {visibleApps.map((app) => {
              const statusInfo = STATUS_MAP[app.status] || { label: app.status, color: 'bg-gray-100 text-gray-800' };
              return (
                <tr
                  key={app.id}
                  className={`border-b border-gray-100 hover:bg-blue-50 cursor-pointer transition-colors ${app.status === 'abnormal' ? 'bg-red-50' : ''}`}
                  style={{ height: '52px' }}
                  onClick={() => route(`/detail/${app.id}`)}
                >
                  <td className="px-3 text-center" onClick={(e) => e.stopPropagation()}>
                    <input
                      type="checkbox"
                      checked={selected.includes(app.id)}
                      onChange={() => toggleSelect(app.id)}
                      className="w-4 h-4 rounded border-gray-300"
                    />
                  </td>
                  <td className="px-3 font-medium text-gray-900">
                    {app.applicant_name}
                    {getAlertBadge(app.alert_type)}
                  </td>
                  <td className="px-3 text-gray-700">¥{Number(app.loan_amount).toLocaleString()}</td>
                  <td className="px-3 text-gray-600">{app.loan_purpose}</td>
                  <td className="px-3">
                    <span className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-medium ${statusInfo.color}`}>
                      {statusInfo.label}
                    </span>
                    {app.abnormal_reason && (
                      <span className="ml-1 text-[10px] text-[#e53e3e]" title={app.abnormal_reason}>
                        ⚠
                      </span>
                    )}
                  </td>
                  <td className="px-3 text-gray-600">{app.current_handler || '-'}</td>
                  <td className={`px-3 ${getDueDateColor(app.due_date, app.status)}`}>
                    {app.due_date || '-'}
                  </td>
                  <td className="px-3 text-center" onClick={(e) => e.stopPropagation()}>
                    <button
                      onClick={() => route(`/detail/${app.id}`)}
                      className="text-[#1a365d] hover:text-[#2a4a7f] text-sm font-medium"
                    >
                      处理
                    </button>
                  </td>
                </tr>
              );
            })}
            {visibleApps.length === 0 && (
              <tr>
                <td colSpan="8" className="text-center py-12 text-gray-400">
                  暂无申请数据
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
