import { useState } from 'react';
import { batchImport, getStoredUser, type BatchImportItem, type BatchImportResult, type WorkOrder } from '../lib/api';

interface ImportRow extends BatchImportItem {
  _key: number;
}

export default function WorkOrderBatchImport() {
  const [rows, setRows] = useState<ImportRow[]>([createEmptyRow(0)]);
  const [nextKey, setNextKey] = useState(1);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<BatchImportResult | null>(null);
  const [error, setError] = useState('');

  function createEmptyRow(key: number): ImportRow {
    return {
      _key: key,
      order_no: '',
      merchant_name: '',
      merchant_id: '',
      order_amount: 0,
      dispute_type: '',
      after_sale_arbitration: undefined,
      evidence_collection: undefined,
      compensation_confirm: undefined,
      import_source: undefined,
      deadline: undefined,
    };
  }

  function handleAddRow() {
    setRows((prev) => [...prev, createEmptyRow(nextKey)]);
    setNextKey((prev) => prev + 1);
  }

  function handleRemoveRow(key: number) {
    setRows((prev) => prev.filter((r) => r._key !== key));
  }

  function handleFieldChange(key: number, field: string, value: string | number) {
    setRows((prev) =>
      prev.map((r) => (r._key === key ? { ...r, [field]: value } : r))
    );
  }

  async function handleSubmit() {
    const user = getStoredUser();
    if (!user) {
      alert('请先登录');
      return;
    }

    const items: BatchImportItem[] = rows.map((r) => ({
      order_no: r.order_no,
      merchant_name: r.merchant_name,
      merchant_id: r.merchant_id,
      order_amount: r.order_amount,
      dispute_type: r.dispute_type,
      after_sale_arbitration: r.after_sale_arbitration || undefined,
      evidence_collection: r.evidence_collection || undefined,
      compensation_confirm: r.compensation_confirm || undefined,
      import_source: r.import_source || undefined,
      deadline: r.deadline || undefined,
    }));

    try {
      setSubmitting(true);
      setError('');
      setResult(null);
      const data = await batchImport(items, user.id);
      setResult(data);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : '导入失败');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div>
      <h2 style={{ fontSize: '20px', fontWeight: 700, color: 'var(--color-gray-900)', marginBottom: '20px' }}>批量导入工单</h2>

      <div className="card" style={{ marginBottom: '20px' }}>
        <div className="card-header">
          <span>导入数据</span>
          <button className="btn btn-primary btn-sm" onClick={handleAddRow}>+ 添加行</button>
        </div>
        <div className="card-body" style={{ overflowX: 'auto' }}>
          <table>
            <thead>
              <tr>
                <th>工单号 *</th>
                <th>商家名称 *</th>
                <th>商家ID</th>
                <th>金额</th>
                <th>争议类型</th>
                <th>售后仲裁</th>
                <th>证据收集</th>
                <th>赔付确认</th>
                <th>截止日期</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row._key}>
                  <td>
                    <input
                      className="form-input"
                      style={{ minWidth: '120px' }}
                      value={row.order_no}
                      onChange={(e) => handleFieldChange(row._key, 'order_no', e.target.value)}
                      placeholder="工单号"
                    />
                  </td>
                  <td>
                    <input
                      className="form-input"
                      style={{ minWidth: '120px' }}
                      value={row.merchant_name}
                      onChange={(e) => handleFieldChange(row._key, 'merchant_name', e.target.value)}
                      placeholder="商家名称"
                    />
                  </td>
                  <td>
                    <input
                      className="form-input"
                      style={{ minWidth: '100px' }}
                      value={row.merchant_id}
                      onChange={(e) => handleFieldChange(row._key, 'merchant_id', e.target.value)}
                      placeholder="商家ID"
                    />
                  </td>
                  <td>
                    <input
                      className="form-input"
                      style={{ minWidth: '80px' }}
                      type="number"
                      value={row.order_amount || ''}
                      onChange={(e) => handleFieldChange(row._key, 'order_amount', parseFloat(e.target.value) || 0)}
                      placeholder="金额"
                    />
                  </td>
                  <td>
                    <input
                      className="form-input"
                      style={{ minWidth: '100px' }}
                      value={row.dispute_type}
                      onChange={(e) => handleFieldChange(row._key, 'dispute_type', e.target.value)}
                      placeholder="争议类型"
                    />
                  </td>
                  <td>
                    <input
                      className="form-input"
                      style={{ minWidth: '100px' }}
                      value={row.after_sale_arbitration || ''}
                      onChange={(e) => handleFieldChange(row._key, 'after_sale_arbitration', e.target.value)}
                      placeholder="售后仲裁"
                    />
                  </td>
                  <td>
                    <input
                      className="form-input"
                      style={{ minWidth: '100px' }}
                      value={row.evidence_collection || ''}
                      onChange={(e) => handleFieldChange(row._key, 'evidence_collection', e.target.value)}
                      placeholder="证据收集"
                    />
                  </td>
                  <td>
                    <input
                      className="form-input"
                      style={{ minWidth: '100px' }}
                      value={row.compensation_confirm || ''}
                      onChange={(e) => handleFieldChange(row._key, 'compensation_confirm', e.target.value)}
                      placeholder="赔付确认"
                    />
                  </td>
                  <td>
                    <input
                      className="form-input"
                      style={{ minWidth: '120px' }}
                      type="date"
                      value={row.deadline || ''}
                      onChange={(e) => handleFieldChange(row._key, 'deadline', e.target.value)}
                    />
                  </td>
                  <td>
                    <button
                      className="btn btn-danger btn-sm"
                      onClick={() => handleRemoveRow(row._key)}
                      disabled={rows.length <= 1}
                    >
                      删除
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div style={{ marginBottom: '20px' }}>
        <button
          className="btn btn-primary"
          disabled={submitting || rows.length === 0}
          onClick={handleSubmit}
        >
          {submitting ? '导入中...' : '提交导入'}
        </button>
      </div>

      {error && (
        <div className="card" style={{ marginBottom: '20px', borderColor: 'var(--color-danger)' }}>
          <div className="card-body" style={{ color: 'var(--color-danger)' }}>{error}</div>
        </div>
      )}

      {result && (
        <div className="card">
          <div className="card-header">导入结果</div>
          <div className="card-body">
            <div style={{ display: 'flex', gap: '24px', marginBottom: '20px' }}>
              <div style={{ textAlign: 'center', padding: '16px 24px', background: 'var(--color-success-light)', borderRadius: '8px' }}>
                <div style={{ fontSize: '24px', fontWeight: 700, color: 'var(--color-success)' }}>{result.success_count}</div>
                <div style={{ fontSize: '13px', color: 'var(--color-gray-600)' }}>成功</div>
              </div>
              <div style={{ textAlign: 'center', padding: '16px 24px', background: 'var(--color-danger-light)', borderRadius: '8px' }}>
                <div style={{ fontSize: '24px', fontWeight: 700, color: 'var(--color-danger)' }}>{result.fail_count}</div>
                <div style={{ fontSize: '13px', color: 'var(--color-gray-600)' }}>失败</div>
              </div>
              <div style={{ textAlign: 'center', padding: '16px 24px', background: '#fff7ed', borderRadius: '8px' }}>
                <div style={{ fontSize: '24px', fontWeight: 700, color: '#c2410c' }}>{result.diff_orders.length}</div>
                <div style={{ fontSize: '13px', color: 'var(--color-gray-600)' }}>差异工单</div>
              </div>
            </div>

            {result.errors.length > 0 && (
              <div style={{ marginBottom: '16px' }}>
                <h4 style={{ fontSize: '14px', fontWeight: 600, color: 'var(--color-danger)', marginBottom: '8px' }}>失败详情</h4>
                {result.errors.map((err, idx) => (
                  <div key={idx} style={{ fontSize: '13px', color: 'var(--color-gray-600)', padding: '4px 0' }}>
                    工单号「{err.order_no || '(空)'}」：{err.reason}
                  </div>
                ))}
              </div>
            )}

            {result.diff_orders.length > 0 && (
              <div>
                <h4 style={{ fontSize: '14px', fontWeight: 600, color: '#c2410c', marginBottom: '8px' }}>差异工单</h4>
                {result.diff_orders.map((wo: WorkOrder) => (
                  <div
                    key={wo.id}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      padding: '10px 12px',
                      background: '#fff7ed',
                      borderRadius: '6px',
                      marginBottom: '8px',
                      cursor: 'pointer',
                    }}
                    onClick={() => { window.location.href = `/work-orders/${wo.id}`; }}
                  >
                    <div>
                      <span style={{ fontWeight: 600, color: 'var(--color-primary)', marginRight: '8px' }}>{wo.order_no}</span>
                      <span style={{ fontSize: '13px', color: 'var(--color-gray-600)' }}>{wo.merchant_name}</span>
                    </div>
                    <span className="diff-indicator">存在差异</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
