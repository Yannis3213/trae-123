import React, { useState, useEffect } from 'react'
import { getRoleApi } from '../api/client'

const DUPLICATE_RULE_MAP = {
  customer_name: '客户名称匹配',
  customer_name_and_type: '客户名称+预警类型',
  customer_credit_code: '统一社会信用代码',
  id_card: '身份证号匹配',
  business_license: '营业执照号',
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

const VARIANCE_TYPE_MAP = {
  field_value: '字段值差异',
  evidence: '证据内容差异',
  missing_field: '缺失字段',
  data_format: '数据格式差异',
}

export default function DuplicateInterceptionPage({ role, onSelectWarning }) {
  const [activeTab, setActiveTab] = useState('duplicates')
  const [duplicates, setDuplicates] = useState([])
  const [variances, setVariances] = useState([])
  const [selectedItem, setSelectedItem] = useState(null)
  const [loading, setLoading] = useState(true)
  const [filterStatus, setFilterStatus] = useState('all')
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
      const [dupData, varData] = await Promise.all([
        api.listDuplicates(),
        api.listVariances(),
      ])
      setDuplicates(dupData)
      setVariances(varData)
      setLoading(false)
    } catch (err) {
      console.error('Failed to load data:', err)
      setLoading(false)
    }
  }

  const filteredDuplicates = duplicates.filter(d => {
    if (filterStatus === 'all') return true
    if (filterStatus === 'pending') return !d.disposition
    if (filterStatus === 'processed') return !!d.disposition
    return true
  })

  const filteredVariances = variances.filter(v => {
    if (filterStatus === 'all') return true
    if (filterStatus === 'pending') return !v.resolved
    if (filterStatus === 'processed') return v.resolved
    return true
  })

  const pendingCount = duplicates.filter(d => !d.disposition).length + variances.filter(v => !v.resolved).length

  async function handleDispose(item, type) {
    if (!canDispose) return
    setDispositionModal({ type, data: item })
    setDispositionForm({ action: '', comment: '' })
  }

  async function submitDisposition() {
    if (!dispositionModal || !dispositionForm.action) return
    try {
      let result
      if (dispositionModal.type === 'duplicate') {
        result = await api.disposeDuplicate(dispositionModal.data.id, dispositionForm)
      } else {
        result = await api.resolveVariance(dispositionModal.data.id, dispositionForm)
      }
      setDispositionModal(null)
      await loadData()
      if (result) {
        const recordType = dispositionModal.type
        const refreshed = recordType === 'duplicate'
          ? await api.getDuplicate(result.id || dispositionModal.data.id)
          : await api.getVariance(result.id || dispositionModal.data.id)
        setSelectedItem({ ...refreshed, _type: recordType })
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
        <h2 className="text-xl font-bold text-gray-900">重复回填拦截</h2>
        <div className="flex items-center gap-3">
          <div className="flex rounded-md shadow-sm">
            {[
              { key: 'all', label: '全部' },
              { key: 'pending', label: `待处置 (${pendingCount})` },
              { key: 'processed', label: '已处置' },
            ].map((btn) => (
              <button
                key={btn.key}
                onClick={() => setFilterStatus(btn.key)}
                className={`px-4 py-2 text-sm font-medium border ${filterStatus === btn.key ? 'bg-blue-600 text-white border-blue-600' : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'} ${btn.key === 'all' ? 'rounded-l-md' : ''} ${btn.key === 'processed' ? 'rounded-r-md' : ''}`}
              >
                {btn.label}
              </button>
            ))}
          </div>
          <button
            onClick={loadData}
            className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700"
          >
            刷新
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        {[
          { label: '重复拦截总数', value: duplicates.length, color: 'bg-yellow-500' },
          { label: '待处置重复', value: duplicates.filter(d => !d.disposition).length, color: 'bg-red-500' },
          { label: '差异记录总数', value: variances.length, color: 'bg-orange-500' },
          { label: '待处置差异', value: variances.filter(v => !v.resolved).length, color: 'bg-pink-500' },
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

      <div className="bg-white rounded-lg shadow-sm">
        <div className="border-b border-gray-200">
          <nav className="flex -mb-px">
            {[
              { key: 'duplicates', label: `重复拦截记录 (${filteredDuplicates.length})` },
              { key: 'variances', label: `差异处置记录 (${filteredVariances.length})` },
            ].map((tab) => (
              <button
                key={tab.key}
                onClick={() => { setActiveTab(tab.key); setSelectedItem(null) }}
                className={`px-6 py-3 text-sm font-medium border-b-2 ${activeTab === tab.key ? 'border-blue-500 text-blue-600 bg-blue-50' : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'}`}
              >
                {tab.label}
              </button>
            ))}
          </nav>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-0">
          <div className="lg:col-span-1 border-r border-gray-200 max-h-[600px] overflow-y-auto">
            {activeTab === 'duplicates' && (
              <div className="divide-y divide-gray-100">
                {filteredDuplicates.length === 0 ? (
                  <div className="p-8 text-center text-gray-500">暂无重复拦截记录</div>
                ) : (
                  filteredDuplicates.map((d) => (
                    <div
                      key={d.id}
                      onClick={() => setSelectedItem({ ...d, _type: d.record_type || 'duplicate' })}
                      className={`p-4 cursor-pointer hover:bg-gray-50 transition-colors ${selectedItem?.id === d.id ? 'bg-blue-50 border-l-4 border-blue-500' : ''}`}
                    >
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-xs font-medium text-gray-500">
                          {d.batch_import?.batch_no || '未知批次'}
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
                      <div className="font-medium text-gray-900 text-sm">
                        {d.incoming_customer_name}
                      </div>
                      <div className="text-xs text-gray-500 mt-1">
                        {d.duplicate_rule_display || DUPLICATE_RULE_MAP[d.duplicate_rule] || d.duplicate_rule}
                      </div>
                      <div className="text-xs text-gray-400 mt-1">
                        现有预警单：{d.existing_risk_warning?.warning_no || '-'}
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}

            {activeTab === 'variances' && (
              <div className="divide-y divide-gray-100">
                {filteredVariances.length === 0 ? (
                  <div className="p-8 text-center text-gray-500">暂无差异记录</div>
                ) : (
                  filteredVariances.map((v) => (
                    <div
                      key={v.id}
                      onClick={() => setSelectedItem({ ...v, _type: v.record_type || 'variance' })}
                      className={`p-4 cursor-pointer hover:bg-gray-50 transition-colors ${selectedItem?.id === v.id ? 'bg-blue-50 border-l-4 border-blue-500' : ''}`}
                    >
                      <div className="flex items-center justify-between mb-2">
                        <span className="px-2 py-0.5 text-xs font-medium bg-orange-100 text-orange-700 rounded">
                          {VARIANCE_TYPE_MAP[v.variance_type] || v.variance_type}
                        </span>
                        {v.resolved ? (
                          <span className={`px-2 py-0.5 text-xs font-medium rounded ${DISPOSITION_COLOR[v.resolution]}`}>
                            {DISPOSITION_MAP[v.resolution] || '已解决'}
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 text-xs font-medium bg-red-100 text-red-700 rounded">
                            待处置
                          </span>
                        )}
                      </div>
                      <div className="font-medium text-gray-900 text-sm">
                        {v.field_name}
                      </div>
                      <div className="text-xs text-gray-500 mt-1 line-clamp-2">
                        {v.description}
                      </div>
                      <div className="text-xs text-gray-400 mt-1">
                        预警单：{v.risk_warning?.warning_no || '-'}
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>

          <div className="lg:col-span-2 p-6">
            {selectedItem ? (
              <div>
                {selectedItem._type === 'duplicate' && (
                  <div className="space-y-6">
                    <div className="flex items-center justify-between">
                      <h3 className="text-lg font-semibold text-gray-900">重复拦截详情</h3>
                      {!selectedItem.disposition && canDispose && (
                        <button
                          onClick={() => handleDispose(selectedItem, 'duplicate')}
                          className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700"
                        >
                          处置
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="block text-sm font-medium text-gray-500 mb-1">匹配规则</label>
                        <p className="text-gray-900">{selectedItem.duplicate_rule_display || DUPLICATE_RULE_MAP[selectedItem.duplicate_rule]}</p>
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-500 mb-1">重复字段值</label>
                        <p className="text-gray-900">{selectedItem.duplicate_field}</p>
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-500 mb-1">所属批次</label>
                        <p className="text-gray-900">{selectedItem.batch_import?.batch_no || '-'}</p>
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-500 mb-1">导入时间</label>
                        <p className="text-gray-900">{selectedItem.created_at}</p>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-6">
                      <div className="bg-blue-50 rounded-lg p-4">
                        <h4 className="text-sm font-semibold text-blue-900 mb-3">现有预警单数据</h4>
                        {selectedItem.existing_risk_warning ? (
                          <div className="space-y-2 text-sm">
                            <div>
                              <span className="text-blue-700">预警编号：</span>
                              <button
                                onClick={() => onSelectWarning && onSelectWarning(selectedItem.existing_risk_warning.id)}
                                className="text-blue-600 hover:underline font-medium"
                              >
                                {selectedItem.existing_risk_warning.warning_no}
                              </button>
                            </div>
                            <div>
                              <span className="text-blue-700">客户名称：</span>
                              <span className="text-gray-900">{selectedItem.existing_risk_warning.customer_name}</span>
                            </div>
                            <div>
                              <span className="text-blue-700">预警类型：</span>
                              <span className="text-gray-900">{selectedItem.existing_risk_warning.warning_type}</span>
                            </div>
                            <div>
                              <span className="text-blue-700">风险等级：</span>
                              <span className="text-gray-900">{selectedItem.existing_risk_warning.warning_level}</span>
                            </div>
                            <div>
                              <span className="text-blue-700">当前状态：</span>
                              <span className="text-gray-900">{selectedItem.existing_risk_warning.status_display}</span>
                            </div>
                            <div className="mt-2">
                              <span className="text-blue-700">证据内容：</span>
                              <p className="text-gray-700 mt-1 bg-white p-2 rounded">{selectedItem.existing_risk_warning.evidence}</p>
                            </div>
                          </div>
                        ) : (
                          <p className="text-gray-500 text-sm">无关联预警单</p>
                        )}
                      </div>

                      <div className="bg-orange-50 rounded-lg p-4">
                        <h4 className="text-sm font-semibold text-orange-900 mb-3">待导入数据</h4>
                        <div className="space-y-2 text-sm">
                          <div>
                            <span className="text-orange-700">客户名称：</span>
                            <span className="text-gray-900">{selectedItem.incoming_customer_name}</span>
                          </div>
                          <div>
                            <span className="text-orange-700">预警类型：</span>
                            <span className="text-gray-900">{selectedItem.incoming_warning_type}</span>
                          </div>
                          <div className="mt-2">
                            <span className="text-orange-700">证据内容：</span>
                            <p className="text-gray-700 mt-1 bg-white p-2 rounded">{selectedItem.incoming_evidence}</p>
                          </div>
                        </div>
                      </div>
                    </div>

                    {selectedItem.disposition && (
                      <div className="bg-gray-50 rounded-lg p-4">
                        <h4 className="text-sm font-semibold text-gray-900 mb-3">处置结果</h4>
                        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
                          <div>
                            <span className="text-gray-500">处置方式：</span>
                            <span className={`ml-2 px-2 py-0.5 text-xs font-medium rounded ${DISPOSITION_COLOR[selectedItem.disposition]}`}>
                              {DISPOSITION_MAP[selectedItem.disposition]}
                            </span>
                          </div>
                          <div>
                            <span className="text-gray-500">处置人：</span>
                            <span className="text-gray-900 font-medium">{selectedItem.disposed_by_name || selectedItem.processed_by_name}</span>
                          </div>
                          <div>
                            <span className="text-gray-500">处置时间：</span>
                            <span className="text-gray-900">{selectedItem.disposed_at || selectedItem.processed_at}</span>
                          </div>
                          <div>
                            <span className="text-gray-500">批次行号：</span>
                            <span className="text-gray-900 font-mono">#{selectedItem.batch_detail_summary?.line_no ?? '-'}</span>
                          </div>
                        </div>
                        {selectedItem.related_warnings_summary && (
                          <div className="mt-3 pt-3 border-t border-gray-200">
                            <div className="grid grid-cols-2 gap-4 text-sm">
                              <div className="flex items-center gap-2">
                                <span className="text-gray-500">处置前预警单：</span>
                                {selectedItem.related_warnings_summary.original_warning_no ? (
                                  <button
                                    onClick={() => {
                                      const rw = selectedItem.existing_risk_warning || selectedItem.risk_warning
                                      if (rw && onSelectWarning) onSelectWarning(rw.id)
                                    }}
                                    className="text-blue-600 hover:underline font-medium"
                                  >
                                    {selectedItem.related_warnings_summary.original_warning_no}
                                  </button>
                                ) : (
                                  <span className="text-gray-400">-</span>
                                )}
                              </div>
                              <div className="flex items-center gap-2">
                                <span className="text-gray-500">处置后预警单：</span>
                                {selectedItem.related_warnings_summary.new_warning_no ? (
                                  <button
                                    onClick={() => {
                                      if (selectedItem.new_risk_warning && onSelectWarning) {
                                        onSelectWarning(selectedItem.new_risk_warning.id)
                                      }
                                    }}
                                    className="text-green-600 hover:underline font-medium"
                                  >
                                    {selectedItem.related_warnings_summary.new_warning_no}
                                  </button>
                                ) : (
                                  <span className="text-gray-900 font-medium">
                                    {selectedItem.related_warnings_summary.original_warning_no || '-'}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {selectedItem.attachments?.length > 0 && (
                      <div>
                        <h4 className="text-sm font-semibold text-gray-900 mb-2">关联附件</h4>
                        <div className="space-y-2">
                          {selectedItem.attachments.map((att) => (
                            <div key={att.id} className="flex items-center gap-2 text-sm text-gray-600 bg-gray-50 px-3 py-2 rounded">
                              <span>📎</span>
                              <span>{att.file_name}</span>
                              <span className="text-gray-400 text-xs">({att.file_type})</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {selectedItem.processing_records?.length > 0 && (
                      <div>
                        <h4 className="text-sm font-semibold text-gray-900 mb-2">关联处理记录</h4>
                        <div className="space-y-2">
                          {selectedItem.processing_records.slice(0, 3).map((pr) => (
                            <div key={pr.id} className="text-sm bg-gray-50 p-3 rounded">
                              <div className="flex justify-between text-gray-500">
                                <span>{pr.action} - {pr.operator_name}</span>
                                <span>{pr.created_at}</span>
                              </div>
                              <p className="text-gray-700 mt-1">{pr.comment}</p>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {selectedItem.audit_notes?.length > 0 && (
                      <div>
                        <h4 className="text-sm font-semibold text-gray-900 mb-2">关联审计备注</h4>
                        <div className="space-y-2">
                          {selectedItem.audit_notes.map((an) => (
                            <div key={an.id} className="text-sm bg-gray-50 p-3 rounded">
                              <div className="flex justify-between text-gray-500">
                                <span>{an.author_name} ({an.author_role_display})</span>
                                <span>{an.created_at}</span>
                              </div>
                              <p className="text-gray-700 mt-1">{an.note}</p>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {selectedItem._type === 'variance' && (
                  <div className="space-y-6">
                    <div className="flex items-center justify-between">
                      <h3 className="text-lg font-semibold text-gray-900">差异记录详情</h3>
                      {!selectedItem.resolved && canDispose && (
                        <button
                          onClick={() => handleDispose(selectedItem, 'variance')}
                          className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700"
                        >
                          处置
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="block text-sm font-medium text-gray-500 mb-1">差异类型</label>
                        <span className="px-2 py-1 text-xs font-medium bg-orange-100 text-orange-700 rounded">
                          {VARIANCE_TYPE_MAP[selectedItem.variance_type] || selectedItem.variance_type}
                        </span>
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-500 mb-1">差异字段</label>
                        <p className="text-gray-900 font-medium">{selectedItem.field_name}</p>
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-500 mb-1">所属批次</label>
                        <p className="text-gray-900">{selectedItem.batch_import?.batch_no || '-'}</p>
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-500 mb-1">发现时间</label>
                        <p className="text-gray-900">{selectedItem.created_at}</p>
                      </div>
                    </div>

                    <div className="bg-gray-50 rounded-lg p-4">
                      <h4 className="text-sm font-semibold text-gray-900 mb-2">差异说明</h4>
                      <p className="text-gray-700">{selectedItem.description}</p>
                    </div>

                    <div className="grid grid-cols-2 gap-6">
                      <div className="bg-red-50 rounded-lg p-4">
                        <h4 className="text-sm font-semibold text-red-900 mb-3">原值（系统现有）</h4>
                        <div className="bg-white p-3 rounded text-gray-900">
                          {selectedItem.old_value || '-'}
                        </div>
                      </div>
                      <div className="bg-green-50 rounded-lg p-4">
                        <h4 className="text-sm font-semibold text-green-900 mb-3">新值（待导入）</h4>
                        <div className="bg-white p-3 rounded text-gray-900">
                          {selectedItem.new_value || '-'}
                        </div>
                      </div>
                    </div>

                    {selectedItem.risk_warning && (
                      <div>
                        <h4 className="text-sm font-semibold text-gray-900 mb-2">关联预警单</h4>
                        <div className="bg-blue-50 p-4 rounded-lg">
                          <div className="flex items-center gap-4">
                            <div>
                              <span className="text-sm text-blue-700">预警编号：</span>
                              <button
                                onClick={() => onSelectWarning && onSelectWarning(selectedItem.risk_warning.id)}
                                className="text-blue-600 hover:underline font-medium"
                              >
                                {selectedItem.risk_warning.warning_no}
                              </button>
                            </div>
                            <div>
                              <span className="text-sm text-blue-700">客户名称：</span>
                              <span className="text-gray-900">{selectedItem.risk_warning.customer_name}</span>
                            </div>
                            <div>
                              <span className="text-sm text-blue-700">当前状态：</span>
                              <span className="text-gray-900">{selectedItem.risk_warning.status_display}</span>
                            </div>
                          </div>
                        </div>
                      </div>
                    )}

                    {selectedItem.resolved && (
                      <div className="bg-gray-50 rounded-lg p-4">
                        <h4 className="text-sm font-semibold text-gray-900 mb-3">处置结果</h4>
                        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
                          <div>
                            <span className="text-gray-500">处置方式：</span>
                            <span className={`ml-2 px-2 py-0.5 text-xs font-medium rounded ${DISPOSITION_COLOR[selectedItem.resolution]}`}>
                              {DISPOSITION_MAP[selectedItem.resolution]}
                            </span>
                          </div>
                          <div>
                            <span className="text-gray-500">处置人：</span>
                            <span className="text-gray-900 font-medium">{selectedItem.disposed_by_name || selectedItem.resolved_by_name}</span>
                          </div>
                          <div>
                            <span className="text-gray-500">处置时间：</span>
                            <span className="text-gray-900">{selectedItem.disposed_at || selectedItem.resolved_at}</span>
                          </div>
                          <div>
                            <span className="text-gray-500">批次行号：</span>
                            <span className="text-gray-900 font-mono">#{selectedItem.batch_detail_summary?.line_no ?? '-'}</span>
                          </div>
                        </div>
                        {selectedItem.related_warnings_summary && (
                          <div className="mt-3 pt-3 border-t border-gray-200">
                            <div className="grid grid-cols-2 gap-4 text-sm">
                              <div className="flex items-center gap-2">
                                <span className="text-gray-500">处置前预警单：</span>
                                {selectedItem.related_warnings_summary.original_warning_no ? (
                                  <button
                                    onClick={() => {
                                      if (selectedItem.risk_warning && onSelectWarning) {
                                        onSelectWarning(selectedItem.risk_warning.id)
                                      }
                                    }}
                                    className="text-blue-600 hover:underline font-medium"
                                  >
                                    {selectedItem.related_warnings_summary.original_warning_no}
                                  </button>
                                ) : (
                                  <span className="text-gray-400">-</span>
                                )}
                              </div>
                              <div className="flex items-center gap-2">
                                <span className="text-gray-500">处置后预警单：</span>
                                <span className="text-gray-900 font-medium">
                                  {selectedItem.related_warnings_summary.original_warning_no || '-'}
                                </span>
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {selectedItem.attachments?.length > 0 && (
                      <div>
                        <h4 className="text-sm font-semibold text-gray-900 mb-2">关联附件</h4>
                        <div className="space-y-2">
                          {selectedItem.attachments.map((att) => (
                            <div key={att.id} className="flex items-center gap-2 text-sm text-gray-600 bg-gray-50 px-3 py-2 rounded">
                              <span>📎</span>
                              <span>{att.file_name}</span>
                              <span className="text-gray-400 text-xs">({att.file_type})</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center h-64 text-gray-500">
                <div className="text-5xl mb-3">🔍</div>
                <p>请从左侧选择一条记录查看详情</p>
              </div>
            )}
          </div>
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
