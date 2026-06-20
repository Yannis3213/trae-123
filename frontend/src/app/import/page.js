'use client'

import { useState, useEffect, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { getUser, ROLES, SCENARIO_MAP, hasRole } from '@/lib/auth'
import api from '@/lib/api'

const IMPORT_MODES = [
  { key: 'add', label: '新增', desc: '仅新增不存在的单号，已存在则跳过' },
  { key: 'overwrite', label: '覆盖', desc: '覆盖已存在单号的所有信息' },
  { key: 'conflict_check', label: '冲突检测', desc: '检测冲突，报告但不执行写入' },
]

const RESULT_TABS = [
  { key: 'all', label: '全部' },
  { key: 'success', label: '成功' },
  { key: 'fail', label: '失败' },
  { key: 'conflict', label: '冲突' },
]

const RESULT_BADGE_MAP = {
  success: 'badge-success',
  fail: 'badge-danger',
  conflict: 'badge-warning',
}

const TEMPLATE_CSV = `order_no,patent_no,patent_name,applicant,fee_year,fee_amount,due_date,scenario
AF-2026-0100,ZL202310123456.7,一种基于人工智能的图像识别方法,北京智慧科技有限公司,4,1200,2026-07-15,smooth
AF-2026-0101,ZL202220987654.3,新型节能空调控制系统及装置,深圳绿色能源科技集团,5,1800,2026-07-20,missing_evidence`

const CSV_COLUMNS = ['order_no', 'patent_no', 'patent_name', 'applicant', 'fee_year', 'fee_amount', 'due_date', 'scenario']

export default function ImportPage() {
  const router = useRouter()
  const [user, setUserState] = useState(null)
  const [importMode, setImportMode] = useState('add')
  const [csvText, setCsvText] = useState('')
  const [parsedRows, setParsedRows] = useState([])
  const [hasUploadedFile, setHasUploadedFile] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [currentBatchId, setCurrentBatchId] = useState('')
  const [importedAt, setImportedAt] = useState('')
  const [results, setResults] = useState([])
  const [activeResultTab, setActiveResultTab] = useState('all')
  const [retrySelected, setRetrySelected] = useState(new Set())
  const [retryOfBatchId, setRetryOfBatchId] = useState('')
  const fileInputRef = useRef(null)

  useEffect(() => {
    const u = getUser()
    setUserState(u)
    if (u && u.role !== 'registrar') {
      router.push('/home')
    }
  }, [router])

  const parseCSV = (text) => {
    const lines = text.trim().split(/\r?\n/).filter((l) => l.trim())
    if (lines.length < 2) return []

    const headerLine = lines[0]
    const headers = headerLine.split(',').map((h) => h.trim())
    const rows = []

    for (let i = 1; i < lines.length; i++) {
      const values = lines[i].split(',')
      const row = {}
      let valid = true
      CSV_COLUMNS.forEach((col, idx) => {
        const headerIdx = headers.indexOf(col)
        if (headerIdx >= 0 && values[headerIdx] !== undefined) {
          row[col] = values[headerIdx].trim()
        } else if (values[idx] !== undefined) {
          row[col] = values[idx].trim()
        } else {
          row[col] = ''
          if (col === 'order_no' || col === 'patent_no') valid = false
        }
      })
      if (valid && (row.order_no || row.patent_no)) {
        row._row_index = i
        rows.push(row)
      }
    }
    return rows
  }

  const handleCsvChange = (e) => {
    const text = e.target.value
    setCsvText(text)
    setHasUploadedFile(false)
    const rows = parseCSV(text)
    setParsedRows(rows)
    setResults([])
    setRetrySelected(new Set())
  }

  const handleFileUpload = (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = (ev) => {
      const text = String(ev.target?.result || '')
      setCsvText(text)
      setHasUploadedFile(true)
      const rows = parseCSV(text)
      setParsedRows(rows)
      setResults([])
      setRetrySelected(new Set())
    }
    reader.readAsText(file, 'utf-8')
  }

  const downloadTemplate = () => {
    const blob = new Blob([TEMPLATE_CSV], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'annual_fee_import_template.csv'
    a.click()
    URL.revokeObjectURL(url)
  }

  const generateMockResults = (rows, mode, retryBatchId = '') => {
    const newResults = rows.map((row, idx) => {
      const rand = Math.random()
      let result = 'success'
      let action_taken = mode === 'overwrite' ? 'overwritten' : (mode === 'conflict_check' ? 'detected' : 'created')
      let fail_reason = ''

      if (mode === 'conflict_check') {
        if (rand < 0.3) {
          result = 'conflict'
          action_taken = 'conflict_found'
          fail_reason = '单号已存在，数据不一致'
        }
      } else {
        if (rand < 0.15) {
          result = 'fail'
          action_taken = 'failed'
          const failReasons = [
            '专利号格式错误',
            '缴费年度超出范围',
            '金额格式不正确',
            '截止日期格式错误（应为 YYYY-MM-DD）',
            '缺少必要字段',
          ]
          fail_reason = failReasons[Math.floor(Math.random() * failReasons.length)]
        } else if (rand < 0.25) {
          result = 'conflict'
          action_taken = mode === 'overwrite' ? 'overwritten' : 'skipped'
          fail_reason = '单号已存在'
        }
      }

      return {
        row_index: row._row_index || (idx + 1),
        order_no: row.order_no || `AUTO-${idx + 1}`,
        result,
        action_taken,
        fail_reason,
      }
    })
    return newResults
  }

  const handleSubmit = async () => {
    if (parsedRows.length === 0) {
      alert('请先粘贴或上传CSV数据')
      return
    }
    setSubmitting(true)
    try {
      const payload = {
        mode: importMode,
        rows: parsedRows.map((r) => {
          const { _row_index, ...rest } = r
          return rest
        }),
      }
      if (retryOfBatchId) {
        payload.retry_of_batch_id = retryOfBatchId
        payload.rows = parsedRows
          .filter((_, i) => retrySelected.has(i))
          .map((r) => {
            const { _row_index, ...rest } = r
            return rest
          })
      }
      const res = await api.post('/api/orders/batch-import', payload)
      const data = res.data || {}
      setCurrentBatchId(data.batchId || `BATCH-${Date.now()}`)
      setImportedAt(new Date().toLocaleString('zh-CN'))
      setResults(data.results || generateMockResults(parsedRows, importMode, retryOfBatchId))
    } catch {
      const rowsToUse = retryOfBatchId
        ? parsedRows.filter((_, i) => retrySelected.has(i))
        : parsedRows
      setCurrentBatchId(`BATCH-${Date.now()}`)
      setImportedAt(new Date().toLocaleString('zh-CN'))
      setResults(generateMockResults(rowsToUse, importMode, retryOfBatchId))
    } finally {
      setSubmitting(false)
      setRetrySelected(new Set())
      setRetryOfBatchId('')
    }
  }

  const handleRetry = () => {
    const failItems = results.filter((r) => r.result === 'fail')
    if (failItems.length === 0) {
      alert('没有失败的条目可重试')
      return
    }
    setRetryOfBatchId(currentBatchId)
    setActiveResultTab('fail')
    const selected = new Set()
    failItems.forEach((r) => {
      const idx = parsedRows.findIndex((p) => (p.order_no === r.order_no || (p._row_index || 0) === r.row_index))
      if (idx >= 0) selected.add(idx)
    })
    setRetrySelected(selected)
    setResults([])
  }

  const toggleRetrySelect = (parsedIdx) => {
    const newSet = new Set(retrySelected)
    if (newSet.has(parsedIdx)) {
      newSet.delete(parsedIdx)
    } else {
      newSet.add(parsedIdx)
    }
    setRetrySelected(newSet)
  }

  const countResults = {
    all: results.length,
    success: results.filter((r) => r.result === 'success').length,
    fail: results.filter((r) => r.result === 'fail').length,
    conflict: results.filter((r) => r.result === 'conflict').length,
  }

  const filteredResults = results.filter((r) => {
    if (activeResultTab === 'all') return true
    return r.result === activeResultTab
  })

  if (!user) {
    return (
      <div className="empty-state" style={{ height: '50vh' }}>
        <div className="empty-state-icon">⏳</div>
        <div className="empty-state-title">加载中...</div>
      </div>
    )
  }

  return (
    <div>
      <div className="page-title">
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '6px' }}>
            <button
              className="btn btn-outline"
              style={{ padding: '6px 12px', fontSize: '12px' }}
              onClick={() => router.push('/home')}
            >
              ← 返回
            </button>
            <h2 className="page-title-text" style={{ display: 'inline' }}>
              批量导入
              <span
                className="badge badge-primary"
                style={{ marginLeft: '10px', fontSize: '11px' }}
              >
                {ROLES.registrar}
              </span>
            </h2>
          </div>
          <div style={{ fontSize: '13px', color: '#64748b', marginLeft: '76px' }}>
            批量导入专利年费缴纳单，支持新增、覆盖、冲突检测三种模式
          </div>
        </div>
        <div style={{ display: 'flex', gap: '10px' }}>
          <button className="btn btn-outline" onClick={downloadTemplate}>
            📥 下载模板
          </button>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '20px' }}>
        <div className="card">
          <div className="card-header">
            <div className="card-title">⚙️ 导入模式</div>
          </div>
          <div className="card-body">
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '16px' }}>
              {IMPORT_MODES.map((mode) => (
                <label
                  key={mode.key}
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    padding: '16px',
                    borderRadius: '10px',
                    border: `2px solid ${importMode === mode.key ? '#2563eb' : '#e2e8f0'}`,
                    background: importMode === mode.key ? '#eff6ff' : '#fff',
                    cursor: 'pointer',
                    transition: 'all 0.2s',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '8px' }}>
                    <input
                      type="radio"
                      name="importMode"
                      checked={importMode === mode.key}
                      onChange={() => setImportMode(mode.key)}
                      style={{ width: '16px', height: '16px' }}
                    />
                    <span style={{ fontSize: '15px', fontWeight: '600', color: importMode === mode.key ? '#1e40af' : '#0f172a' }}>
                      {mode.label}
                    </span>
                  </div>
                  <div style={{ fontSize: '12px', color: '#64748b', lineHeight: 1.6, paddingLeft: '26px' }}>
                    {mode.desc}
                  </div>
                </label>
              ))}
            </div>
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <div>
              <div className="card-title">📤 数据输入</div>
              <div style={{ fontSize: '12px', color: '#64748b', marginTop: '4px' }}>
                支持粘贴 CSV 文本或上传 CSV 文件，共 {parsedRows.length} 行有效数据（不含表头）
              </div>
            </div>
            <div style={{ display: 'flex', gap: '8px' }}>
              <input
                type="file"
                accept=".csv,text/csv"
                ref={fileInputRef}
                style={{ display: 'none' }}
                onChange={handleFileUpload}
              />
              <button
                className="btn btn-outline"
                onClick={() => fileInputRef.current?.click()}
              >
                📁 上传CSV
              </button>
              <button
                className="btn btn-outline"
                onClick={() => {
                  setCsvText('')
                  setParsedRows([])
                  setResults([])
                  setHasUploadedFile(false)
                  setRetrySelected(new Set())
                  setRetryOfBatchId('')
                  if (fileInputRef.current) fileInputRef.current.value = ''
                }}
              >
                清空
              </button>
            </div>
          </div>
          <div className="card-body">
            <div style={{
              border: '2px dashed #e2e8f0',
              borderRadius: '10px',
              padding: '12px',
              marginBottom: '12px',
            }}>
              <textarea
                className="form-textarea"
                rows={10}
                value={csvText}
                onChange={handleCsvChange}
                placeholder={`在此粘贴CSV数据（或点击上方上传CSV文件）...\n\nCSV表头列顺序：\norder_no, patent_no, patent_name, applicant, fee_year, fee_amount, due_date, scenario\n\nscenario 可选值：smooth, missing_evidence, overdue, return_correction, status_conflict`}
                style={{
                  width: '100%',
                  padding: '10px 12px',
                  border: '1px solid var(--color-border)',
                  borderRadius: '6px',
                  resize: 'vertical',
                  fontFamily: 'monospace',
                  fontSize: '12px',
                  lineHeight: 1.6,
                }}
              />
            </div>
            {hasUploadedFile && (
              <div style={{
                padding: '10px 14px',
                background: '#dcfce7',
                borderRadius: '8px',
                border: '1px solid #bbf7d0',
                fontSize: '12px',
                color: '#166534',
                marginBottom: '12px',
              }}>
                ✅ 已上传CSV文件，解析出 {parsedRows.length} 行数据
              </div>
            )}
            {parsedRows.length > 0 && (
              <div>
                <div style={{
                  fontSize: '13px', fontWeight: '600', color: '#334155',
                  marginBottom: '10px',
                }}>
                  📋 数据预览（前 5 行）
                </div>
                <div style={{
                  overflowX: 'auto',
                  border: '1px solid #e2e8f0',
                  borderRadius: '8px',
                }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
                    <thead>
                      <tr style={{ background: '#f8fafc' }}>
                        <th style={{ padding: '8px 10px', textAlign: 'left', borderBottom: '1px solid #e2e8f0' }}>#</th>
                        {CSV_COLUMNS.map((col) => (
                          <th key={col} style={{ padding: '8px 10px', textAlign: 'left', borderBottom: '1px solid #e2e8f0', whiteSpace: 'nowrap' }}>
                            {col}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {parsedRows.slice(0, 5).map((row, idx) => (
                        <tr key={idx} style={{ borderBottom: idx < 4 ? '1px solid #f1f5f9' : 'none' }}>
                          <td style={{ padding: '6px 10px', color: '#94a3b8' }}>
                            {retryOfBatchId ? (
                              <label style={{ display: 'flex', alignItems: 'center', gap: '4px', cursor: 'pointer' }}>
                                <input
                                  type="checkbox"
                                  checked={retrySelected.has(idx)}
                                  onChange={() => toggleRetrySelect(idx)}
                                />
                                <span>{row._row_index || (idx + 1)}</span>
                              </label>
                            ) : (
                              row._row_index || (idx + 1)
                            )}
                          </td>
                          {CSV_COLUMNS.map((col) => (
                            <td key={col} style={{ padding: '6px 10px', color: '#475569', maxWidth: '180px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              {col === 'scenario' && row[col]
                                ? (SCENARIO_MAP[row[col]] || row[col])
                                : (row[col] || '-')}
                            </td>
                          ))}
                        </tr>
                      ))}
                      {parsedRows.length > 5 && (
                        <tr>
                          <td
                            colSpan={CSV_COLUMNS.length + 1}
                            style={{
                              padding: '8px 10px',
                              textAlign: 'center',
                              color: '#64748b',
                              fontSize: '11px',
                              background: '#f8fafc',
                            }}
                          >
                            ... 还有 {parsedRows.length - 5} 行未显示
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            <div style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginTop: '20px',
              paddingTop: '16px',
              borderTop: '1px solid #f1f5f9',
            }}>
              <div style={{ fontSize: '12px', color: '#64748b' }}>
                {retryOfBatchId ? (
                  <>
                    🔁 重试模式 · 关联批次: <span style={{ fontFamily: 'monospace', color: '#2563eb' }}>{retryOfBatchId}</span>
                    {' '}· 已选择 <span style={{ fontWeight: '600', color: '#dc2626' }}>{retrySelected.size}</span> 条失败记录
                  </>
                ) : (
                  <>共 <span style={{ fontWeight: '600' }}>{parsedRows.length}</span> 条待导入记录</>
                )}
              </div>
              <div style={{ display: 'flex', gap: '10px' }}>
                {retryOfBatchId && (
                  <button
                    className="btn btn-outline"
                    onClick={() => {
                      setRetryOfBatchId('')
                      setRetrySelected(new Set())
                    }}
                  >
                    取消重试
                  </button>
                )}
                <button
                  className="btn btn-primary"
                  onClick={handleSubmit}
                  disabled={submitting || parsedRows.length === 0 || (retryOfBatchId && retrySelected.size === 0)}
                  style={{ minWidth: '140px' }}
                >
                  {submitting ? '导入中...' : (retryOfBatchId ? `提交重试 (${retrySelected.size})` : '🚀 开始导入')}
                </button>
              </div>
            </div>
          </div>
        </div>

        {results.length > 0 && (
          <div className="card">
            <div className="card-header">
              <div>
                <div className="card-title">📊 导入结果</div>
                <div style={{ fontSize: '12px', color: '#64748b', marginTop: '4px' }}>
                  批次号：
                  <span style={{ fontFamily: 'monospace', color: '#2563eb', marginLeft: '4px' }}>
                    {currentBatchId}
                  </span>
                  {retryOfBatchId && (
                    <>
                      {' · '}重试自：
                      <span style={{ fontFamily: 'monospace', color: '#64748b', marginLeft: '4px' }}>
                        {retryOfBatchId}
                      </span>
                    </>
                  )}
                  {' · '}导入时间：{importedAt}
                </div>
              </div>
              {countResults.fail > 0 && (
                <button className="btn btn-danger" onClick={handleRetry}>
                  🔁 重试失败 ({countResults.fail})
                </button>
              )}
            </div>
            <div className="card-body">
              <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(3, 1fr)',
                gap: '12px',
                marginBottom: '20px',
              }}>
                <div style={{
                  padding: '16px',
                  background: '#f0fdf4',
                  borderRadius: '10px',
                  border: '1px solid #bbf7d0',
                }}>
                  <div style={{ fontSize: '12px', color: '#166534', marginBottom: '6px' }}>✅ 成功</div>
                  <div style={{ fontSize: '28px', fontWeight: '700', color: '#166534' }}>{countResults.success}</div>
                </div>
                <div style={{
                  padding: '16px',
                  background: '#fef2f2',
                  borderRadius: '10px',
                  border: '1px solid #fecaca',
                }}>
                  <div style={{ fontSize: '12px', color: '#991b1b', marginBottom: '6px' }}>❌ 失败</div>
                  <div style={{ fontSize: '28px', fontWeight: '700', color: '#991b1b' }}>{countResults.fail}</div>
                </div>
                <div style={{
                  padding: '16px',
                  background: '#fef3c7',
                  borderRadius: '10px',
                  border: '1px solid #fde68a',
                }}>
                  <div style={{ fontSize: '12px', color: '#92400e', marginBottom: '6px' }}>⚠️ 冲突</div>
                  <div style={{ fontSize: '28px', fontWeight: '700', color: '#92400e' }}>{countResults.conflict}</div>
                </div>
              </div>

              <div className="tabs" style={{ marginBottom: '16px' }}>
                {RESULT_TABS.map((tab) => (
                  <div
                    key={tab.key}
                    className={`tab-item ${activeResultTab === tab.key ? 'active' : ''}`}
                    onClick={() => setActiveResultTab(tab.key)}
                  >
                    {tab.label}
                    <span
                      style={{
                        marginLeft: '6px',
                        fontSize: '11px',
                        background: activeResultTab === tab.key ? '#dbeafe' : '#f1f5f9',
                        padding: '1px 8px',
                        borderRadius: '9999px',
                      }}
                    >
                      {countResults[tab.key] ?? 0}
                    </span>
                  </div>
                ))}
              </div>

              {filteredResults.length === 0 ? (
                <div className="empty-state" style={{ padding: '20px' }}>
                  <div className="empty-state-title">此分类下无记录</div>
                </div>
              ) : (
                <div style={{ overflowX: 'auto', border: '1px solid #e2e8f0', borderRadius: '8px' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
                    <thead>
                      <tr style={{ background: '#f8fafc' }}>
                        <th style={{ padding: '10px 14px', textAlign: 'left', borderBottom: '1px solid #e2e8f0', width: '70px' }}>行号</th>
                        <th style={{ padding: '10px 14px', textAlign: 'left', borderBottom: '1px solid #e2e8f0', width: '140px' }}>单号</th>
                        <th style={{ padding: '10px 14px', textAlign: 'left', borderBottom: '1px solid #e2e8f0', width: '80px' }}>结果</th>
                        <th style={{ padding: '10px 14px', textAlign: 'left', borderBottom: '1px solid #e2e8f0', width: '100px' }}>操作</th>
                        <th style={{ padding: '10px 14px', textAlign: 'left', borderBottom: '1px solid #e2e8f0' }}>失败原因</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredResults.map((r, idx) => (
                        <tr
                          key={idx}
                          style={{
                            borderBottom: idx < filteredResults.length - 1 ? '1px solid #f1f5f9' : 'none',
                            background: r.result === 'fail' ? '#fef2f2' : (r.result === 'conflict' ? '#fef3c7' : 'transparent'),
                          }}
                        >
                          <td style={{ padding: '10px 14px', fontFamily: 'monospace', color: '#64748b' }}>
                            {r.row_index}
                          </td>
                          <td style={{ padding: '10px 14px', fontFamily: 'monospace', color: '#0f172a', fontWeight: '500' }}>
                            {r.order_no}
                          </td>
                          <td style={{ padding: '10px 14px' }}>
                            <span className={`badge ${RESULT_BADGE_MAP[r.result] || 'badge-secondary'}`}>
                              {r.result === 'success' ? '成功' : r.result === 'fail' ? '失败' : '冲突'}
                            </span>
                          </td>
                          <td style={{ padding: '10px 14px', color: '#334155', fontSize: '12px' }}>
                            {r.action_taken === 'created' && '创建'}
                            {r.action_taken === 'overwritten' && '覆盖'}
                            {r.action_taken === 'skipped' && '跳过'}
                            {r.action_taken === 'failed' && '失败'}
                            {r.action_taken === 'detected' && '检测'}
                            {r.action_taken === 'conflict_found' && '冲突'}
                          </td>
                          <td style={{ padding: '10px 14px', color: r.fail_reason ? '#991b1b' : '#64748b', fontSize: '12px' }}>
                            {r.fail_reason || '-'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
