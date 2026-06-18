import { useState, useEffect, useCallback } from 'react';
import { useApi, useCurrentUser } from './ApiProvider';

export default function BatchImport() {
  const api = useApi();
  const user = useCurrentUser();
  const [jsonInput, setJsonInput] = useState('');
  const [importResult, setImportResult] = useState(null);
  const [importing, setImporting] = useState(false);
  const [batches, setBatches] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize] = useState(20);
  const [error, setError] = useState('');
  const [expandedBatch, setExpandedBatch] = useState(null);
  const [expandedDetails, setExpandedDetails] = useState([]);
  const [expandedAudit, setExpandedAudit] = useState([]);

  const fetchBatches = useCallback(async () => {
    if (!user) return;
    try {
      const params = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
      const res = await api(`/batch?${params}`);
      setBatches(res.list || []);
      setTotal(res.total || 0);
    } catch (e) {
      console.error(e);
    }
  }, [api, page, pageSize, user]);

  useEffect(() => { if (user) { fetchBatches(); } }, [fetchBatches, user]);

  const handleImport = async () => {
    if (!jsonInput.trim()) { setError('请输入JSON数据'); return; }
    setImporting(true);
    setError('');
    setImportResult(null);
    try {
      let data;
      try {
        data = JSON.parse(jsonInput);
      } catch (e) {
        setError('JSON格式错误');
        return;
      }
      if (!Array.isArray(data)) {
        setError('请传入JSON数组格式');
        return;
      }
      const res = await api('/batch/import', {
        method: 'POST',
        body: JSON.stringify(data),
      });
      setImportResult(res);
      setJsonInput('');
      fetchBatches();
    } catch (e) {
      setError(e.message);
    } finally {
      setImporting(false);
    }
  };

  const handleFileUpload = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      setJsonInput(String(ev.target.result));
    };
    reader.readAsText(file);
  };

  const expandBatch = async (b) => {
    if (expandedBatch === b.id) {
      setExpandedBatch(null);
      setExpandedDetails([]);
      setExpandedAudit([]);
      return;
    }
    setExpandedBatch(b.id);
    try {
      const [detailRes, auditRes] = await Promise.all([
        api(`/batch/${b.id}`),
        api(`/batch/${b.id}/audit`),
      ]);
      setExpandedDetails(detailRes.details || []);
      setExpandedAudit(auditRes.auditTrails || []);
    } catch (e) {
      console.error(e);
    }
  };

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  const sectionStyle = { backgroundColor: '#fff', borderRadius: '8px', padding: '20px', marginBottom: '16px', border: '1px solid #e2e8f0' };
  const sectionTitle = { fontSize: '16px', fontWeight: 600, color: '#1e293b', marginBottom: '14px' };

  return (
    <div>
      <div style={sectionStyle}>
        <h3 style={sectionTitle}>批量导入试剂领用单</h3>
        {error && <div style={{ padding: '8px 12px', backgroundColor: '#fee2e2', color: '#991b1b', borderRadius: '6px', fontSize: '14px', marginBottom: '12px' }}>{error}</div>}
        <div style={{ marginBottom: '12px' }}>
          <label style={{ display: 'block', fontSize: '13px', color: '#475569', marginBottom: '4px' }}>粘贴JSON数组</label>
          <textarea value={jsonInput} onChange={e => setJsonInput(e.target.value)} style={{
            width: '100%', minHeight: '160px', padding: '10px', border: '1px solid #d1d5db',
            borderRadius: '6px', fontSize: '13px', fontFamily: 'monospace', boxSizing: 'border-box', resize: 'vertical',
          }} placeholder={JSON.stringify([{
            reagent_name: '盐酸', reagent_spec: '500mL/瓶',
            quantity: 5, unit: '瓶', purpose: '常规检测',
            responsible_person: '李检测', priority: '普通', deadline: '2026-07-01',
          }, {
            reagent_name: '硫酸', reagent_spec: '500mL/瓶',
            quantity: 3, unit: '瓶', purpose: '成分分析',
            responsible_person: '李检测', priority: '高',
          }], null, 2)} />
        </div>
        <div style={{ marginBottom: '16px' }}>
          <label style={{ display: 'block', fontSize: '13px', color: '#475569', marginBottom: '4px' }}>或上传JSON文件</label>
          <input type="file" accept=".json" onChange={handleFileUpload} style={{ fontSize: '14px' }} />
        </div>
        <button onClick={handleImport} disabled={importing} style={{
          padding: '8px 24px', backgroundColor: '#2563eb', color: '#fff', border: 'none',
          borderRadius: '6px', cursor: importing ? 'not-allowed' : 'pointer', fontSize: '14px', opacity: importing ? 0.6 : 1,
        }}>{importing ? '导入中...' : '开始导入'}</button>
      </div>

      {importResult && (
        <div style={sectionStyle}>
          <h3 style={sectionTitle}>导入结果 · 批次号 {importResult.batch_no}</h3>
          <div style={{ display: 'flex', gap: '24px', marginBottom: '14px' }}>
            <div><span style={{ fontSize: '13px', color: '#64748b' }}>总数</span><div style={{ fontSize: '20px', fontWeight: 600 }}>{importResult.total || 0}</div></div>
            <div><span style={{ fontSize: '13px', color: '#16a34a' }}>成功</span><div style={{ fontSize: '20px', fontWeight: 600, color: '#16a34a' }}>{importResult.success || 0}</div></div>
            <div><span style={{ fontSize: '13px', color: '#dc2626' }}>失败</span><div style={{ fontSize: '20px', fontWeight: 600, color: '#dc2626' }}>{importResult.fail || 0}</div></div>
          </div>
          {importResult.details && importResult.details.length > 0 && (
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '14px' }}>
              <thead>
                <tr style={{ backgroundColor: '#f8fafc', borderBottom: '2px solid #e2e8f0' }}>
                  <th style={{ padding: '8px', textAlign: 'left', width: '50px' }}>行</th>
                  <th style={{ padding: '8px', textAlign: 'left' }}>试剂</th>
                  <th style={{ padding: '8px', textAlign: 'left', width: '80px' }}>结果</th>
                  <th style={{ padding: '8px', textAlign: 'left' }}>错误信息</th>
                </tr>
              </thead>
              <tbody>
                {importResult.details.map((d, i) => (
                  <tr key={i} style={{ borderBottom: '1px solid #f1f5f9' }}>
                    <td style={{ padding: '8px', color: '#94a3b8' }}>{i + 1}</td>
                    <td style={{ padding: '8px' }}>{d.row_data?.reagent_name} / {d.row_data?.reagent_spec} × {d.row_data?.quantity}</td>
                    <td style={{ padding: '8px' }}>
                      <span style={{
                        padding: '2px 10px', borderRadius: '10px', fontSize: '12px',
                        backgroundColor: d.result === '校验通过' ? '#dcfce7' : '#fee2e2',
                        color: d.result === '校验通过' ? '#166534' : '#991b1b',
                      }}>{d.result}</span>
                    </td>
                    <td style={{ padding: '8px', color: '#dc2626' }}>{d.error || '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      <div style={sectionStyle}>
        <h3 style={sectionTitle}>历史导入记录</h3>
        {batches.length === 0 ? (
          <p style={{ fontSize: '14px', color: '#94a3b8' }}>暂无记录</p>
        ) : (
          <>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '14px' }}>
              <thead>
                <tr style={{ backgroundColor: '#f8fafc', borderBottom: '2px solid #e2e8f0' }}>
                  <th style={{ padding: '10px 8px', textAlign: 'left' }}>批次号</th>
                  <th style={{ padding: '10px 8px', textAlign: 'left' }}>操作人</th>
                  <th style={{ padding: '10px 8px', textAlign: 'left' }}>总数</th>
                  <th style={{ padding: '10px 8px', textAlign: 'left' }}>成功</th>
                  <th style={{ padding: '10px 8px', textAlign: 'left' }}>失败</th>
                  <th style={{ padding: '10px 8px', textAlign: 'left' }}>状态</th>
                  <th style={{ padding: '10px 8px', textAlign: 'left' }}>时间</th>
                  <th style={{ padding: '10px 8px', textAlign: 'left' }}>操作</th>
                </tr>
              </thead>
              <tbody>
                {batches.map((b, i) => (
                  <>
                    <tr key={b.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                      <td style={{ padding: '10px 8px', fontWeight: 600 }}>{b.batch_no}</td>
                      <td style={{ padding: '10px 8px' }}>{b.operator_name || '-'}</td>
                      <td style={{ padding: '10px 8px' }}>{b.total_count}</td>
                      <td style={{ padding: '10px 8px', color: '#16a34a' }}>{b.success_count}</td>
                      <td style={{ padding: '10px 8px', color: '#dc2626' }}>{b.fail_count}</td>
                      <td style={{ padding: '10px 8px' }}>
                        <span style={{
                          padding: '2px 10px', borderRadius: '10px', fontSize: '12px',
                          backgroundColor: b.status === '已完成' ? '#dcfce7' : b.status === '部分成功' ? '#fef3c7' : '#fee2e2',
                          color: b.status === '已完成' ? '#166534' : b.status === '部分成功' ? '#92400e' : '#991b1b',
                        }}>{b.status}</span>
                      </td>
                      <td style={{ padding: '10px 8px', whiteSpace: 'nowrap' }}>{b.created_at ? new Date(b.created_at).toLocaleString() : '-'}</td>
                      <td style={{ padding: '10px 8px', whiteSpace: 'nowrap' }}>
                        <button onClick={() => expandBatch(b)} style={{
                          padding: '3px 10px', fontSize: '12px', border: '1px solid #d1d5db', borderRadius: '4px',
                          backgroundColor: '#fff', cursor: 'pointer',
                        }}>{expandedBatch === b.id ? '收起' : '详情'}</button>
                      </td>
                    </tr>
                    {expandedBatch === b.id && (
                      <tr style={{ backgroundColor: '#f8fafc' }}>
                        <td colSpan={8} style={{ padding: '16px 24px' }}>
                          <div style={{ marginBottom: '20px' }}>
                            <h4 style={{ margin: '0 0 12px', fontSize: '14px', fontWeight: 600 }}>
                              导入明细 <span style={{ color: '#94a3b8', fontWeight: 400, fontSize: '12px', marginLeft: '6px' }}>共 {expandedDetails.length} 条，成功 {expandedDetails.filter(x => x.validation_result === '校验通过').length}，失败 {expandedDetails.filter(x => x.validation_result !== '校验通过').length}</span>
                            </h4>
                            {expandedDetails.length > 0 ? (
                              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
                                <thead>
                                  <tr style={{ borderBottom: '2px solid #e2e8f0', backgroundColor: '#fff' }}>
                                    <th style={{ padding: '8px 6px', textAlign: 'left', width: '44px' }}>#</th>
                                    <th style={{ padding: '8px 6px', textAlign: 'left', width: '110px' }}>领用单号</th>
                                    <th style={{ padding: '8px 6px', textAlign: 'left' }}>试剂 / 规格</th>
                                    <th style={{ padding: '8px 6px', textAlign: 'left', width: '70px' }}>数量</th>
                                    <th style={{ padding: '8px 6px', textAlign: 'left', width: '80px' }}>校验</th>
                                    <th style={{ padding: '8px 6px', textAlign: 'left', width: '90px' }}>导入状态</th>
                                    <th style={{ padding: '8px 6px', textAlign: 'left', width: '90px' }}>单据状态</th>
                                    <th style={{ padding: '8px 6px', textAlign: 'left', width: '80px' }}>当前处理人</th>
                                    <th style={{ padding: '8px 6px', textAlign: 'left', width: '80px' }}>异常</th>
                                    <th style={{ padding: '8px 6px', textAlign: 'left' }}>失败原因 / 备注</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {expandedDetails.map((d, j) => {
                                    let row = {};
                                    try { row = typeof d.row_data === 'string' ? JSON.parse(d.row_data) : (d.row_data || {}); } catch (_) {}
                                    const isFail = d.validation_result !== '校验通过';
                                    return (
                                      <tr key={j} style={{ borderBottom: '1px solid #f1f5f9', backgroundColor: isFail ? '#fff5f5' : undefined }}>
                                        <td style={{ padding: '8px 6px', color: '#94a3b8' }}>{j + 1}</td>
                                        <td style={{ padding: '8px 6px', whiteSpace: 'nowrap' }}>
                                          {d.requisition_id && d.order_no ? (
                                            <a href={`/requisitions/${d.requisition_id}`} style={{ color: '#2563eb', textDecoration: 'none', fontWeight: 600 }}>{d.order_no}</a>
                                          ) : (
                                            <span style={{ color: '#cbd5e1' }}>—</span>
                                          )}
                                        </td>
                                        <td style={{ padding: '8px 6px' }}>
                                          <div style={{ fontWeight: 500 }}>{row.reagent_name || '-'}</div>
                                          <div style={{ fontSize: '12px', color: '#64748b' }}>{row.reagent_spec}</div>
                                        </td>
                                        <td style={{ padding: '8px 6px' }}>{row.quantity}{row.unit}</td>
                                        <td style={{ padding: '8px 6px' }}>
                                          <span style={{
                                            padding: '2px 10px', borderRadius: '10px', fontSize: '12px',
                                            backgroundColor: isFail ? '#fee2e2' : '#dcfce7',
                                            color: isFail ? '#991b1b' : '#166534', fontWeight: 500,
                                          }}>{d.validation_result}</span>
                                        </td>
                                        <td style={{ padding: '8px 6px' }}>
                                          <span style={{
                                            padding: '2px 8px', borderRadius: '8px', fontSize: '12px',
                                            backgroundColor: d.status === '已导入' ? '#dbeafe' : '#e2e8f0',
                                            color: d.status === '已导入' ? '#1e40af' : '#475569',
                                          }}>{d.status}</span>
                                        </td>
                                        <td style={{ padding: '8px 6px' }}>
                                          {d.requisition_status ? (
                                            <span style={{
                                              padding: '2px 10px', borderRadius: '10px', fontSize: '12px',
                                              backgroundColor: d.requisition_status === '已完成' ? '#dcfce7' :
                                                d.requisition_status === '已退回' ? '#fee2e2' :
                                                d.requisition_status === '待复核' ? '#fef3c7' :
                                                d.requisition_status === '处理中' ? '#dbeafe' : '#f1f5f9',
                                              color: d.requisition_status === '已完成' ? '#166534' :
                                                d.requisition_status === '已退回' ? '#991b1b' :
                                                d.requisition_status === '待复核' ? '#92400e' :
                                                d.requisition_status === '处理中' ? '#1e40af' : '#475569',
                                            }}>{d.requisition_status}</span>
                                          ) : <span style={{ color: '#cbd5e1' }}>—</span>}
                                        </td>
                                        <td style={{ padding: '8px 6px', fontSize: '12px' }}>{d.current_handler_name || d.applicant_name || '-'}</td>
                                        <td style={{ padding: '8px 6px' }}>
                                          {d.exception_tag ? (
                                            <span style={{ padding: '2px 8px', borderRadius: '8px', fontSize: '12px', backgroundColor: '#fef3c7', color: '#92400e' }}>{d.exception_tag}</span>
                                          ) : <span style={{ color: '#cbd5e1' }}>无</span>}
                                        </td>
                                        <td style={{ padding: '8px 6px', color: isFail ? '#dc2626' : '#64748b', fontSize: '12px', maxWidth: '280px' }}>
                                          {d.error_message ? (
                                            <div style={{ padding: '4px 8px', backgroundColor: isFail ? '#fef2f2' : '#f8fafc', borderRadius: '4px', borderLeft: `3px solid ${isFail ? '#dc2626' : '#94a3b8'}` }}>
                                              {d.error_message}
                                            </div>
                                          ) : '-'}
                                        </td>
                                      </tr>
                                    );
                                  })}
                                </tbody>
                              </table>
                            ) : <p style={{ fontSize: '13px', color: '#94a3b8', margin: 0 }}>无明细</p>}
                          </div>
                          <div>
                            <h4 style={{ margin: '0 0 12px', fontSize: '14px', fontWeight: 600 }}>
                              批量审计轨迹 <span style={{ color: '#94a3b8', fontWeight: 400, fontSize: '12px', marginLeft: '6px' }}>共 {expandedAudit.length} 条</span>
                            </h4>
                            {expandedAudit.length > 0 ? (
                              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
                                <thead>
                                  <tr style={{ borderBottom: '2px solid #e2e8f0', backgroundColor: '#fff' }}>
                                    <th style={{ padding: '8px 6px', textAlign: 'left', width: '140px' }}>时间</th>
                                    <th style={{ padding: '8px 6px', textAlign: 'left', width: '110px' }}>领用单号</th>
                                    <th style={{ padding: '8px 6px', textAlign: 'left', width: '120px' }}>操作</th>
                                    <th style={{ padding: '8px 6px', textAlign: 'left', width: '180px' }}>状态变更</th>
                                    <th style={{ padding: '8px 6px', textAlign: 'left', width: '100px' }}>操作人</th>
                                    <th style={{ padding: '8px 6px', textAlign: 'left' }}>备注</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {expandedAudit.map((a, j) => (
                                    <tr key={j} style={{ borderBottom: '1px solid #f1f5f9' }}>
                                      <td style={{ padding: '8px 6px', whiteSpace: 'nowrap', color: '#64748b', fontSize: '12px' }}>{a.created_at}</td>
                                      <td style={{ padding: '8px 6px', whiteSpace: 'nowrap' }}>
                                        <a href={`/requisitions/${a.requisition_id}`} style={{ color: '#2563eb', textDecoration: 'none', fontWeight: 500 }}>{a.order_no || `#${a.requisition_id}`}</a>
                                      </td>
                                      <td style={{ padding: '8px 6px' }}>
                                        <span style={{
                                          padding: '2px 10px', borderRadius: '10px', fontSize: '12px',
                                          backgroundColor: ['复核通过'].includes(a.action) ? '#dcfce7' :
                                            ['复核驳回', '退回'].includes(a.action) ? '#fee2e2' : '#dbeafe',
                                          color: ['复核通过'].includes(a.action) ? '#166534' :
                                            ['复核驳回', '退回'].includes(a.action) ? '#991b1b' : '#1e40af',
                                          fontWeight: 500,
                                        }}>{a.action}</span>
                                      </td>
                                      <td style={{ padding: '8px 6px' }}>
                                        {a.from_status && a.to_status ? (
                                          <span style={{ fontSize: '12px' }}>
                                            <span style={{ color: '#64748b' }}>{a.from_status}</span>
                                            <span style={{ color: '#94a3b8', margin: '0 6px' }}>→</span>
                                            <span style={{ color: '#1e293b', fontWeight: 600 }}>{a.to_status}</span>
                                          </span>
                                        ) : <span style={{ color: '#94a3b8' }}>-</span>}
                                      </td>
                                      <td style={{ padding: '8px 6px' }}>{a.operator_name}</td>
                                      <td style={{ padding: '8px 6px', color: '#64748b', fontSize: '12px' }}>{a.remark || '-'}</td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            ) : <p style={{ fontSize: '13px', color: '#94a3b8', margin: 0 }}>暂无审计记录（导入成功的领用单在执行提交/处理等操作后会生成轨迹）</p>}
                          </div>
                        </td>
                      </tr>
                    )}
                  </>
                ))}
              </tbody>
            </table>
            {totalPages > 1 && (
              <div style={{ display: 'flex', justifyContent: 'center', gap: '4px', marginTop: '16px' }}>
                <button onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1} style={{
                  padding: '4px 12px', border: '1px solid #d1d5db', borderRadius: '4px',
                  backgroundColor: '#fff', cursor: page === 1 ? 'not-allowed' : 'pointer', fontSize: '13px',
                }}>上一页</button>
                <span style={{ padding: '4px 12px', fontSize: '13px', color: '#475569' }}>{page} / {totalPages}</span>
                <button onClick={() => setPage(p => Math.min(totalPages, p + 1))} disabled={page === totalPages} style={{
                  padding: '4px 12px', border: '1px solid #d1d5db', borderRadius: '4px',
                  backgroundColor: '#fff', cursor: page === totalPages ? 'not-allowed' : 'pointer', fontSize: '13px',
                }}>下一页</button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
