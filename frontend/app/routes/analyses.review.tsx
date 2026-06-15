import { useState, useEffect } from 'react';
import { Link, useNavigate } from '@remix-run/react';
import Layout from '~/components/Layout';
import { useAuth } from '~/context/auth';
import { api } from '~/utils/api';
import {
  PowerGenerationAnalysis,
  WARNING_STATUS,
  WARNING_COLORS,
  BatchResult,
} from '~/types';

export default function ReviewPage() {
  const navigate = useNavigate();
  const { currentUser } = useAuth();
  const [analyses, setAnalyses] = useState<PowerGenerationAnalysis[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [batchLoading, setBatchLoading] = useState(false);
  const [showBatchResult, setShowBatchResult] = useState(false);
  const [batchResults, setBatchResults] = useState<BatchResult[]>([]);
  const [showReturnModal, setShowReturnModal] = useState(false);
  const [returnOpinion, setReturnOpinion] = useState('');
  const [stats, setStats] = useState<any>(null);
  const [activeTab, setActiveTab] = useState('pending');

  const loadData = async () => {
    if (!currentUser || currentUser.role !== 'manager') return;
    setLoading(true);
    setError('');
    try {
      const filters =
        activeTab === 'pending'
          ? { current_node: 'review', status: '待审核' }
          : activeTab === 'approved'
          ? { status: '审核通过' }
          : { status: '已同步' };

      const [listRes, statsRes] = await Promise.all([
        api.getAnalyses(filters),
        api.getAnalysisStats(),
      ]);
      setAnalyses((listRes as any).analyses || []);
      setStats(statsRes);
    } catch (err: any) {
      if (err.status === 401) {
        navigate('/');
      } else {
        setError(err.message || '加载数据失败');
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (currentUser) {
      loadData();
    }
  }, [currentUser, activeTab]);

  const handleToggleSelect = (id: number) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]
    );
  };

  const handleSelectAll = () => {
    if (selectedIds.length === analyses.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(analyses.map((a) => a.id));
    }
  };

  const handleBatchApprove = async () => {
    if (selectedIds.length === 0) {
      setError('请选择要处理的单据');
      return;
    }
    setBatchLoading(true);
    setError('');
    try {
      const versions: Record<number, number> = {};
      selectedIds.forEach((id) => {
        const a = analyses.find((x) => x.id === id);
        if (a) versions[id] = a.version;
      });
      const result = await api.batchProcess({
        analysis_ids: selectedIds,
        action: 'review_approve',
        versions,
      });
      setBatchResults((result as any).results || []);
      setShowBatchResult(true);
      setSelectedIds([]);
      await loadData();
    } catch (err: any) {
      setError(err.message || '批量处理失败');
    } finally {
      setBatchLoading(false);
    }
  };

  const handleBatchReturn = async () => {
    if (selectedIds.length === 0) {
      setError('请选择要处理的单据');
      return;
    }
    if (!returnOpinion) {
      setError('请填写退回意见');
      return;
    }
    setBatchLoading(true);
    setError('');
    try {
      const versions: Record<number, number> = {};
      selectedIds.forEach((id) => {
        const a = analyses.find((x) => x.id === id);
        if (a) versions[id] = a.version;
      });
      const result = await api.batchProcess({
        analysis_ids: selectedIds,
        action: 'review_return',
        return_opinion: returnOpinion,
        versions,
      });
      setBatchResults((result as any).results || []);
      setShowBatchResult(true);
      setSelectedIds([]);
      setReturnOpinion('');
      setShowReturnModal(false);
      await loadData();
    } catch (err: any) {
      setError(err.message || '批量处理失败');
    } finally {
      setBatchLoading(false);
    }
  };

  const handleBatchSync = async () => {
    if (selectedIds.length === 0) {
      setError('请选择要处理的单据');
      return;
    }
    setBatchLoading(true);
    setError('');
    try {
      const versions: Record<number, number> = {};
      selectedIds.forEach((id) => {
        const a = analyses.find((x) => x.id === id);
        if (a) versions[id] = a.version;
      });
      const result = await api.batchProcess({
        analysis_ids: selectedIds,
        action: 'sync',
        versions,
      });
      setBatchResults((result as any).results || []);
      setShowBatchResult(true);
      setSelectedIds([]);
      await loadData();
    } catch (err: any) {
      setError(err.message || '批量处理失败');
    } finally {
      setBatchLoading(false);
    }
  };

  const getStatusClass = (status: string) => {
    switch (status) {
      case '待审核':
        return 'status-pending';
      case '审核通过':
        return 'status-approved';
      case '已同步':
        return 'status-synced';
      default:
        return 'bg-gray-100 text-gray-800';
    }
  };

  if (!currentUser) {
    return null;
  }

  const canProcess = () => currentUser.role === 'manager';
  const tabs = [
    { key: 'pending', label: '待复核', count: stats?.by_node?.review || 0 },
    { key: 'approved', label: '审核通过', count: stats?.['审核通过'] || 0 },
    { key: 'synced', label: '已同步', count: stats?.['已同步'] || 0 },
  ];

  return (
    <Layout>
      <div className="breadcrumb">
        <Link to="/analyses" className="text-gray-500 hover:text-green-600">
          发电分析单列表
        </Link>
        <span>/</span>
        <span className="font-medium text-gray-900">复核归档</span>
      </div>

      {error && (
        <div className="alert alert-error">
          {error}
          <button
            onClick={() => setError('')}
            className="float-right text-red-600 hover:text-red-800"
          >
            ×
          </button>
        </div>
      )}

      {currentUser.role !== 'manager' ? (
        <div className="card p-8 text-center">
          <div className="text-red-600 font-medium mb-2">权限不足</div>
          <div className="text-gray-500">只有区域负责人可以访问复核归档页面</div>
        </div>
      ) : (
        <>
          {stats && (
            <div className="grid grid-cols-2 md:grid-cols-5 gap-4 mb-6">
              <div className="card p-4">
                <div className="text-sm text-gray-500">待复核</div>
                <div className="text-2xl font-bold text-blue-600">
                  {stats.by_node?.review || 0}
                </div>
              </div>
              <div className="card p-4">
                <div className="text-sm text-gray-500">审核通过</div>
                <div className="text-2xl font-bold text-green-600">{stats['审核通过'] || 0}</div>
              </div>
              <div className="card p-4">
                <div className="text-sm text-gray-500">已同步</div>
                <div className="text-2xl font-bold text-gray-600">{stats['已同步'] || 0}</div>
              </div>
              <div className="card p-4">
                <div className="text-sm text-gray-500">临期</div>
                <div className="text-2xl font-bold text-yellow-600">{stats.warning || 0}</div>
              </div>
              <div className="card p-4">
                <div className="text-sm text-gray-500">逾期</div>
                <div className="text-2xl font-bold text-red-600">{stats.overdue || 0}</div>
              </div>
            </div>
          )}

          <div className="card p-6 mb-4">
            <div className="flex items-center justify-between">
              <h1 className="text-xl font-bold text-gray-900">复核归档</h1>
              <div className="flex space-x-1">
                {tabs.map((tab) => (
                  <button
                    key={tab.key}
                    onClick={() => {
                      setActiveTab(tab.key);
                      setSelectedIds([]);
                    }}
                    className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                      activeTab === tab.key
                        ? 'bg-green-600 text-white'
                        : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                    }`}
                  >
                    {tab.label} ({tab.count})
                  </button>
                ))}
              </div>
            </div>
          </div>

          {selectedIds.length > 0 && canProcess() && activeTab !== 'synced' && (
            <div className="card p-4 mb-4 bg-blue-50">
              <div className="flex items-center justify-between">
                <div className="text-gray-700">
                  已选择 <span className="font-bold text-blue-600">{selectedIds.length}</span> 条单据
                </div>
                <div className="flex space-x-3">
                  <button
                    onClick={() => setSelectedIds([])}
                    className="btn btn-secondary text-sm"
                  >
                    取消选择
                  </button>
                  {activeTab === 'pending' && (
                    <>
                      <button
                        onClick={handleBatchApprove}
                        disabled={batchLoading}
                        className="btn btn-primary text-sm"
                      >
                        {batchLoading ? '处理中...' : '批量复核通过'}
                      </button>
                      <button
                        onClick={() => setShowReturnModal(true)}
                        disabled={batchLoading}
                        className="btn btn-danger text-sm"
                      >
                        批量退回补正
                      </button>
                    </>
                  )}
                  {activeTab === 'approved' && (
                    <button
                      onClick={handleBatchSync}
                      disabled={batchLoading}
                      className="btn btn-secondary text-sm"
                    >
                      {batchLoading ? '处理中...' : '批量同步归档'}
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          <div className="card p-6">
            {loading ? (
              <div className="text-center py-8 text-gray-500">加载中...</div>
            ) : analyses.length === 0 ? (
              <div className="text-center py-8 text-gray-500">
                {activeTab === 'pending'
                  ? '暂无待复核的发电分析单'
                  : activeTab === 'approved'
                  ? '暂无审核通过待同步的发电分析单'
                  : '暂无已同步归档的发电分析单'}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="table">
                  <thead>
                    <tr>
                      <th className="w-12">
                        <input
                          type="checkbox"
                          checked={selectedIds.length === analyses.length && analyses.length > 0}
                          onChange={handleSelectAll}
                          className="w-4 h-4"
                        />
                      </th>
                      <th>分析单编号</th>
                      <th>站点名称</th>
                      <th>统计月份</th>
                      <th>发电效率</th>
                      <th>状态</th>
                      <th>预警状态</th>
                      <th>当前处理人</th>
                      <th>截止日期</th>
                      <th>操作</th>
                    </tr>
                  </thead>
                  <tbody>
                    {analyses.map((analysis) => (
                      <tr key={analysis.id}>
                        <td>
                          <input
                            type="checkbox"
                            checked={selectedIds.includes(analysis.id)}
                            onChange={() => handleToggleSelect(analysis.id)}
                            disabled={activeTab === 'synced'}
                            className="w-4 h-4"
                          />
                        </td>
                        <td className="font-medium">
                          <Link
                            to={`/analyses/${analysis.id}`}
                            className="text-blue-600 hover:text-blue-800"
                          >
                            {analysis.analysis_no}
                          </Link>
                        </td>
                        <td>{analysis.station_name}</td>
                        <td>{analysis.month}</td>
                        <td>{analysis.efficiency.toFixed(2)}%</td>
                        <td>
                          <span className={`status-badge ${getStatusClass(analysis.status)}`}>
                            {analysis.status}
                          </span>
                        </td>
                        <td>
                          <span
                            className={`status-badge ${WARNING_COLORS[analysis.warning_status]}`}
                          >
                            {WARNING_STATUS[analysis.warning_status]}
                          </span>
                        </td>
                        <td>{analysis.current_handler?.name || '待分配'}</td>
                        <td
                          className={analysis.is_overdue ? 'text-red-600 font-medium' : ''}
                        >
                          {new Date(analysis.deadline).toLocaleDateString()}
                        </td>
                        <td>
                          <Link
                            to={`/analyses/${analysis.id}`}
                            className="text-blue-600 hover:text-blue-800 text-sm"
                          >
                            查看详情
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      {showReturnModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 w-full max-w-md mx-4">
            <h3 className="text-lg font-bold text-gray-900 mb-4">批量退回补正</h3>
            <div className="mb-4">
              <label className="label">退回意见</label>
              <textarea
                className="input"
                rows={4}
                placeholder="请填写退回意见（必填）"
                value={returnOpinion}
                onChange={(e) => setReturnOpinion(e.target.value)}
              />
            </div>
            <div className="flex space-x-3">
              <button
                onClick={() => {
                  setShowReturnModal(false);
                  setReturnOpinion('');
                }}
                className="btn btn-secondary flex-1"
              >
                取消
              </button>
              <button
                onClick={handleBatchReturn}
                disabled={batchLoading}
                className="btn btn-danger flex-1"
              >
                {batchLoading ? '处理中...' : '确认退回'}
              </button>
            </div>
          </div>
        </div>
      )}

      {showBatchResult && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 w-full max-w-2xl mx-4 max-h-[80vh] overflow-y-auto">
            <h3 className="text-lg font-bold text-gray-900 mb-4">批量处理结果</h3>
            <div className="space-y-2 mb-4">
              {batchResults.map((result) => (
                <div
                  key={result.analysis_id}
                  className={`p-3 rounded-lg border ${
                    result.success
                      ? 'bg-green-50 border-green-200'
                      : 'bg-red-50 border-red-200'
                  }`}
                >
                  <div className="flex items-start justify-between">
                    <div className="flex-1">
                      <div className="font-medium">
                        {result.analysis_no} - {result.message}
                      </div>
                      {result.error && (
                        <div className="text-sm text-red-600 mt-1">
                          <span className="font-medium">失败原因：</span>
                          {result.error === 'overdue' ? '单据已逾期' :
                           result.error === 'missing_evidence' ? '证据材料不完整' :
                           result.error === 'status_conflict' ? '状态冲突' :
                           result.error === 'version_conflict' ? '版本冲突' :
                           result.error === 'permission_denied' ? '无操作权限' :
                           result.error}
                        </div>
                      )}
                      {result.success && result.new_status && (
                        <div className="text-sm text-green-600 mt-1">
                          新状态：{result.new_status} / {result.new_node_name}
                        </div>
                      )}
                      {(result as any).analysis && (
                        <div className="text-xs text-gray-500 mt-1 space-y-0.5">
                          <div>
                            <span>当前处理人：{(result as any).analysis.current_handler?.name || '无'}</span>
                            {(result as any).analysis.is_overdue && (
                              <span className="ml-2 text-red-500">逾期</span>
                            )}
                          </div>
                          {(result as any).analysis.is_timeout && (
                            <div>
                              <span className="text-orange-500">
                                超时责任人：{(result as any).analysis.timeout_responsible?.name || '未知'}
                              </span>
                            </div>
                          )}
                          {(() => {
                            const records = (result as any).analysis.processing_records || [];
                            const lastReturn = [...records].reverse().find((r: any) => r.return_opinion);
                            const lastCorrection = [...records].reverse().find((r: any) => r.correction_reason);
                            const lastRecord = records[records.length - 1];
                            return (
                              <>
                                {lastReturn && (
                                  <div className="text-red-600 bg-red-50 p-1 rounded mt-1">
                                    退回意见：{lastReturn.return_opinion}
                                  </div>
                                )}
                                {lastCorrection && (
                                  <div className="text-blue-600 bg-blue-50 p-1 rounded">
                                    补正原因：{lastCorrection.correction_reason}
                                  </div>
                                )}
                                {lastRecord && !lastRecord.is_failed && (
                                  <div>
                                    <span className="text-gray-500">
                                      上一处理：{lastRecord.action_name} by {lastRecord.user_name}
                                      {lastRecord.previous_handler_name && ` (上一处理人: ${lastRecord.previous_handler_name})`}
                                      {lastRecord.new_handler_name && ` → 下一处理人: ${lastRecord.new_handler_name}`}
                                    </span>
                                  </div>
                                )}
                                {lastRecord && lastRecord.is_failed && (
                                  <div className="text-red-500">
                                    上一处理失败：{lastRecord.action_name}
                                    {lastRecord.failure_reason && ` - ${
                                      lastRecord.failure_reason === 'overdue' ? '单据逾期' :
                                      lastRecord.failure_reason === 'missing_evidence' ? '证据不全' :
                                      lastRecord.failure_reason === 'version_conflict' ? '版本冲突' :
                                      lastRecord.failure_reason === 'status_conflict' ? '状态冲突' :
                                      lastRecord.failure_reason === 'permission_denied' ? '权限不足' :
                                      lastRecord.failure_reason
                                    }`}
                                  </div>
                                )}
                              </>
                            );
                          })()}
                        </div>
                      )}
                      {!result.success && (
                        <div className="mt-2">
                          <Link
                            to={`/analyses/${result.analysis_id}`}
                            className="text-sm text-blue-600 hover:text-blue-800"
                            onClick={() => setShowBatchResult(false)}
                          >
                            查看详情 →
                          </Link>
                        </div>
                      )}
                    </div>
                    <span
                      className={`status-badge flex-shrink-0 ${
                        result.success
                          ? 'bg-green-100 text-green-800'
                          : 'bg-red-100 text-red-800'
                      }`}
                    >
                      {result.success ? '成功' : '失败'}
                    </span>
                  </div>
                </div>
              ))}
            </div>
            <div className="flex justify-end">
              <button
                onClick={() => setShowBatchResult(false)}
                className="btn btn-primary"
              >
                关闭
              </button>
            </div>
          </div>
        </div>
      )}
    </Layout>
  );
}
