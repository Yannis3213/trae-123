import { h } from 'preact';
import { useState } from 'preact/hooks';
import { vouchers as voucherApi } from '../api';

const styles = {
  overlay: {
    position: 'fixed',
    top: 0, left: 0, right: 0, bottom: 0,
    background: 'rgba(0,0,0,0.5)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2000,
  },
  modal: {
    background: '#fff',
    borderRadius: 12,
    padding: 28,
    width: 760,
    maxHeight: '85vh',
    overflow: 'auto',
  },
  title: { fontSize: 16, fontWeight: 700, color: '#1a365d', marginBottom: 20 },
  tabRow: { display: 'flex', gap: 4, marginBottom: 16 },
  tab: (active) => ({
    padding: '6px 14px',
    fontSize: 12,
    fontWeight: active ? 600 : 400,
    color: active ? '#1a365d' : '#718096',
    background: active ? '#edf2f7' : 'transparent',
    border: '1px solid',
    borderColor: active ? '#cbd5e0' : 'transparent',
    borderRadius: 6,
    cursor: 'pointer',
  }),
  textarea: {
    width: '100%',
    height: 160,
    padding: '10px 12px',
    fontSize: 12,
    fontFamily: 'monospace',
    border: '1px solid #e2e8f0',
    borderRadius: 6,
    boxSizing: 'border-box',
    outline: 'none',
    resize: 'vertical',
  },
  fileInput: { marginBottom: 12, fontSize: 13 },
  btn: {
    padding: '8px 20px', fontSize: 13, fontWeight: 600, color: '#fff',
    background: '#1a365d', border: 'none', borderRadius: 6, cursor: 'pointer',
  },
  btnDisabled: {
    padding: '8px 20px', fontSize: 13, fontWeight: 600, color: '#a0aec0',
    background: '#edf2f7', border: 'none', borderRadius: 6, cursor: 'default',
  },
  cancelBtn: {
    padding: '8px 20px', fontSize: 13, fontWeight: 600, color: '#4a5568',
    background: '#edf2f7', border: 'none', borderRadius: 6, cursor: 'pointer',
  },
  previewTable: {
    width: '100%', borderCollapse: 'collapse', fontSize: 12, marginTop: 12,
    background: '#fff', borderRadius: 6, overflow: 'hidden',
  },
  th: {
    padding: '6px 10px', fontWeight: 600, color: '#718096',
    textAlign: 'left', background: '#f7fafc', borderBottom: '1px solid #e2e8f0',
  },
  td: { padding: '6px 10px', color: '#4a5568', borderBottom: '1px solid #f0f0f0' },
  resultSummary: { display: 'flex', gap: 12, marginBottom: 16, flexWrap: 'wrap' },
  resultCard: (color) => ({
    background: '#fff', borderRadius: 6, padding: '10px 14px',
    borderLeft: `3px solid ${color}`, boxShadow: '0 1px 3px rgba(0,0,0,0.06)',
    flex: '1 1 100px', textAlign: 'center',
  }),
  resultLabel: { fontSize: 11, color: '#718096', marginBottom: 2 },
  resultCount: (color) => ({ fontSize: 20, fontWeight: 700, color }),
  importTypeBadge: (type) => {
    const colors = { '新增': '#38a169', '覆盖': '#dd6b20', '冲突': '#e53e3e', '失败': '#a0aec0' };
    const c = colors[type] || '#a0aec0';
    return {
      display: 'inline-block', fontSize: 11, padding: '1px 8px',
      borderRadius: 10, background: c + '20', color: c, fontWeight: 600,
    };
  },
  statusBadge: (status) => {
    const colors = { '成功': '#38a169', '失败': '#e53e3e', '待重试': '#dd6b20' };
    const c = colors[status] || '#a0aec0';
    return {
      display: 'inline-block', fontSize: 11, padding: '1px 8px',
      borderRadius: 10, background: c + '20', color: c, fontWeight: 600,
    };
  },
  error: { color: '#e53e3e', fontSize: 13, marginBottom: 12 },
  retryInfo: { fontSize: 11, color: '#a0aec0' },
};

export default function BatchImport({ currentUser, onClose, onImported }) {
  const [inputMode, setInputMode] = useState('json');
  const [jsonText, setJsonText] = useState('');
  const [parsedData, setParsedData] = useState([]);
  const [parseError, setParseError] = useState('');
  const [importing, setImporting] = useState(false);
  const [result, setResult] = useState(null);

  const handleParse = () => {
    setParseError('');
    setResult(null);
    try {
      const data = JSON.parse(jsonText);
      const arr = Array.isArray(data) ? data : [data];
      setParsedData(arr);
    } catch (e) {
      setParseError('JSON 格式错误：' + e.message);
      setParsedData([]);
    }
  };

  const handleFile = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const text = ev.target.result;
      setJsonText(text);
      if (file.name.endsWith('.json')) {
        try {
          const data = JSON.parse(text);
          const arr = Array.isArray(data) ? data : [data];
          setParsedData(arr);
          setParseError('');
        } catch (e2) {
          setParseError('JSON 格式错误：' + e2.message);
          setParsedData([]);
        }
      } else if (file.name.endsWith('.csv')) {
        const lines = text.trim().split('\n');
        if (lines.length < 2) { setParseError('CSV 文件为空'); setParsedData([]); return; }
        const headers = lines[0].split(',').map((h) => h.trim());
        const arr = lines.slice(1).map((line) => {
          const vals = line.split(',').map((v) => v.trim());
          const obj = {};
          headers.forEach((h, i) => { obj[h] = vals[i] || ''; });
          return obj;
        });
        setParsedData(arr);
        setParseError('');
      }
    };
    reader.readAsText(file);
  };

  const handleImport = async () => {
    setImporting(true);
    setParseError('');
    try {
      const res = await voucherApi.batchImport({ vouchers: parsedData, created_by: currentUser?.id });
      setResult(res);
      onImported && onImported();
    } catch (e) {
      setParseError('导入失败：' + (e.message || '未知错误'));
    } finally {
      setImporting(false);
    }
  };

  const handleRetry = async () => {
    if (!result?.batch_id) return;
    setImporting(true);
    setParseError('');
    try {
      const retryRes = await voucherApi.retryBatch(result.batch_id, { retried_by: currentUser?.id });
      const batchRes = await voucherApi.getBatch(result.batch_id);
      setResult({
        batch_id: result.batch_id,
        total_count: retryRes.total_count ?? batchRes.record.total_count,
        success_count: retryRes.success_count ?? batchRes.record.success_count,
        fail_count: retryRes.fail_count ?? batchRes.record.fail_count,
        conflict_count: retryRes.conflict_count ?? batchRes.record.conflict_count,
        overwrite_count: retryRes.overwrite_count ?? batchRes.record.overwrite_count,
        new_count: retryRes.new_count ?? batchRes.record.new_count,
        status: retryRes.batch_status ?? batchRes.record.status,
        details: batchRes.details,
      });
      onImported && onImported();
    } catch (e) {
      setParseError('重试失败：' + (e.message || '未知错误'));
    } finally {
      setImporting(false);
    }
  };

  const summary = result || {};
  const details = result?.details || [];
  const hasFailedItems = (summary.fail_count || 0) > 0 || (summary.conflict_count || 0) > 0;

  return (
    <div style={styles.overlay} onClick={onClose}>
      <div style={styles.modal} onClick={(e) => e.stopPropagation()}>
        <div style={styles.title}>批量导入志愿服务单</div>

        {!result && (
          <>
            <div style={styles.tabRow}>
              <button style={styles.tab(inputMode === 'json')} onClick={() => setInputMode('json')}>JSON 输入</button>
              <button style={styles.tab(inputMode === 'file')} onClick={() => setInputMode('file')}>文件上传</button>
            </div>

            {inputMode === 'json' && (
              <>
                <textarea
                  style={styles.textarea}
                  value={jsonText}
                  onInput={(e) => { setJsonText(e.target.value); setParseError(''); setResult(null); }}
                  placeholder='[{"volunteer_name":"张三","volunteer_id_number":"110101199001011234","service_hours":4,"service_date":"2025-01-15","activity_id":1}]'
                />
                <div style={{ marginTop: 8 }}>
                  <button style={styles.btn} onClick={handleParse}>解析预览</button>
                </div>
              </>
            )}

            {inputMode === 'file' && (
              <div>
                <input type="file" accept=".json,.csv" style={styles.fileInput} onChange={handleFile} />
              </div>
            )}

            {parseError && <div style={styles.error}>{parseError}</div>}

            {parsedData.length > 0 && (
              <div style={{ marginTop: 16 }}>
                <div style={{ fontSize: 13, fontWeight: 600, color: '#4a5568', marginBottom: 8 }}>
                  预览数据（{parsedData.length} 条）
                </div>
                <div style={{ overflowX: 'auto' }}>
                  <table style={styles.previewTable}>
                    <thead>
                      <tr>
                        <th style={styles.th}>#</th>
                        <th style={styles.th}>志愿者姓名</th>
                        <th style={styles.th}>身份证号</th>
                        <th style={styles.th}>服务时长</th>
                        <th style={styles.th}>服务日期</th>
                      </tr>
                    </thead>
                    <tbody>
                      {parsedData.slice(0, 20).map((item, i) => (
                        <tr key={i}>
                          <td style={styles.td}>{i + 1}</td>
                          <td style={styles.td}>{item.volunteer_name || '-'}</td>
                          <td style={styles.td}>{item.volunteer_id_number || item.id_number || '-'}</td>
                          <td style={styles.td}>{item.service_hours || '-'}</td>
                          <td style={styles.td}>{item.service_date || '-'}</td>
                        </tr>
                      ))}
                      {parsedData.length > 20 && (
                        <tr><td colSpan={5} style={{ ...styles.td, textAlign: 'center', color: '#a0aec0' }}>
                          ... 还有 {parsedData.length - 20} 条
                        </td></tr>
                      )}
                    </tbody>
                  </table>
                </div>
                <div style={{ display: 'flex', gap: 10, marginTop: 16, justifyContent: 'flex-end' }}>
                  <button style={styles.cancelBtn} onClick={onClose}>取消</button>
                  <button style={importing ? styles.btnDisabled : styles.btn} onClick={handleImport} disabled={importing}>
                    {importing ? '导入中...' : '确认导入'}
                  </button>
                </div>
              </div>
            )}
          </>
        )}

        {result && (
          <>
            <div style={styles.resultSummary}>
              <div style={styles.resultCard('#3182ce')}>
                <div style={styles.resultLabel}>总计</div>
                <div style={styles.resultCount('#3182ce')}>{summary.total_count || 0}</div>
              </div>
              <div style={styles.resultCard('#38a169')}>
                <div style={styles.resultLabel}>新增</div>
                <div style={styles.resultCount('#38a169')}>{summary.new_count || 0}</div>
              </div>
              <div style={styles.resultCard('#dd6b20')}>
                <div style={styles.resultLabel}>覆盖</div>
                <div style={styles.resultCount('#dd6b20')}>{summary.overwrite_count || 0}</div>
              </div>
              <div style={styles.resultCard('#e53e3e')}>
                <div style={styles.resultLabel}>冲突</div>
                <div style={styles.resultCount('#e53e3e')}>{summary.conflict_count || 0}</div>
              </div>
              <div style={styles.resultCard('#a0aec0')}>
                <div style={styles.resultLabel}>失败</div>
                <div style={styles.resultCount('#a0aec0')}>{summary.fail_count || 0}</div>
              </div>
            </div>

            {details.length > 0 && (
              <div style={{ overflowX: 'auto' }}>
                <table style={styles.previewTable}>
                  <thead>
                    <tr>
                      <th style={styles.th}>#</th>
                      <th style={styles.th}>志愿者姓名</th>
                      <th style={styles.th}>身份证号</th>
                      <th style={styles.th}>导入类型</th>
                      <th style={styles.th}>状态</th>
                      <th style={styles.th}>失败原因</th>
                      <th style={styles.th}>重试</th>
                    </tr>
                  </thead>
                  <tbody>
                    {details.map((item, i) => (
                      <tr key={i}>
                        <td style={styles.td}>{item.row_number || i + 1}</td>
                        <td style={styles.td}>{item.volunteer_name || '-'}</td>
                        <td style={styles.td}>{item.volunteer_id_number || '-'}</td>
                        <td style={styles.td}>
                          <span style={styles.importTypeBadge(item.import_type)}>{item.import_type || '-'}</span>
                        </td>
                        <td style={styles.td}>
                          <span style={styles.statusBadge(item.status)}>{item.status || '-'}</span>
                        </td>
                        <td style={styles.td}>{item.failure_reason || '-'}</td>
                        <td style={styles.td}>
                          {item.retry_count > 0 ? (
                            <span style={styles.retryInfo}>{item.retry_count}次{item.last_retry_at ? ` · ${item.last_retry_at.slice(0, 16)}` : ''}</span>
                          ) : '-'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div style={{ display: 'flex', gap: 10, marginTop: 16, justifyContent: 'flex-end' }}>
              {hasFailedItems && (
                <button style={styles.btn} onClick={handleRetry} disabled={importing}>
                  {importing ? '重试中...' : '重试失败项'}
                </button>
              )}
              <button style={styles.cancelBtn} onClick={onClose}>关闭</button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
