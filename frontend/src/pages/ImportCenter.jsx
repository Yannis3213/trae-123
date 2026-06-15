import { h } from 'preact'
import { useEffect, useState, useRef } from 'preact/hooks'
import api from '../utils/api.js'

export default function ImportCenter({ user }) {
  const [activeTab, setActiveTab] = useState('upload')
  const [file, setFile] = useState(null)
  const [preview, setPreview] = useState(null)
  const [loading, setLoading] = useState(false)
  const [importResult, setImportResult] = useState(null)
  const [importLoading, setImportLoading] = useState(false)
  const fileRef = useRef(null)

  const [batches, setBatches] = useState([])
  const [page, setPage] = useState(1)
  const [batchTotal, setBatchTotal] = useState(0)
  const [batchLoading, setBatchLoading] = useState(false)

  useEffect(() => {
    if (activeTab === 'history') loadBatches()
  }, [activeTab, page])

  const loadBatches = async () => {
    setBatchLoading(true)
    try {
      const res = await api.listBatches({ page, pageSize: 10 })
      setBatches(res.list || [])
      setBatchTotal(res.total || 0)
    } catch (e) {} finally { setBatchLoading(false) }
  }

  const handleFile = async (e) => {
    const f = e.target.files?.[0]
    if (!f) return
    if (!f.name.toLowerCase().endsWith('.csv')) {
      alert('请上传 CSV 文件')
      return
    }
    setFile(f)
    setPreview(null)
    setImportResult(null)

    setLoading(true)
    try {
      const formData = new FormData()
      formData.append('file', f)
      const res = await api.previewImport(formData)
      setPreview(res)
    } catch (e) {
      alert('预览失败：' + e.message)
    } finally {
      setLoading(false)
    }
  }

  const handleConfirmImport = async () => {
    if (!preview) return
    setImportLoading(true)
    try {
      const res = await api.confirmImport({
        rows: preview.rows,
        batchNo: preview.batchNo,
      })
      setImportResult(res)
    } catch (e) {
      alert('导入失败：' + e.message)
    } finally {
      setImportLoading(false)
    }
  }

  const downloadTemplate = async () => {
    try {
      const res = await api.downloadTemplate()
      const blob = await res.blob()
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = 'service_order_import_template.csv'
      a.click()
      URL.revokeObjectURL(url)
    } catch (e) {
      alert('下载失败：' + e.message)
    }
  }

  return (
    <div>
      <div class="breadcrumb">
        <span>🏠 首页</span>
        <span class="breadcrumb-sep">/</span>
        <span class="breadcrumb-current">批量导入中心</span>
      </div>

      <div class="page-title">📥 批量导入会员服务单</div>

      <div class="tabs">
        <div class={`tab ${activeTab === 'upload' ? 'active' : ''}`} onClick={() => setActiveTab('upload')}>
          📤 导入
        </div>
        <div class={`tab ${activeTab === 'history' ? 'active' : ''}`} onClick={() => setActiveTab('history')}>
          📜 导入批次 ({batchTotal})
        </div>
      </div>

      {activeTab === 'upload' && (
        <div>
          {/* 导入说明 */}
          <div class="card mb-4">
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 16 }}>
              <div style={{ padding: 16, background: '#e6f7ff', borderRadius: 8, border: '1px solid #91d5ff' }}>
                <div style={{ fontSize: 16, fontWeight: 600, marginBottom: 8, color: '#096dd9' }}>1️⃣ 准备数据</div>
                <div class="text-sm" style={{ lineHeight: 1.8 }}>
                  点击下载 CSV 模板，按格式填写会员服务单数据。必填字段：订单号、会员编号、门店、服务类型、金额。
                </div>
              </div>
              <div style={{ padding: 16, background: '#f6ffed', borderRadius: 8, border: '1px solid #b7eb8f' }}>
                <div style={{ fontSize: 16, fontWeight: 600, marginBottom: 8, color: '#389e0d' }}>2️⃣ 预览校验</div>
                <div class="text-sm" style={{ lineHeight: 1.8 }}>
                  上传后系统自动校验：会员是否存在、服务类型是否有效、金额是否合法、订单号是否重复。
                </div>
              </div>
              <div style={{ padding: 16, background: '#fffbe6', borderRadius: 8, border: '1px solid #ffe58f' }}>
                <div style={{ fontSize: 16, fontWeight: 600, marginBottom: 8, color: '#d48806' }}>3️⃣ 确认导入</div>
                <div class="text-sm" style={{ lineHeight: 1.8 }}>
                  部分成功：失败记录进入失败查询，成功记录状态为待核验。请前往服务单队列核验后推进状态。
                </div>
              </div>
            </div>
          </div>

          {/* 上传区域 */}
          <div class="card mb-4">
            <div class="font-bold text-lg mb-4">📂 上传文件</div>
            <div
              style={{
                padding: 60,
                border: '2px dashed #d9d9d9',
                borderRadius: 12,
                textAlign: 'center',
                cursor: 'pointer',
                background: file ? '#e6f7ff' : '#fafafa',
                borderColor: file ? '#1890ff' : '#d9d9d9',
              }}
              onClick={() => fileRef.current?.click()}
            >
              <div style={{ fontSize: 48, marginBottom: 12 }}>{file ? '✅' : '📁'}</div>
              <div style={{ fontSize: 16, fontWeight: 600, marginBottom: 8 }}>
                {file ? file.name : '点击或拖拽上传 CSV 文件'}
              </div>
              <div class="text-sm text-secondary">
                {file ? `${(file.size / 1024).toFixed(2)} KB · 点击重新选择` : '支持 .csv 格式，最大 10MB'}
              </div>
              <input
                ref={fileRef}
                type="file"
                accept=".csv"
                style={{ display: 'none' }}
                onChange={handleFile}
              />
            </div>
            <div style={{ marginTop: 16, textAlign: 'center' }}>
              <button class="btn" onClick={downloadTemplate}>
                📋 下载导入模板
              </button>
            </div>
          </div>

          {/* 预览结果 */}
          {loading && (
            <div class="card">
              <div class="empty">正在校验数据...
              </div>
            </div>
          )}

          {!loading && preview && (
            <div>
              {importResult ? (
                <div class="card">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
                    <div class="font-bold text-lg">
                      {importResult.failCount === 0 ? '✅ 导入成功' : importResult.successCount > 0 ? '⚠️ 部分成功' : '❌ 导入失败'}
                    </div>
                    <div>
                      <button
                        class="btn btn-primary"
                        onClick={() => window.location.hash = '/orders'}
                      >前往服务单队列 →
                      </button>
                      {importResult.failCount > 0 && (
                        <button
                          class="btn btn-danger"
                          style={{ marginLeft: 8 }}
                          onClick={() => window.location.hash = `/import/batches/${importResult.batchNo}`}
                        >查看失败明细 →
                        </button>
                      )}
                    </div>
                  </div>

                  <div class="alert alert-info mb-4" style={{ whiteSpace: 'pre-wrap' }}>
                    <div>📢 {importResult.message}</div>
                    <div class="text-sm mt-2" style={{ lineHeight: 2 }}>
                      批次号：<strong class="text-primary">{importResult.batchNo}</strong>
                    </div>
                    <div class="text-sm mt-1" style={{ lineHeight: 2 }}>
                      下一步：{importResult.nextAction?.tip}
                    </div>
                  </div>

                  <div class="grid grid-cols-3 gap-4 mb-4">
                    <div style={{ padding: 16, background: '#fafafa', borderRadius: 8, textAlign: 'center' }}>
                      <div class="text-sm text-secondary mb-1">总计</div>
                      <div style={{ fontSize: 28, fontWeight: 700 }}>{importResult.total}</div>
                    </div>
                    <div style={{ padding: 16, background: '#f6ffed', borderRadius: 8, textAlign: 'center' }}>
                      <div class="text-sm text-secondary mb-1">成功</div>
                      <div style={{ fontSize: 28, fontWeight: 700, color: '#52c41a' }}>{importResult.success}</div>
                    </div>
                    <div style={{ padding: 16, background: '#fff2f0', borderRadius: 8, textAlign: 'center' }}>
                      <div class="text-sm text-secondary mb-1">失败</div>
                      <div style={{ fontSize: 28, fontWeight: 700, color: '#ff4d4f' }}>{importResult.fail}</div>
                    </div>
                  </div>

                  {importResult.failList && importResult.failList.length > 0 && (
                    <div>
                      <div class="font-bold mb-3 text-danger">失败明细</div>
                      <div style={{ maxHeight: 300, overflowY: 'auto', border: '1px solid #f0f0f0', borderRadius: 8 }}>
                        <table style={{ fontSize: 12 }}>
                          <thead style={{ position: 'sticky', top: 0, background: '#fafafa' }}>
                            <tr>
                              <th style={{ padding: '8px 12px', textAlign: 'left' }}>行号</th>
                              <th style={{ padding: '8px 12px', textAlign: 'left' }}>订单号</th>
                              <th style={{ padding: '8px 12px', textAlign: 'left' }}>会员</th>
                              <th style={{ padding: '8px 12px', textAlign: 'left' }}>失败原因</th>
                            </tr>
                          </thead>
                          <tbody>
                            {importResult.failList.map((f, i) => (
                              <tr key={i} style={{ borderBottom: '1px solid #f0f0f0' }}>
                                <td style={{ padding: '6px 12px' }}>第{f.rowIndex}行</td>
                                <td style={{ padding: '6px 12px' }}>{f.orderNo}</td>
                                <td style={{ padding: '6px 12px' }}>{f.memberNo}</td>
                                <td style={{ padding: '6px 12px', color: '#ff4d4f' }}>{f.errorReason}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

                  <div style={{ marginTop: 20, textAlign: 'center' }}>
                    <button
                      class="btn"
                      onClick={() => {
                        setFile(null)
                        setPreview(null)
                        setImportResult(null)
                        if (fileRef.current) fileRef.current.value = ''
                      }}
                    >
                      🔄 重新导入
                    </button>
                  </div>
                </div>
              ) : (
                <div class="card">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
                    <div class="font-bold text-lg">🔍 预览校验结果</div>
                    <div style={{ display: 'flex', gap: 16, alignItems: 'center' }}>
                      <span class="tag tag-default">批次 {preview.batchNo}</span>
                      <span class="tag tag-info">导入人 {preview.importedBy}</span>
                    </div>
                  </div>

                  {preview.warnings && preview.warnings.length > 0 && (
                    <div class="alert alert-warning mb-4">
                      <span>⚠️</span>
                      <div>
                        {preview.warnings.map((w, i) => (
                          <div key={i}>{w}</div>
                        ))}
                      </div>
                    </div>
                  )}

                  <div class="grid grid-cols-3 gap-4 mb-4">
                    <div style={{ padding: 16, background: '#e6f7ff', borderRadius: 8, textAlign: 'center' }}>
                      <div class="text-sm text-secondary mb-1">总计</div>
                      <div style={{ fontSize: 28, fontWeight: 700, color: '#1890ff' }}>{preview.total}</div>
                    </div>
                    <div style={{ padding: 16, background: '#f6ffed', borderRadius: 8, textAlign: 'center' }}>
                      <div class="text-sm text-secondary mb-1">校验通过</div>
                      <div style={{ fontSize: 28, fontWeight: 700, color: '#52c41a' }}>{preview.success}</div>
                    </div>
                    <div style={{ padding: 16, background: '#fff2f0', borderRadius: 8, textAlign: 'center' }}>
                      <div class="text-sm text-secondary mb-1">校验失败</div>
                      <div style={{ fontSize: 28, fontWeight: 700, color: '#ff4d4f' }}>{preview.fail}</div>
                    </div>
                  </div>

                  <div style={{ marginBottom: 16 }}>
                    <div class="font-medium mb-2">数据明细</div>
                    <div style={{ maxHeight: 360, overflow: 'auto', border: '1px solid #f0f0f0', borderRadius: 8 }}>
                      <table style={{ fontSize: 12, minWidth: 900 }}>
                        <thead style={{ position: 'sticky', top: 0, background: '#fafafa', zIndex: 1 }}>
                          <tr>
                            <th style={{ padding: '8px 12px', textAlign: 'left', width: 60 }}>行号</th>
                            <th style={{ padding: '8px 12px', textAlign: 'left' }}>订单号</th>
                            <th style={{ padding: '8px 12px', textAlign: 'left' }}>会员</th>
                            <th style={{ padding: '8px 12px', textAlign: 'left' }}>门店</th>
                            <th style={{ padding: '8px 12px', textAlign: 'left' }}>服务</th>
                            <th style={{ padding: '8px 12px', textAlign: 'right' }}>金额</th>
                            <th style={{ padding: '8px 12px', textAlign: 'left' }}>责任人</th>
                            <th style={{ padding: '8px 12px', textAlign: 'left' }}>校验结果</th>
                          </tr>
                        </thead>
                        <tbody>
                          {preview.rows?.map((r, i) => (
                            <tr key={i} style={{
                              background: r.Errors?.length > 0 ? '#fff2f0' : '#fff',
                              borderBottom: '1px solid #f0f0f0',
                            }}>
                              <td style={{ padding: '6px 12px' }}>{r.RowIndex}</td>
                              <td style={{ padding: '6px 12px', fontWeight: 500 }}>{r.OrderNo}</td>
                              <td style={{ padding: '6px 12px' }}>{r.MemberNo} {r.MemberName}</td>
                              <td style={{ padding: '6px 12px' }}>{r.Clinic}</td>
                              <td style={{ padding: '6px 12px' }}>{r.ServiceType}</td>
                              <td style={{ padding: '6px 12px', textAlign: 'right' }}>¥{r.Amount?.toFixed(2)}</td>
                              <td style={{ padding: '6px 12px' }}>{r.Responsible || '-'}</td>
                              <td style={{ padding: '6px 12px' }}>
                                {r.Errors?.length > 0 ? (
                                  <div>
                                    <span class="tag tag-danger">失败</span>
                                    <div class="text-xs text-danger mt-1" style={{ whiteSpace: 'nowrap' }}>
                                      {r.Errors.join('；')}
                                    </div>
                                  </div>
                                ) : (
                                  <span class="tag tag-success">通过</span>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  <div style={{ textAlign: 'right' }}>
                    <button
                      class="btn"
                      onClick={() => {
                        setFile(null)
                        setPreview(null)
                        if (fileRef.current) fileRef.current.value = ''
                      }}
                    >重新选择</button>
                    <button
                      class="btn btn-primary"
                      style={{ marginLeft: 8 }}
                      onClick={handleConfirmImport}
                      disabled={preview.success === 0 || importLoading}
                    >
                      {importLoading ? '导入中...' : `确认导入 (${preview.success} 条)`}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {activeTab === 'history' && (
        <div class="card">
          <div class="font-bold text-lg mb-4">📜 导入批次记录</div>
          {batchLoading ? (
            <div class="empty">加载中...</div>
          ) : batches.length === 0 ? (
            <div class="empty">暂无批次记录</div>
          ) : (
            <div>
              <table>
                <thead>
                  <tr>
                    <th>批次号</th>
                    <th>导入时间</th>
                    <th>导入人</th>
                    <th style={{ textAlign: 'center' }}>总数</th>
                    <th style={{ textAlign: 'center' }}>成功</th>
                    <th style={{ textAlign: 'center' }}>失败</th>
                    <th style={{ textAlign: 'center' }}>成功率</th>
                    <th>状态</th>
                    <th>操作</th>
                  </tr>
                </thead>
                <tbody>
                  {batches.map((b) => (
                    <tr key={b.id} style={{ borderBottom: '1px solid #f0f0f0' }}>
                      <td>
                        <span class="font-medium text-primary">{b.batchNo}</span>
                      </td>
                      <td>{b.createdAt}</td>
                      <td>{b.importedBy}</td>
                      <td style={{ textAlign: 'center', fontWeight: 600 }}>{b.totalCount}</td>
                      <td style={{ textAlign: 'center', color: '#52c41a', fontWeight: 600 }}>{b.successCount}</td>
                      <td style={{ textAlign: 'center', color: '#ff4d4f', fontWeight: 600 }}>{b.failCount}</td>
                      <td style={{ textAlign: 'center' }}>
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                          <div class="progress-bar" style={{ width: 80 }}>
                            <div
                              class={`progress-bar-fill ${b.successRate >= 90 ? 'success' : b.successRate >= 60 ? 'warning' : 'danger'}`}
                              style={{ width: `${b.successRate || 0}%` }}
                            />
                          </div>
                          <span>{(b.successRate || 0).toFixed(1)}%</span>
                        </div>
                      </td>
                      <td>
                        <span class={`tag ${b.status === 'completed' ? 'tag-success' : b.status === 'processing' ? 'tag-info' : 'tag-warning'}`}>
                          {b.status === 'completed' ? '完成' : b.status === 'processing' ? '处理中' : b.status}
                        </span>
                      </td>
                      <td>
                        <button
                          class="link-btn"
                          onClick={() => window.location.hash = `/import/batches/${b.batchNo}`}
                        >详情</button>
                        {b.failCount > 0 && (
                          <button
                            class="link-btn text-danger"
                            onClick={() => window.location.hash = `/import/failures?batchNo=${b.batchNo}`}
                          >失败</button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div class="pagination">
                <div class="pagination-info">共 {batchTotal} 条</div>
                <div class="pagination-actions">
                  <button class="pagination-btn" disabled={page === 1} onClick={() => setPage(page - 1)}>上一页</button>
                  <span style={{ padding: '0 12px' }}>第 {page} 页</span>
                  <button
                    class="pagination-btn"
                    disabled={page * 10 >= batchTotal}
                    onClick={() => setPage(page + 1)}
                  >下一页</button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
