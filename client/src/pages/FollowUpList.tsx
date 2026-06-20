import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { followUpApi } from '../api';
import type { FollowUpRecord } from '../types';
import { STATUS_MAP, ROLE_MAP } from '../types';
import { useAuth } from '../store/auth';
import dayjs from 'dayjs';

export default function FollowUpList() {
  const { user } = useAuth();
  const [records, setRecords] = useState<FollowUpRecord[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [filters, setFilters] = useState({
    status: '',
    patient_name: '',
  });
  const [pagination, setPagination] = useState({
    total: 0,
    page: 1,
    size: 10,
  });
  const [loading, setLoading] = useState(true);
  const [showBatchModal, setShowBatchModal] = useState(false);
  const [batchAction, setBatchAction] = useState('');
  const [batchRemark, setBatchRemark] = useState('');
  const [batchOverdueReason, setBatchOverdueReason] = useState('');

  const loadRecords = async () => {
    setLoading(true);
    try {
      const response = await followUpApi.getList({
        ...filters,
        handler: user?.role === 'guide_nurse' ? undefined : user?.id,
        page: pagination.page,
        page_size: pagination.size,
      });
      setRecords(response.data);
      setPagination((prev) => ({ ...prev, total: response.total }));
    } catch (err) {
      console.error('Failed to load records', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadRecords();
  }, [filters, pagination.page, user?.id, user?.role]);

  const handleSelectAll = (checked: boolean) => {
    if (checked) {
      setSelectedIds(new Set(records.map((r) => r.id)));
    } else {
      setSelectedIds(new Set());
    }
  };

  const handleSelect = (id: string, checked: boolean) => {
    const newSelected = new Set(selectedIds);
    if (checked) {
      newSelected.add(id);
    } else {
      newSelected.delete(id);
    }
    setSelectedIds(newSelected);
  };

  const handleBatchUpdate = async () => {
    if (selectedIds.size === 0 || !batchAction || !user) return;

    try {
      let status = '';

      if (batchAction === 'accept') {
        status = 'accepted';
      } else if (batchAction === 'complete') {
        status = 'completed';
      } else if (batchAction === 'return') {
        status = 'returned';
      } else if (batchAction === 'submit_review') {
        status = 'reviewing';
      } else if (batchAction === 'mark_overdue') {
        status = 'overdue';
      }

      const versions: Record<string, number> = {};
      records.forEach((r) => {
        if (selectedIds.has(r.id)) {
          versions[r.id] = r.version;
        }
      });

      await followUpApi.batchUpdate({
        ids: Array.from(selectedIds),
        status,
        handler: '',
        handler_name: '',
        remark: batchRemark,
        overdue_reason: batchAction === 'mark_overdue' ? batchOverdueReason : '',
        operator: user.id,
        operator_name: user.name,
        operator_role: user.role,
        versions,
      });

      setSelectedIds(new Set());
      setShowBatchModal(false);
      setBatchAction('');
      setBatchRemark('');
      setBatchOverdueReason('');
      loadRecords();
    } catch (err) {
      console.error('Batch update failed', err);
      alert('批量操作失败');
    }
  };

  const canBatchAccept =
    user?.role === 'general_doctor' &&
    records.some(
      (r) =>
        ['pending', 'evidence_missing', 'returned', 'overdue'].includes(r.status) &&
        selectedIds.has(r.id)
    );
  const canBatchComplete =
    user?.role === 'medical_director' &&
    records.some(
      (r) => ['reviewing', 'overdue'].includes(r.status) && selectedIds.has(r.id)
    );
  const canBatchSubmitReview =
    user?.role === 'general_doctor' &&
    records.some((r) => r.status === 'accepted' && selectedIds.has(r.id));

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h2 className="text-2xl font-bold text-gray-900">随访记录列表</h2>
          <p className="mt-1 text-sm text-gray-500">
            当前身份：{user ? ROLE_MAP[user.role] : ''}
          </p>
        </div>
        <div className="flex items-center space-x-3">
          <button
            onClick={() => setFilters({ status: '', patient_name: '' })}
            className="px-4 py-2 text-sm text-gray-600 hover:text-gray-800"
          >
            重置筛选
          </button>
          {selectedIds.size > 0 && (
            <button
              onClick={() => setShowBatchModal(true)}
              className="px-4 py-2 bg-blue-600 text-white rounded-md text-sm hover:bg-blue-700"
            >
              批量操作 ({selectedIds.size})
            </button>
          )}
        </div>
      </div>

      <div className="bg-white rounded-lg shadow p-4">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              状态筛选
            </label>
            <select
              value={filters.status}
              onChange={(e) =>
                setFilters((prev) => ({ ...prev, status: e.target.value }))
              }
              className="w-full rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500 px-3 py-2 border"
            >
              <option value="">全部状态</option>
              {Object.entries(STATUS_MAP).map(([key, val]) => (
                <option key={key} value={key}>
                  {val.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              患者姓名
            </label>
            <input
              type="text"
              value={filters.patient_name}
              onChange={(e) =>
                setFilters((prev) => ({ ...prev, patient_name: e.target.value }))
              }
              onKeyDown={(e) => e.key === 'Enter' && loadRecords()}
              placeholder="输入患者姓名搜索"
              className="w-full rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500 px-3 py-2 border"
            />
          </div>
          <div className="flex items-end">
            <button
              onClick={loadRecords}
              className="w-full px-4 py-2 bg-gray-100 text-gray-700 rounded-md text-sm hover:bg-gray-200"
            >
              搜索
            </button>
          </div>
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center py-12">
          <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-blue-600"></div>
        </div>
      ) : (
        <div className="bg-white rounded-lg shadow overflow-hidden">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-4 py-3 text-left">
                  <input
                    type="checkbox"
                    checked={selectedIds.size === records.length && records.length > 0}
                    onChange={(e) => handleSelectAll(e.target.checked)}
                    className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                  />
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  患者信息
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  诊断
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  状态
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  当前处理人
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  创建时间
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  版本
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  操作
                </th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {records.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-12 text-center text-gray-500">
                    暂无数据
                  </td>
                </tr>
              ) : (
                records.map((record) => (
                  <tr key={record.id} className="hover:bg-gray-50">
                    <td className="px-4 py-4">
                      <input
                        type="checkbox"
                        checked={selectedIds.has(record.id)}
                        onChange={(e) => handleSelect(record.id, e.target.checked)}
                        className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                      />
                    </td>
                    <td className="px-4 py-4">
                      <div className="font-medium text-gray-900">
                        {record.patient_name}
                      </div>
                      <div className="text-sm text-gray-500">
                        {record.patient_phone}
                      </div>
                    </td>
                    <td className="px-4 py-4 text-sm text-gray-900">
                      {record.diagnosis}
                      <div className="text-xs text-gray-500 mt-1">
                        主治：{record.doctor_name}
                      </div>
                    </td>
                    <td className="px-4 py-4">
                      <div className="flex flex-wrap gap-1">
                        <span
                          className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                            STATUS_MAP[record.status]?.color ||
                            'bg-gray-100 text-gray-800'
                          }`}
                        >
                          {STATUS_MAP[record.status]?.label || record.status}
                        </span>
                        {record.evidence_missing && (
                          <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-red-100 text-red-800">
                            缺证据
                          </span>
                        )}
                        {record.is_overdue && (
                          <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-red-100 text-red-800">
                            已逾期
                          </span>
                        )}
                      </div>
                      {record.overdue_reason && (
                        <div className={record.status === 'overdue' ? "mt-1 text-xs text-red-600" : "mt-1 text-xs text-red-500"}>
                          {record.status === 'overdue' ? "[已逾期] " : "[历史逾期] "}{record.overdue_reason}
                        </div>
                      )}
                      {!record.overdue_reason && record.is_overdue && (
                        <div className="mt-1 text-xs text-red-600">
                          已逾期，请优先处理
                        </div>
                      )}
                      {record.evidence_reason && (
                        <div className={record.status === 'evidence_missing' ? "mt-1 text-xs text-red-600" : "mt-1 text-xs text-amber-700"}>
                          {record.status === 'evidence_missing' ? "[缺证据] " : "[历史缺料] "}{record.evidence_reason}
                        </div>
                      )}
                      {record.reject_reason && (
                        <div className={record.status === 'returned' ? "mt-1 text-xs text-orange-700" : "mt-1 text-xs text-orange-600"}>
                          {record.status === 'returned' ? "[已退回] " : "[历史退回] "}{record.reject_reason}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-4 text-sm text-gray-900">
                      {record.current_handler_name}
                    </td>
                    <td className="px-4 py-4 text-sm text-gray-500">
                      {dayjs(record.created_at).format('YYYY-MM-DD HH:mm')}
                    </td>
                    <td className="px-4 py-4 text-sm text-gray-500">
                      v{record.version}
                    </td>
                    <td className="px-4 py-4 text-sm">
                      <Link
                        to={`/followup/${record.id}`}
                        className="text-blue-600 hover:text-blue-800"
                      >
                        查看详情
                      </Link>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>

          {pagination.total > pagination.size && (
            <div className="px-4 py-3 border-t border-gray-200 flex justify-between items-center">
              <div className="text-sm text-gray-500">
                共 {pagination.total} 条记录
              </div>
              <div className="flex space-x-2">
                <button
                  onClick={() =>
                    setPagination((prev) => ({ ...prev, page: prev.page - 1 }))
                  }
                  disabled={pagination.page === 1}
                  className="px-3 py-1 border border-gray-300 rounded text-sm disabled:opacity-50"
                >
                  上一页
                </button>
                <span className="px-3 py-1 text-sm text-gray-600">
                  {pagination.page}
                </span>
                <button
                  onClick={() =>
                    setPagination((prev) => ({ ...prev, page: prev.page + 1 }))
                  }
                  disabled={
                    pagination.page * pagination.size >= pagination.total
                  }
                  className="px-3 py-1 border border-gray-300 rounded text-sm disabled:opacity-50"
                >
                  下一页
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {showBatchModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 w-full max-w-md">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">批量操作</h3>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  选择操作
                </label>
                <select
                  value={batchAction}
                  onChange={(e) => setBatchAction(e.target.value)}
                  className="w-full rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500 px-3 py-2 border"
                >
                  <option value="">请选择操作</option>
                  {canBatchAccept && (
                    <option value="accept">接单处理</option>
                  )}
                  {canBatchSubmitReview && (
                    <option value="submit_review">批量提交主任验收</option>
                  )}
                  {canBatchComplete && (
                    <option value="complete">批量验收通过</option>
                  )}
                  {user?.role === 'general_doctor' && (
                    <option value="return">退回导诊</option>
                  )}
                  {user?.role === 'medical_director' && (
                    <option value="return">退回医生处理</option>
                  )}
                  {user?.role === 'general_doctor' && (
                    <option value="mark_overdue">批量标记逾期</option>
                  )}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  备注
                </label>
                <textarea
                  value={batchRemark}
                  onChange={(e) => setBatchRemark(e.target.value)}
                  rows={3}
                  className="w-full rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500 px-3 py-2 border"
                  placeholder="请输入备注信息"
                />
              </div>
              {batchAction === 'mark_overdue' && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    逾期原因说明（必填）
                  </label>
                  <textarea
                    value={batchOverdueReason}
                    onChange={(e) => setBatchOverdueReason(e.target.value)}
                    rows={3}
                    className="w-full rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500 px-3 py-2 border"
                    placeholder="请详细说明逾期原因，如患者未到诊、无法联系等"
                  />
                </div>
              )}
            </div>
            <div className="mt-6 flex justify-end space-x-3">
              <button
                onClick={() => setShowBatchModal(false)}
                className="px-4 py-2 text-sm text-gray-600 hover:text-gray-800"
              >
                取消
              </button>
              <button
                onClick={handleBatchUpdate}
                disabled={!batchAction}
                className="px-4 py-2 bg-blue-600 text-white rounded-md text-sm hover:bg-blue-700 disabled:opacity-50"
              >
                确认
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
