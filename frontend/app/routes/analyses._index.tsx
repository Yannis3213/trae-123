import { useState, useEffect } from 'react';
import { Link, useNavigate, useLoaderData } from '@remix-run/react';
import { json, LoaderFunction } from '@remix-run/node';
import Layout from '~/components/Layout';
import { useAuth } from '~/context/auth';
import { api } from '~/utils/api';
import {
  PowerGenerationAnalysis,
  AnalysisStats,
  STATUS_LABELS,
  WARNING_STATUS,
  WARNING_COLORS,
  NODE_NAMES,
} from '~/types';

export const loader: LoaderFunction = async () => {
  return json({});
};

export default function AnalysesList() {
  const { currentUser, roleName } = useAuth();
  const navigate = useNavigate();
  const [analyses, setAnalyses] = useState<PowerGenerationAnalysis[]>([]);
  const [stats, setStats] = useState<AnalysisStats | null>(null);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [filters, setFilters] = useState({
    status: '',
    station: '',
    month: '',
    warning_status: '',
    current_node: '',
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showBatchModal, setShowBatchModal] = useState(false);
  const [batchAction, setBatchAction] = useState('');
  const [batchReturnOpinion, setBatchReturnOpinion] = useState('');
  const [batchResults, setBatchResults] = useState<any[] | null>(null);
  const [batchLoading, setBatchLoading] = useState(false);

  const loadData = async () => {
    setLoading(true);
    setError('');
    try {
      const [analysesRes, statsRes] = await Promise.all([
        api.getAnalyses(filters),
        api.getAnalysisStats(),
      ]);
      setAnalyses((analysesRes as any).analyses);
      setStats((statsRes as any).stats);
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
  }, [currentUser, filters]);

  const handleFilterChange = (key: string, value: string) => {
    setFilters((prev) => ({ ...prev, [key]: value }));
    setSelectedIds([]);
  };

  const handleSelectAll = (checked: boolean) => {
    if (checked) {
      setSelectedIds(analyses.map((a) => a.id));
    } else {
      setSelectedIds([]);
    }
  };

  const handleSelect = (id: number, checked: boolean) => {
    if (checked) {
      setSelectedIds((prev) => [...prev, id]);
    } else {
      setSelectedIds((prev) => prev.filter((x) => x !== id));
    }
  };

  const handleBatchAction = async () => {
    if (!batchAction) {
      setError('请选择批量操作');
      return;
    }
    if ((batchAction === 'return' || batchAction === 'review_return') && !batchReturnOpinion) {
      setError('退回操作必须填写退回意见');
      return;
    }
    setBatchLoading(true);
    setError('');
    try {
      const result = await api.batchProcess({
        analysis_ids: selectedIds,
        action: batchAction,
        return_opinion: batchReturnOpinion || undefined,
      });
      setBatchResults((result as any).results);
      await loadData();
      setSelectedIds([]);
    } catch (err: any) {
      setError(err.message || '批量处理失败');
    } finally {
      setBatchLoading(false);
    }
  };

  const getBatchActions = () => {
    if (!currentUser) return [];
    const actions: { value: string; label: string; needOpinion?: boolean }[] = [];
    if (currentUser.role === 'inspector') {
      actions.push({ value: 'submit', label: '批量提交登记' });
    } else if (currentUser.role === 'engineer') {
      actions.push({ value: 'approve', label: '批量核验通过' });
      actions.push({ value: 'return', label: '批量退回补正', needOpinion: true });
    } else if (currentUser.role === 'manager') {
      actions.push({ value: 'review_approve', label: '批量复核通过' });
      actions.push({ value: 'review_return', label: '批量退回补正', needOpinion: true });
      actions.push({ value: 'sync', label: '批量同步归档' });
    }
    return actions;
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

  return (
    <Layout>
      <div className="breadcrumb">
        <span className="font-medium text-gray-900">发电分析单列表</span>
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

      {stats && (
        <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-4 mb-6">
          <div className="card p-4">
            <div className="text-2xl font-bold text-gray-900">{stats.total}</div>
            <div className="text-sm text-gray-500">单据总数</div>
          </div>
          <div className="card p-4">
            <div className="text-2xl font-bold text-yellow-600">{stats['待审核']}</div>
            <div className="text-sm text-gray-500">待审核</div>
          </div>
          <div className="card p-4">
            <div className="text-2xl font-bold text-green-600">{stats['审核通过']}</div>
            <div className="text-sm text-gray-500">审核通过</div>
          </div>
          <div className="card p-4">
            <div className="text-2xl font-bold text-blue-600">{stats['已同步']}</div>
            <div className="text-sm text-gray-500">已同步</div>
          </div>
          <div className="card p-4">
            <div className="text-2xl font-bold text-green-600">{stats.normal}</div>
            <div className="text-sm text-gray-500">正常</div>
          </div>
          <div className="card p-4">
            <div className="text-2xl font-bold text-yellow-600">{stats.warning}</div>
            <div className="text-sm text-gray-500">临期</div>
          </div>
          <div className="card p-4">
            <div className="text-2xl font-bold text-red-600">{stats.overdue}</div>
            <div className="text-sm text-gray-500">逾期</div>
          </div>
        </div>
      )}

      <div className="card p-4 mb-6">
        <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
          <div>
            <label className="label">状态</label>
            <select
              className="input"
              value={filters.status}
              onChange={(e) => handleFilterChange('status', e.target.value)}
            >
              <option value="">全部状态</option>
              {STATUS_LABELS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">预警状态</label>
            <select
              className="input"
              value={filters.warning_status}
              onChange={(e) => handleFilterChange('warning_status', e.target.value)}
            >
              <option value="">全部</option>
              {Object.entries(WARNING_STATUS).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">处理节点</label>
            <select
              className="input"
              value={filters.current_node}
              onChange={(e) => handleFilterChange('current_node', e.target.value)}
            >
              <option value="">全部节点</option>
              {Object.entries(NODE_NAMES).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">站点</label>
            <input
              type="text"
              className="input"
              placeholder="输入站点名称"
              value={filters.station}
              onChange={(e) => handleFilterChange('station', e.target.value)}
            />
          </div>
          <div>
            <label className="label">月份</label>
            <input
              type="month"
              className="input"
              value={filters.month}
              onChange={(e) => handleFilterChange('month', e.target.value)}
            />
          </div>
        </div>
      </div>

      {selectedIds.length > 0 && (
        <div className="card p-4 mb-6 bg-green-50 border-green-200">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-4">
              <span className="font-medium text-green-800">
                已选择 {selectedIds.length} 条单据
              </span>
              <select
                className="input w-48"
                value={batchAction}
                onChange={(e) => setBatchAction(e.target.value)}
              >
                <option value="">选择批量操作</option>
                {getBatchActions().map((a) => (
                  <option key={a.value} value={a.value}>
                    {a.label}
                  </option>
                ))}
              </select>
              {(batchAction === 'return' || batchAction === 'review_return') && (
                <input
                  type="text"
                  className="input w-64"
                  placeholder="请填写退回意见"
                  value={batchReturnOpinion}
                  onChange={(e) => setBatchReturnOpinion(e.target.value)}
                />
              )}
              <button
                onClick={() => setShowBatchModal(true)}
                disabled={!batchAction || batchLoading}
                className="btn btn-primary"
              >
                {batchLoading ? '处理中...' : '执行批量操作'}
              </button>
            </div>
            <button
              onClick={() => setSelectedIds([])}
              className="text-gray-500 hover:text-gray-700"
            >
              取消选择
            </button>
          </div>
        </div>
      )}

      <div className="card overflow-hidden">
        <div className="px-4 py-3 border-b border-gray-200 flex items-center justify-between">
          <h2 className="font-medium text-gray-900">
            发电分析单列表
            <span className="text-sm text-gray-500 ml-2">共 {analyses.length} 条</span>
          </h2>
          <button onClick={loadData} className="btn btn-secondary text-sm py-1.5">
            刷新
          </button>
        </div>

        {loading ? (
          <div className="p-8 text-center text-gray-500">加载中...</div>
        ) : analyses.length === 0 ? (
          <div className="p-8 text-center text-gray-500">暂无数据</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="table">
              <thead>
                <tr>
                  <th className="w-12">
                    <input
                      type="checkbox"
                      checked={selectedIds.length === analyses.length && analyses.length > 0}
                      onChange={(e) => handleSelectAll(e.target.checked)}
                      className="accent-green-600"
                    />
                  </th>
                  <th>单据编号</th>
                  <th>站点</th>
                  <th>月份</th>
                  <th>发电量</th>
                  <th>效率</th>
                  <th>状态</th>
                  <th>当前节点</th>
                  <th>当前处理人</th>
                  <th>预警</th>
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
                        onChange={(e) => handleSelect(analysis.id, e.target.checked)}
                        disabled={analysis.status === '已同步'}
                        className="accent-green-600"
                      />
                    </td>
                    <td className="font-mono text-sm">{analysis.analysis_no}</td>
                    <td>{analysis.station_name}</td>
                    <td>{analysis.month}</td>
                    <td>{analysis.power_generation.toLocaleString()} kWh</td>
                    <td>{analysis.efficiency.toFixed(1)}%</td>
                    <td>
                      <span className={`status-badge ${getStatusClass(analysis.status)}`}>
                        {analysis.status}
                      </span>
                    </td>
                    <td>{analysis.current_node_name}</td>
                    <td>
                      {analysis.current_handler?.name ||
                        (analysis.current_node === 'verification' && !analysis.current_handler_id
                          ? '可认领'
                          : '-')}
                    </td>
                    <td>
                      <span className={`status-badge ${WARNING_COLORS[analysis.warning_status]}`}>
                        {WARNING_STATUS[analysis.warning_status]}
                      </span>
                    </td>
                    <td>{new Date(analysis.deadline).toLocaleDateString()}</td>
                    <td>
                      <Link
                        to={`/analyses/${analysis.id}`}
                        className="text-green-600 hover:text-green-800 font-medium"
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

      {showBatchModal && (
        <div className="modal-overlay">
          <div className="modal-content p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-medium text-gray-900">批量处理结果</h3>
              <button
                onClick={() => {
                  setShowBatchModal(false);
                  setBatchResults(null);
                  setBatchAction('');
                  setBatchReturnOpinion('');
                }}
                className="text-gray-400 hover:text-gray-600"
              >
                ×
              </button>
            </div>

            {batchResults ? (
              <div>
                <div className="mb-4 flex items-center space-x-4">
                  <span className="text-green-600 font-medium">
                    成功: {batchResults.filter((r) => r.success).length}
                  </span>
                  <span className="text-red-600 font-medium">
                    失败: {batchResults.filter((r) => !r.success).length}
                  </span>
                </div>
                <div className="max-h-96 overflow-y-auto space-y-2">
                  {batchResults.map((result, idx) => (
                    <div
                      key={idx}
                      className={`p-3 rounded-lg border ${
                        result.success
                          ? 'bg-green-50 border-green-200'
                          : 'bg-red-50 border-red-200'
                      }`}
                    >
                      <div className="flex items-start justify-between">
                        <div>
                          <div className="font-medium">
                            {result.analysis_no || `单据 #${result.analysis_id}`}
                          </div>
                          <div className={`text-sm ${result.success ? 'text-green-700' : 'text-red-700'}`}>
                            {result.message}
                          </div>
                          {result.error && (
                            <div className="text-xs text-red-600 mt-1">
                              错误类型: {result.error}
                            </div>
                          )}
                        </div>
                        <span
                          className={`status-badge ${
                            result.success ? 'status-approved' : 'bg-red-100 text-red-800'
                          }`}
                        >
                          {result.success ? '成功' : '失败'}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
                <div className="mt-6 flex justify-end">
                  <button
                    onClick={() => {
                      setShowBatchModal(false);
                      setBatchResults(null);
                      setBatchAction('');
                      setBatchReturnOpinion('');
                    }}
                    className="btn btn-primary"
                  >
                    确定
                  </button>
                </div>
              </div>
            ) : (
              <div>
                <p className="text-gray-600 mb-4">
                  确定要对选中的 {selectedIds.length} 条单据执行批量操作吗？
                </p>
                <div className="flex justify-end space-x-3">
                  <button
                    onClick={() => setShowBatchModal(false)}
                    className="btn btn-secondary"
                  >
                    取消
                  </button>
                  <button onClick={handleBatchAction} disabled={batchLoading} className="btn btn-primary">
                    {batchLoading ? '处理中...' : '确认执行'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </Layout>
  );
}
