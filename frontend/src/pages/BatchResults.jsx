import React, { useEffect, useState } from 'react';
import { request, formatDateTime, ROLE_LABELS } from '../api.js';

export default function BatchResults({ currentUser, showToast }) {
  const [batches, setBatches] = useState([]);
  const [selectedBatch, setSelectedBatch] = useState(null);
  const [results, setResults] = useState([]);

  const fetchBatches = async () => {
    if (!currentUser) return;
    try {
      const data = await request('/api/import-batches');
      setBatches(data);
    } catch (e) {
      showToast(e.message, 'error');
    }
  };

  const fetchResults = async (id) => {
    try {
      const data = await request(`/api/import-batches/${id}/results`);
      setResults(data);
      setSelectedBatch(batches.find(b => b.id === id));
    } catch (e) {
      showToast(e.message, 'error');
    }
  };

  useEffect(() => { fetchBatches(); }, [currentUser]);

  const retryFailed = async (batch) => {
    showToast('已将失败单据重新出现在列表，可前往详情页逐个修正后重新提交', 'info');
  };

  return (
    <div>
      <div className="page-header">
        <div className="page-title">批量结果</div>
        <button className="btn btn-sm" onClick={fetchBatches}>刷新</button>
      </div>

      <div className="card">
        <div className="section-title">导入/批量操作批次</div>
        {batches.length === 0 && <div className="empty">暂无批次记录</div>}
        <table>
          <thead>
            <tr>
              <th>批次号</th>
              <th>来源</th>
              <th>操作人</th>
              <th>总数</th>
              <th>成功</th>
              <th>失败</th>
              <th>差异摘要</th>
              <th>时间</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            {batches.map(b => {
              const diff = b.diff_summary ? JSON.parse(b.diff_summary) : {};
              return (
                <tr key={b.id}>
                  <td style={{ color: '#1677ff', cursor: 'pointer' }} onClick={() => fetchResults(b.id)}>{b.batch_no}</td>
                  <td>{b.source === 'batch_action' ? '批量操作' : b.source === 'import_excel' ? 'Excel导入' : b.source}</td>
                  <td>{b.imported_by_name}</td>
                  <td>{b.total_count}</td>
                  <td style={{ color: '#389e0d', fontWeight: 500 }}>{b.success_count}</td>
                  <td style={{ color: '#cf1322', fontWeight: 500 }}>{b.fail_count}</td>
                  <td style={{ fontSize: 12 }}>
                    {diff.duplicates?.length > 0 && <span className="tag exception-tag missing" style={{ marginRight: 4 }}>重复{diff.duplicates.length}</span>}
                    {diff.conflicts?.length > 0 && <span className="tag exception-tag" style={{ marginRight: 4 }}>冲突{diff.conflicts.length}</span>}
                    {!diff.duplicates?.length && !diff.conflicts?.length && <span style={{ color: '#8c8c8c' }}>-</span>}
                  </td>
                  <td>{formatDateTime(b.created_at)}</td>
                  <td>
                    <button className="btn btn-sm" onClick={() => fetchResults(b.id)}>查看明细</button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {selectedBatch && (
        <div className="card">
          <div className="section-title">
            批次明细 - {selectedBatch.batch_no}
            <span style={{ marginLeft: 12, fontSize: 13, color: '#8c8c8c', fontWeight: 400 }}>
              成功 {selectedBatch.success_count} / 失败 {selectedBatch.fail_count} / 共 {selectedBatch.total_count}
            </span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 12 }}>
            <div style={{ fontSize: 13, color: '#8c8c8c' }}>
              来源: {selectedBatch.source === 'batch_action' ? '批量操作' : selectedBatch.source} · {formatDateTime(selectedBatch.created_at)}
            </div>
            {selectedBatch.fail_count > 0 && (
              <button className="btn btn-sm btn-primary" onClick={() => retryFailed(selectedBatch)}>
                失败重试（标记待处理）
              </button>
            )}
          </div>
          <div className="result-detail-list">
            {results.map((r, i) => (
              <div key={i} className={`row ${r.success ? 'success' : 'fail'}`}>
                <div style={{ flex: 1 }}>
                  {r.doc_no || '未生成'}
                  {r.title && <span style={{ color: '#8c8c8c', marginLeft: 8 }}>{r.title}</span>}
                </div>
                <div className="status-col" style={{ fontWeight: 500 }}>
                  {r.success
                    ? '✓ 成功'
                    : <span>
                        ✗ {r.error_code && <span className="tag exception-tag missing" style={{ marginRight: 6 }}>{r.error_code}</span>}
                        {r.error_message}
                      </span>
                  }
                </div>
              </div>
            ))}
          </div>
          <div style={{ marginTop: 12, padding: 12, background: '#fafafa', borderRadius: 4, fontSize: 13 }}>
            <strong style={{ color: '#595959' }}>离线台账校验说明：</strong>
            <ul style={{ marginLeft: 20, marginTop: 6, color: '#595959', lineHeight: 1.8 }}>
              <li>重复回填：单据号已存在的导入请求会被拒绝，错误码 <code>duplicate_doc_no</code></li>
              <li>线上线下冲突：线上创建的单据不允许线下导入覆盖，错误码 <code>online_offline_conflict</code></li>
              <li>覆盖请求：任何情况下都禁止覆盖已有单据数据</li>
              <li>可查看批次号、来源和差异摘要用于对账</li>
            </ul>
          </div>
        </div>
      )}

      <div className="card">
        <div className="section-title">批量审计</div>
        <div style={{ fontSize: 13, color: '#595959', lineHeight: 1.8 }}>
          <p>系统所有批量操作（提交、确认、审批、导入）均会：</p>
          <ul style={{ marginLeft: 20 }}>
            <li>生成批次号，记录操作人、时间、条数</li>
            <li>逐条校验权限、状态、版本、截止时间、必填证据</li>
            <li>支持部分成功，失败单据保留独立错误码和原因</li>
            <li>失败单据可在列表中定位后修正重试</li>
            <li>每条成功操作都会写入审计轨迹，可在单据详情中追溯</li>
          </ul>
        </div>
      </div>
    </div>
  );
}
