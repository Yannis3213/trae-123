import { useState, useEffect, useCallback } from 'react';
import { useApi } from './ApiProvider';

export default function BatchImport() {
  const api = useApi();
  const [jsonInput, setJsonInput] = useState('');
  const [importResult, setImportResult] = useState(null);
  const [importing, setImporting] = useState(false);
  const [batches, setBatches] = useState([]);
  const [error, setError] = useState('');
  const [expandedBatch, setExpandedBatch] = useState(null);

  const fetchBatches = useCallback(async () => {
    try {
      const res = await api('/batch-imports');
      setBatches(res.items || res || []);
    } catch (e) {
      console.error(e);
    }
  }, [api]);

  useEffect(() => { fetchBatches(); }, [fetchBatches]);

  const handleImport = async () => {
    if (!jsonInput.trim()) { setError('请输入JSON数据'); return; }
    setImporting(true);
    setError('');
    setImportResult(null);
    try {
      const data = JSON.parse(jsonInput);
      const res = await api('/batch-import', {
        method: 'POST',
        body: JSON.stringify({ items: Array.isArray(data) ? data : [data] }),
      });
      setImportResult(res);
      setJsonInput('');
      fetchBatches();
    } catch (e) {
      setError(e instanceof SyntaxError ? 'JSON格式错误' : e.message);
    } finally {
      setImporting(false);
    }
  };

  const handleFileUpload = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      setJsonInput(ev.target.result);
    };
    reader.readAsText(file);
  };

  const sectionStyle = { backgroundColor: '#fff', borderRadius: '8px', padding: '20px', marginBottom: '16px', border: '1px solid #e2e8f0' };
  const sectionTitle = { fontSize: '16px', fontWeight: 600, color: '#1e293b', marginBottom: '14px' };

  return (
    <div>
      <div style={sectionStyle}>
        <h3 style={sectionTitle}>批量导入</h3>
        {error && <div style={{ padding: '8px 12px', backgroundColor: '#fee2e2', color: '#991b1b', borderRadius: '6px', fontSize: '14px', marginBottom: '12px' }}>{error}</div>}
        <div style={{ marginBottom: '12px' }}>
          <label style={{ display: 'block', fontSize: '13px', color: '#475569', marginBottom: '4px' }}>粘贴JSON数组</label>
          <textarea value={jsonInput} onChange={e => setJsonInput(e.target.value)} style={{
            width: '100%', minHeight: '160px', padding: '10px', border: '1px solid #d1d5db',
            borderRadius: '6px', fontSize: '13px', fontFamily: 'monospace', boxSizing: 'border-box', resize: 'vertical',
          }} placeholder='[{"reagent_name":"试剂A","quantity":5,"applicant":"张三","priority":"普通"}]' />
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
          <h3 style={sectionTitle}>导入结果</h3>
          <div style={{ display: 'flex', gap: '24px', marginBottom: '14px' }}>
            <div><span style={{ fontSize: '13px', color: '#64748b' }}>批次号</span><div style={{ fontSize: '16px', fontWeight: 600 }}>{importResult.batch_no || '-'}</div></div>
            <div><span style={{ fontSize: '13px', color: '#64748b' }}>总数</span><div style={{ fontSize: '16px', fontWeight: 600 }}>{importResult.total || 0}</div></div>
            <div><span style={{ fontSize: '13px', color: '#16a34a' }}>成功</span><div style={{ fontSize: '16px', fontWeight: 600, color: '#16a34a' }}>{importResult.success || 0}</div></div>
            <div><span style={{ fontSize: '13px', color: '#dc2626' }}>失败</span><div style={{ fontSize: '16px', fontWeight: 600, color: '#dc2626' }}>{importResult.fail || 0}</div></div>
          </div>
          {importResult.failed_items && importResult.failed_items.length > 0 && (
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '14px' }}>
              <thead>
                <tr style={{ backgroundColor: '#f8fafc', borderBottom: '2px solid #e2e8f0' }}>
                  <th style={{ padding: '8px', textAlign: 'left' }}>序号</th>
                  <th style={{ padding: '8px', textAlign: 'left' }}>试剂名称</th>
                  <th style={{ padding: '8px', textAlign: 'left' }}>错误信息</th>
                </tr>
              </thead>
              <tbody>
                {importResult.failed_items.map((f, i) => (
                  <tr key={i} style={{ borderBottom: '1px solid #f1f5f9' }}>
                    <td style={{ padding: '8px' }}>{i + 1}</td>
                    <td style={{ padding: '8px' }}>{f.reagent_name || '-'}</td>
                    <td style={{ padding: '8px', color: '#dc2626' }}>{f.error || '-'}</td>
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
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '14px' }}>
            <thead>
              <tr style={{ backgroundColor: '#f8fafc', borderBottom: '2px solid #e2e8f0' }}>
                <th style={{ padding: '8px', textAlign: 'left' }}>批次号</th>
                <th style={{ padding: '8px', textAlign: 'left' }}>总数</th>
                <th style={{ padding: '8px', textAlign: 'left' }}>成功</th>
                <th style={{ padding: '8px', textAlign: 'left' }}>失败</th>
                <th style={{ padding: '8px', textAlign: 'left' }}>状态</th>
                <th style={{ padding: '8px', textAlign: 'left' }}>时间</th>
                <th style={{ padding: '8px', textAlign: 'left' }}>操作</th>
              </tr>
            </thead>
            <tbody>
              {batches.map((b, i) => (
                <tr key={b.id || i} style={{ borderBottom: '1px solid #f1f5f9' }}>
                  <td style={{ padding: '8px' }}>{b.batch_no}</td>
                  <td style={{ padding: '8px' }}>{b.total}</td>
                  <td style={{ padding: '8px', color: '#16a34a' }}>{b.success}</td>
                  <td style={{ padding: '8px', color: '#dc2626' }}>{b.fail}</td>
                  <td style={{ padding: '8px' }}>{b.status || '-'}</td>
                  <td style={{ padding: '8px', whiteSpace: 'nowrap' }}>{b.created_at ? new Date(b.created_at).toLocaleString() : '-'}</td>
                  <td style={{ padding: '8px' }}>
                    <button onClick={() => setExpandedBatch(expandedBatch === b.id ? null : b.id)} style={{
                      padding: '3px 8px', fontSize: '12px', border: '1px solid #d1d5db', borderRadius: '4px',
                      backgroundColor: '#fff', cursor: 'pointer',
                    }}>详情</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
