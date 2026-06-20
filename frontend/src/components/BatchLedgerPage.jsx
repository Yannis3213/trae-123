import React, { useState, useEffect } from 'react'
import { getRoleApi } from '../api/client'

const STATUS_MAP = {
  pending: '待处理',
  processing: '处理中',
  success: '成功',
  failed: '失败',
  duplicate: '重复拦截',
  variance: '差异待处置',
}

const STATUS_COLOR = {
  pending: 'bg-gray-100 text-gray-800',
  processing: 'bg-blue-100 text-blue-800',
  success: 'bg-green-100 text-green-800',
  failed: 'bg-red-100 text-red-800',
  duplicate: 'bg-yellow-100 text-yellow-800',
  variance: 'bg-orange-100 text-orange-800',
}

const VARIANCE_TYPE_MAP = {
  field_value: '字段值差异',
  evidence: '证据内容差异',
  missing_field: '缺失字段',
  data_format: '数据格式差异',
}

const DISPOSITION_MAP = {
  keep_existing: '保留现有',
  overwrite: '覆盖现有',
  create_new: '新建预警单',
  merge: '合并记录',
}

const DISPOSITION_COLOR = {
  keep_existing: 'bg-blue-100 text-blue-700',
  overwrite: 'bg-orange-100 text-orange-700',
  create_new: 'bg-green-100 text-green-700',
  merge: 'bg-purple-100 text-purple-700',
}

export default function BatchLedgerPage({ role, onSelectWarning }) {
  const [stats, setStats] = useState(null)
  const [batches, setBatches] = useState([])
  const [selectedBatch, setSelectedBatch] = useState(null)
  const [batchDetail, setBatchDetail] = useState(null)
  const [activeTab, setActiveTab] = useState('overview')
  const [loading, setLoading] = useState(true)
  const [dispositionModal, setDispositionModal] = useState(null)
  const [dispositionForm, setDispositionForm] = useState({ action: '', comment: '' })

  const api = getRoleApi(role)
  const canDispose = role === 'registrar' || role === 'auditor'

  useEffect(() => {
    loadData()
    const timer = setInterval(loadData, 30000)
    return () => clearInterval(timer)
  }, [role])

  async function loadData() {
    try {
      const [statsData, batchesData] = await Promise.all([
        api.getBatchLedgerStats(),
        api.listBatches(),
      ])
      setStats(statsData)
      setBatches(batchesData)
      setLoading(false)
    } catch (err) {
      console.error('Failed to load batch ledger:', err)
      setLoading(false)
    }
  }

  async function loadBatchDetail(batch) {
    setSelectedBatch(batch)
    setActiveTab('details')
    try {
      const detail = await api.getBatch(batch.id)
      setBatchDetail(detail)
    } catch (err) {
      console.error('Failed to load batch detail:', err)
    }
  }

  async function handleResolveVariance(variance) {
    if (!canDispose) return
    setDispositionModal({ type: 'variance', data: variance })
    setDispositionForm({ action: '', comment: '' })
  }

  async function handleDisposeDuplicate(duplicate) {
    if (!canDispose) return
    setDispositionModal({ type: 'duplicate', data: duplicate })
    setDispositionForm({ action: '', comment: '' })
  }

  async function submitDisposition() {
    if (!dispositionModal || !dispositionForm.action) return
    try {
      if (dispositionModal.type === 'variance') {
        await api.resolveVariance(dispositionModal.data.id, dispositionForm)
      } else {
        await api.disposeDuplicate(dispositionModal.data.id, dispositionForm)
      }
      setDispositionModal(null)
      await loadData()
      if (selectedBatch) {
        await loadBatchDetail(selectedBatch)
      }
    } catch (err) {
      console.error('Failed to submit disposition:', err)
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-gray-500">加载中...</div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-bold text-gray-900">批次台账管理</h2>
        <button
          onClick={loadData}
          className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700"
        >
          刷新数据
        </button>
      </div>

      {stats && (
        <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-4">
          {[
            { label: '导入批次', value: stats.total_batches, color: 'bg-blue-500' },
            { label: '导入记录', value: stats.total_records, color: 'bg-gray-500' },
            { label: '成功导入', value: stats.success_count, color: 'bg-green-500' },
            { label: '导入失败', value: stats.failed_count, color: 'bg-red-500' },
            { label: '差异记录', value: stats.variance_count, color: 'bg-orange-500' },
            { label: '重复拦截', value: stats.duplicate_count, color: 'bg-yellow-500' },
          ].map((item, idx) => (
            <div key={idx} className="bg-white rounded-lg shadow-sm p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-gray-500">{item.label}</p>
                  <p className="text-2xl font-bold text-gray-900">{item.value}</p>
                </div>
                <div className={`w-3 h-3 rounded-full ${item.color}`}></div>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-1">
          <div className="bg-white rounded-lg shadow-sm">
            <div className="px-4 py-3 border-b border-gray-200">
              <h3 className="font-semibold text-gray-900">批次列表</h3>
            </div>
            <div className="divide-y divide-gray-100 max-h-96 overflow-y-auto">
              {batches.map((batch) => (
                <div
                  key={batch.id}
                  onClick={() => loadBatchDetail(batch)}
                  className={`p-4 cursor-pointer hover:bg-gray-50 transition-colors ${selectedBatch?.id === batch.id ? 'bg-blue-50 border-l-4 border-blue-500' : ''}`}
                >
                  <div className="font-medium text-gray-900">{batch.batch_no}</div>
                  <div className="text-sm text-gray-500 mt-1">{batch.original_file_name}</div>
                  <div className="flex items-center gap-2 mt-2 text-xs">
                    <span className={`px-2 py-0.5 rounded ${STATUS_COLOR[batch.status] || 'bg-gray-100 text-gray-600'}`}>
                      {batch.status_display || batch.status}
                    </span>
                    <span className="text-gray-400">{batch.imported_at}</span>
                  </div>
                  <div className="flex gap-3 mt-2 text-xs text-gray-500">
                    <span>成功 {batch.success_count}</span>
                    <span>失败 {batch.failed_count}</span>
                    <span>重复 {batch.duplicate_count}</span>
                    <span>差异 {batch.variance_count}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="lg:col-span-2">
          {selectedBatch && batchDetail ? (
            <div className="bg-white rounded-lg shadow-sm">
              <div className="px-4 py-3 border-b border-gray-200">
                <div className="flex items-center justify-between">
                  <h3 className="font-semibold text-gray-900">批次详情：{selectedBatch.batch_no}</h3>
                  <button
                    onClick={() => { setSelectedBatch(null); setBatchDetail(null) }}
                    className="text-sm text-gray-500 hover:text-gray-700"
                  >
                    关闭
                  </button>
                </div>
              </div>

              <div className="border-b border-gray-200">
                <nav className="flex -mb-px">
                  {[
                    { key: 'details', label: '导入明细' },
                    { key: 'variances', label: `差异记录 (${batchDetail.variances?.length || 0})` },
                    { key: 'duplicates', label: `重复拦截 (${batchDetail.duplicates?.length || 0})` },
                  ].map((tab) => (
                    <button
                      key={tab.key}
                      onClick={() => setActiveTab(tab.key)}
                      className={`px-4 py-2 text-sm font-medium border-b-2 ${activeTab === tab.key ? 'border-blue-500 text-blue-600' : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'}`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </nav>
              </div>

              <div className="p-4">
                {activeTab === 'details' && (
                  <div className="overflow-x-auto">
                    <table className="min-w-full divide-y divide-gray-200">
                      <thead className="bg-gray-50">
                        <tr>
                          <th className="px-3 py-2 text-left text-xs font-medium text-gray-500">行号</th>
                          <th className="px-3 py-2 text-left text-xs font-medium text-gray-500">客户名称</th>
                          <th className="px-3 py-2 text-left text-xs font-medium text-gray-500">预警类型</th>
                          <th className="px-3 py-2 text-left text-xs font-medium text-gray-500">状态</th>
                          <th className="px-3 py-2 text-left text-xs font-medium text-gray-500">关联预警单</th>
                        </tr>
                      </thead>
                      <tbody className="bg-white divide-y divide-gray-200">
                        {batchDetail.details?.map((detail) => (
                          <tr key={detail.id} className="hover:bg-gray-50">
                            <td className="px-3 py-2 text-sm text-gray-900">{detail.line_no}</td>
                            <td className="px-3 py-2 text-sm text-gray-900">{detail.row_data?.customer_name || '-'}</td>
                            <td className="px-3 py-2 text-sm text-gray-900">{detail.row_data?.warning_type || '-'}</td>
                            <td className="px-3 py-2">
                              <span className={`px-2 py-1 text-xs font-medium rounded ${STATUS_COLOR[detail.status]}`}>
                                {detail.status_display || STATUS_MAP[detail.status]}
                              </span>
                            </td>
                            <td className="px-3 py-2">
                              {detail.risk_warning ? (
                                <button
                                  onClick={() => onSelectWarning && onSelectWarning(detail.risk_warning.id)}
                                  className="text-sm text-blue-600 hover:text-blue-800 hover:underline"
                                >
                                  {detail.risk_warning.warning_no}
                                </button>
                              ) : (
                                <span className="text-sm text-gray-400">-</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {activeTab === 'variances' && (
                  <div className="space-y-4">
                    {batchDetail.variances?.length === 0 ? (
                      <div className="text-center py-8 text-gray-500">暂无差异记录</div>
                    ) : (
                      batchDetail.variances?.map((v) => (
                        <div key={v.id} className="border border-gray-200 rounded-lg p-4">
                          <div className="flex items-start justify-between">
                            <div className="flex-1">
                              <div className="flex items-center gap-2 mb-2">
                                <span className="px-2 py-0.5 text-xs font-medium bg-orange-100 text-orange-700 rounded">
                                  {VARIANCE_TYPE_MAP[v.variance_type] || v.variance_type}
                                </span>
                                <span className="px-2 py-0.5 text-xs font-medium bg-gray-100 text-gray-700 rounded">
                                  {v.field_name}
                                </span>
                                {v.resolved ? (
                                  <span className="px-2 py-0.5 text-xs font-medium bg-green-100 text-green-700 rounded">
                                    已解决
                                  </span>
                                ) : (
                                  <span className="px-2 py-0.5 text-xs font-medium bg-red-100 text-red-700 rounded">
                                    待处置
                                  </span>
                                )}
                              </div>
                              <p className="text-sm text-gray-600 mb-3">{v.description}</p>
                              <div className="grid grid-cols-2 gap-4 text-sm">
                                <div className="bg-red-50 p-3 rounded">
                                  <div className="text-xs text-red-600 font-medium">原值</div>
                                  <div className="text-gray-900 mt-1">{v.old_value || '-'}</div>
                                </div>
                                <div className="bg-green-50 p-3 rounded">
                                  <div className="text-xs text-green-600 font-medium">新值</div>
                                  <div className="text-gray-900 mt-1">{v.new_value || '-'}</div>
                                </div>
                              </div>
                              {v.resolved && (
                                <div className="mt-3 text-sm bg-gray-50 rounded p-3 space-y-2">
                                  <div className="flex flex-wrap gap-4">
                                    <div>
                                      <span className="text-gray-500">处置方式：</span>
                                      <span className={`px-2 py-0.5 text-xs font-medium rounded ${DISPOSITION_COLOR[v.resolution]}`}>
                                        {DISPOSITION_MAP[v.resolution] || v.resolution}
                                      </span>
                                    </div>
                                    <div>
                                      <span className="text-gray-500">处置人：</span>
                                      <span className="text-gray-900 font-medium">{v.disposed_by_name || v.resolved_by_name}</span>
                                    </div>
                                    <div>
                                      <span className="text-gray-500">处置时间：</span>
                                      <span className="text-gray-900">{v.disposed_at || v.resolved_at}</span>
                                    </div>
                                    <div>
                                      <span className="text-gray-500">批次行号：</span>
                                      <span className="text-gray-900 font-mono">#{v.batch_detail_summary?.line_no ?? '-'}</span>
                                    </div>
                                  </div>
                                  {v.related_warnings_summary && (
                                    <div className="flex flex-wrap gap-4 pt-2 border-t border-gray-200">
                                      <div className="flex items-center gap-1">
                                        <span className="text-gray-500">处置前预警单：</span>
                                        <span className="text-gray-900">{v.related_warnings_summary.original_warning_no || '-'}</span>
                                      </div>
                                      <div className="flex items-center gap-1">
                                        <span className="text-gray-500">处置后预警单：</span>
                                        <span className="text-gray-900 font-medium">
                                          {v.related_warnings_summary.new_warning_no || v.related_warnings_summary.original_warning_no || '-'}
                                        </span>
                                      </div>
                                    </div>
                                  )}
                                </div>
                              )}
                              {v.risk_warning && (
                                <div className="mt-2 text-sm">
                                  <span className="text-gray-500">关联预警单：</span>
                                  <button
                                    onClick={() => onSelectWarning && onSelectWarning(v.risk_warning.id)}
                                    className="text-blue-600 hover:text-blue-800 hover:underline ml-1"
                                  >
                                    {v.risk_warning.warning_no} - {v.risk_warning.customer_name}
                                  </button>
                                </div>
                              )}
                            </div>
                            {!v.resolved && canDispose && (
                              <button
                                onClick={() => handleResolveVariance(v)}
                                className="ml-4 px-3 py-1.5 text-sm font-medium text-white bg-blue-600 rounded hover:bg-blue-700"
                              >
                                处置
                              </button>
                            )}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                )}

                {activeTab === 'duplicates' && (
                  <div className="space-y-4">
                    {batchDetail.duplicates?.length === 0 ? (
                      <div className="text-center py-8 text-gray-500">暂无重复拦截记录</div>
                    ) : (
                      batchDetail.duplicates?.map((d) => (
                        <div key={d.id} className="border border-gray-200 rounded-lg p-4">
                          <div className="flex items-start justify-between">
                            <div className="flex-1">
                              <div className="flex items-center gap-2 mb-2">
                                <span className="px-2 py-0.5 text-xs font-medium bg-yellow-100 text-yellow-700 rounded">
                                  {d.duplicate_rule_display || d.duplicate_rule}
                                </span>
                                {d.disposition ? (
                                  <span className={`px-2 py-0.5 text-xs font-medium rounded ${DISPOSITION_COLOR[d.disposition]}`}>
                                    {DISPOSITION_MAP[d.disposition]}
                                  </span>
                                ) : (
                                  <span className="px-2 py-0.5 text-xs font-medium bg-red-100 text-red-700 rounded">
                                    待处置
                                  </span>
                                )}
                              </div>
                              <p className="text-sm font-medium text-gray-900 mb-2">
                                重复字段：{d.duplicate_field}
                              </p>
                              <div className="grid grid-cols-2 gap-4 text-sm">
                                <div className="bg-blue-50 p-3 rounded">
                                  <div className="text-xs text-blue-600 font-medium">现有预警单</div>
                                  <div className="text-gray-900 mt-1 font-medium">
                                    {d.existing_risk_warning?.warning_no || '-'}
                                  </div>
                                  <div className="text-gray-600 text-xs mt-1">
                                    {d.existing_risk_warning?.customer_name || '-'}
                                  </div>
                                  <div className="text-gray-600 text-xs mt-1">
                                    {d.existing_risk_warning?.warning_type || '-'}
                                  </div>
                                  {d.existing_risk_warning && (
                                    <button
                                      onClick={() => onSelectWarning && onSelectWarning(d.existing_risk_warning.id)}
                                      className="text-blue-600 hover:underline text-xs mt-2 block"
                                    >
                                      查看详情 →
                                    </button>
                                  )}
                                </div>
                                <div className="bg-orange-50 p-3 rounded">
                                  <div className="text-xs text-orange-600 font-medium">待导入数据</div>
                                  <div className="text-gray-900 mt-1 font-medium">
                                    {d.incoming_customer_name || '-'}
                                  </div>
                                  <div className="text-gray-600 text-xs mt-1">
                                    {d.incoming_warning_type || '-'}
                                  </div>
                                  <div className="text-gray-600 text-xs mt-1 line-clamp-2">
                                    {d.incoming_evidence || '-'}
                                  </div>
                                </div>
                              </div>
                              {d.disposition && (
                                <div className="mt-3 text-sm bg-gray-50 rounded p-3 space-y-2">
                                  <div className="flex flex-wrap gap-4">
                                    <div>
                                      <span className="text-gray-500">处置方式：</span>
                                      <span className={`px-2 py-0.5 text-xs font-medium rounded ${DISPOSITION_COLOR[d.disposition]}`}>
                                        {DISPOSITION_MAP[d.disposition] || d.disposition}
                                      </span>
                                    </div>
                                    <div>
                                      <span className="text-gray-500">处置人：</span>
                                      <span className="text-gray-900 font-medium">{d.disposed_by_name || d.processed_by_name}</span>
                                    </div>
                                    <div>
                                      <span className="text-gray-500">处置时间：</span>
                                      <span className="text-gray-900">{d.disposed_at || d.processed_at}</span>
                                    </div>
                                    <div>
                                      <span className="text-gray-500">批次行号：</span>
                                      <span className="text-gray-900 font-mono">#{d.batch_detail_summary?.line_no ?? '-'}</span>
                                    </div>
                                  </div>
                                  {d.related_warnings_summary && (
                                    <div className="flex flex-wrap gap-4 pt-2 border-t border-gray-200">
                                      <div className="flex items-center gap-1">
                                        <span className="text-gray-500">处置前预警单：</span>
                                        <span className="text-gray-900">{d.related_warnings_summary.original_warning_no || '-'}</span>
                                      </div>
                                      <div className="flex items-center gap-1">
                                        <span className="text-gray-500">处置后预警单：</span>
                                        <span className="text-gray-900 font-medium">
                                          {d.related_warnings_summary.new_warning_no || d.related_warnings_summary.original_warning_no || '-'}
                                        </span>
                                      </div>
                                    </div>
                                  )}
                                </div>
                              )}
                            </div>
                            {!d.disposition && canDispose && (
                              <button
                                onClick={() => handleDisposeDuplicate(d)}
                                className="ml-4 px-3 py-1.5 text-sm font-medium text-white bg-blue-600 rounded hover:bg-blue-700"
                              >
                                处置
                              </button>
                            )}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="bg-white rounded-lg shadow-sm p-8 text-center">
              <div className="text-gray-400 text-5xl mb-3">📋</div>
              <div className="text-gray-500">请从左侧选择一个批次查看详情</div>
              <div className="text-sm text-gray-400 mt-2">支持查看导入明细、差异记录和重复拦截</div>
            </div>
          )}
        </div>
      </div>

      {dispositionModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg shadow-xl max-w-md w-full mx-4">
            <div className="px-6 py-4 border-b border-gray-200">
              <h3 className="text-lg font-semibold text-gray-900">
                {dispositionModal.type === 'variance' ? '处置差异记录' : '处置重复拦截'}
              </h3>
            </div>
            <div className="px-6 py-4 space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">处置方式</label>
                <select
                  value={dispositionForm.action}
                  onChange={(e) => setDispositionForm({ ...dispositionForm, action: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="">请选择处置方式</option>
                  {Object.entries(DISPOSITION_MAP).map(([key, label]) => (
                    <option key={key} value={key}>{label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">处置备注</label>
                <textarea
                  value={dispositionForm.comment}
                  onChange={(e) => setDispositionForm({ ...dispositionForm, comment: e.target.value })}
                  rows={3}
                  placeholder="请输入处置备注说明..."
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>
            <div className="px-6 py-4 bg-gray-50 rounded-b-lg flex justify-end gap-3">
              <button
                onClick={() => setDispositionModal(null)}
                className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-50"
              >
                取消
              </button>
              <button
                onClick={submitDisposition}
                disabled={!dispositionForm.action}
                className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                确认处置
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
