import React, { useEffect, useState, useRef } from 'react';
import { api, ROLE, getAuth, BATCH_STATUS_CLASS, ORDER_STATUS_CLASS, fmtDT, fmtD } from '../lib/api';

const DEMO_CSV = `order_no,style_no,style_name,fabric_type,total_qty,tail_qty,unit_price,tail_reason,process_deadline
WH-NEW-9001,FZ-9001,批量演示-男士T恤,纯棉,400,25,¥58.00,尾料裁制成品,2025-01-31
WH-NEW-9002,FZ-9002,批量演示-女士打底衫,莫代尔,300,18,¥48.00,客户订单取消,2025-02-05
WH-2024-0001,FZ-A001,覆盖测试-连衣裙,纯棉,500,23,¥128.00,尝试覆盖已归档单据,2025-01-20
WH-NEW-9003,FZ-9003,批量演示-儿童卫衣,摇粒绒,250,15,¥78.00,印花位置偏差,2025-01-28`;

export default function BatchImportIsland() {
  const { user } = getAuth();
  const role = user?.role;
  const [batches, setBatches] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [activeBatchId, setActiveBatchId] = useState<number | null>(null);
  const [selectedItems, setSelectedItems] = useState<Set<number>>(new Set());
  const [retryMode, setRetryMode] = useState('smart');
  const [retryLoading, setRetryLoading] = useState(false);
  const [orderMap, setOrderMap] = useState<Record<number, any>>({});

  const [file, setFile] = useState<File | null>(null);
  const [mode, setMode] = useState('smart');
  const [importLoading, setImportLoading] = useState(false);
  const [importError, setImportError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const loadBatches = async () => {
    setLoading(true);
    try {
      const r = await api('/api/batches');
      setBatches(r.items || []);
      if ((r.items || []).length > 0 && activeBatchId === null) {
        setActiveBatchId(r.items[0].id);
      }
    } catch (e: any) { alert(e.message || '加载失败'); }
    finally { setLoading(false); }
  };

  useEffect(() => { loadBatches(); }, []);

  const activeBatch = batches.find(b => b.id === activeBatchId) || null;
  const activeItems = activeBatch?.items || [];
  const failOrConflictItems = activeItems.filter((i: any) => ['失败', '冲突'].includes(i.status));

  useEffect(() => {
    if (!activeBatch) return;
    const ids = activeItems
      .map((i: any) => i.order_id)
      .filter((id: any) => id && !orderMap[id]);
    if (ids.length === 0) return;
    Promise.all(ids.map((id: number) => api(`/api/orders/${id}`).catch(() => null)))
      .then(results => {
        const m: Record<number, any> = { ...orderMap };
        results.forEach(r => { if (r && r.id) m[r.id] = r; });
        setOrderMap(m);
      });
  }, [activeBatchId, activeItems.length]);

  const handleImport = async () => {
    if (!file) { setImportError('请先选择文件'); return; }
    setImportLoading(true); setImportError('');
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('mode', mode);
      const r = await api('/api/batches/import', { formData: fd });
      alert(`导入完成！新增 ${r.new_count}，覆盖 ${r.overwrite_count}，冲突 ${r.conflict_count}，失败 ${r.fail_count}`);
      setFile(null); if (fileRef.current) fileRef.current.value = '';
      await loadBatches();
      setTimeout(() => setActiveBatchId(r.id), 50);
    } catch (e: any) { setImportError(e.message || '导入失败'); }
    finally { setImportLoading(false); }
  };

  const downloadDemo = () => {
    const blob = new Blob([DEMO_CSV], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = '尾货处理单-批量导入示例.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const retrySelected = async () => {
    if (!activeBatch) return;
    const ids = Array.from(selectedItems);
    if (ids.length === 0) { alert('请先选择要重试的失败/冲突条目'); return; }
    setRetryLoading(true);
    try {
      const r = await api(`/api/batches/${activeBatch.id}/retry`, { body: { item_ids: ids, mode: retryMode } });
      alert(`重试完成！成功 ${r.success_count}，冲突 ${r.conflict_count}，失败 ${r.fail_count}`);
      setSelectedItems(new Set());
      await loadBatches();
      setTimeout(() => setActiveBatchId(r.id), 50);
    } catch (e: any) { alert(e.message || '重试失败'); }
    finally { setRetryLoading(false); }
  };

  const toggleItem = (id: number) => {
    setSelectedItems(s => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id); else n.add(id);
      return n;
    });
  };

  const isRegistrar = role === ROLE.REGISTRAR;

  const getItemDetail = (item: any) => {
    if (item.status === '新增' && item.order_id) {
      const o = orderMap[item.order_id];
      return o ? `已创建单据 → 当前状态：${o.status}` : '新增成功，已创建尾货处理单';
    }
    if (item.status === '覆盖' && item.order_id) {
      const o = orderMap[item.order_id];
      return o ? `已覆盖更新 → 当前状态：${o.status}` : '覆盖成功，已更新尾货处理单';
    }
    if (item.status === '已重试' && item.order_id) {
      const o = orderMap[item.order_id];
      return o ? `重试成功 → 当前状态：${o.status}` : '重试成功，已更新尾货处理单';
    }
    if (item.status === '冲突') {
      const o = item.order_id ? orderMap[item.order_id] : null;
      if (o) {
        return `状态不可覆盖：${o.status}（${item.detail || '单据已锁定'}）`;
      }
      return item.detail || '冲突，无法处理';
    }
    if (item.status === '失败') {
      return item.last_error || item.detail || '导入失败，请检查文件格式';
    }
    return item.detail || '-';
  };

  return (
    <div>
      <div className="card mb-4">
        <div className="card-header">
          <div className="card-title">📥 批量导入尾货处理单（登记员可用）</div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="btn btn-sm" onClick={downloadDemo}>📄 下载示例CSV</button>
          </div>
        </div>
        <div className="card-body">
          {!isRegistrar && (
            <div className="alert alert-warning" style={{ marginTop: 0 }}>
              ⚠️ 当前登录身份为「{user?.role_name}」，批量导入仅「尾货处理登记员」可执行。你可以查看导入结果。
            </div>
          )}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 160px', gap: 12, alignItems: 'end' }}>
            <div className="form-item">
              <label className="label">文件 (CSV / JSON，UTF-8 或 GBK)</label>
              <input ref={fileRef} className="input" type="file" accept=".csv,.json,.txt"
                onChange={e => setFile(e.target.files?.[0] || null)} disabled={!isRegistrar} />
            </div>
            <div className="form-item">
              <label className="label">导入策略</label>
              <select className="select" value={mode} onChange={e => setMode(e.target.value)} disabled={!isRegistrar}>
                <option value="smart">智能判断（自动区分新增/覆盖/冲突）</option>
                <option value="new">全部新增（已有单号则冲突）</option>
                <option value="overwrite">覆盖更新（新单号则新增）</option>
              </select>
            </div>
            <button className="btn btn-primary w-full" onClick={handleImport}
              disabled={!isRegistrar || importLoading || !file}>
              {importLoading ? '导入中...' : '🚀 执行导入'}
            </button>
          </div>
          {file && (
            <div className="mt-2 text-sm text-muted">
              已选择文件：<b>{file.name}</b>（{Math.round(file.size / 1024)} KB）
            </div>
          )}
          {importError && <div className="alert alert-danger mt-2" style={{ marginBottom: 0 }}>{importError}</div>}
          <div className="divider-row">导入说明</div>
          <ul style={{ fontSize: 13, color: '#4b5563', lineHeight: 1.8, margin: 0, paddingLeft: 18 }}>
            <li><span className={'badge ' + BATCH_STATUS_CLASS['新增']}>新增</span> 尾货处理单号不存在时，创建新单（状态：待登记）</li>
            <li><span className={'badge ' + BATCH_STATUS_CLASS['覆盖']}>覆盖</span> 单号存在且未归档时，更新字段（保留审计轨迹）</li>
            <li><span className={'badge ' + BATCH_STATUS_CLASS['冲突']}>冲突</span> 单号存在且已归档/复核通过，无法覆盖（可点击单号查看被冲突单据）</li>
            <li><span className={'badge ' + BATCH_STATUS_CLASS['失败']}>失败</span> 字段校验错误等；失败记录不会丢失，勾选后可重试</li>
          </ul>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '320px 1fr', gap: 16 }}>
        <div className="card">
          <div className="card-header">
            <div className="card-title">批次列表（{batches.length}）</div>
            <button className="btn btn-sm" onClick={loadBatches} disabled={loading}>🔄 刷新</button>
          </div>
          <div style={{ maxHeight: 500, overflow: 'auto' }}>
            {batches.length === 0 && <div className="empty">{loading ? '加载中...' : '暂无批次'}</div>}
            {batches.map(b => (
              <div key={b.id} onClick={() => setActiveBatchId(b.id)}
                   style={{ padding: '12px 16px', cursor: 'pointer', borderBottom: '1px solid #f3f4f6',
                            background: activeBatchId === b.id ? '#eff6ff' : 'transparent' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                  <b style={{ fontSize: 14 }}>{b.batch_no}</b>
                  <span className="badge" style={{
                    background: b.status === '完成' ? '#f0fdf4' : '#fffbeb',
                    color: b.status === '完成' ? '#166534' : '#92400e',
                    border: '1px solid' + (b.status === '完成' ? '#bbf7d0' : '#fde68a')
                  }}>{b.status}</span>
                </div>
                <div className="text-sm text-muted mt-1" style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{b.file_name}</div>
                <div className="text-sm mt-1">
                  <span style={{ color: '#059669' }}>新增{b.new_count}</span>
                  &nbsp;·&nbsp;
                  <span style={{ color: '#2563eb' }}>覆盖{b.overwrite_count}</span>
                  &nbsp;·&nbsp;
                  <span style={{ color: '#d97706' }}>冲突{b.conflict_count}</span>
                  &nbsp;·&nbsp;
                  <span style={{ color: '#dc2626' }}>失败{b.fail_count}</span>
                </div>
                <div className="text-sm text-muted mt-1">{fmtDT(b.imported_at)}</div>
                {b.retry_parent_id && (
                  <div className="text-sm mt-1" style={{ color: '#0284c7' }}>
                    ↩️ 由批次 #{b.retry_parent_id} 重试生成
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <div className="card-title">
              批次结果详情
              {activeBatch && (
                <span className="text-sm text-muted" style={{ fontWeight: 400, marginLeft: 10 }}>
                  {activeBatch.batch_no} · 新增 <b style={{ color: '#059669' }}>{activeBatch.new_count}</b>
                  &nbsp;·&nbsp;覆盖 <b style={{ color: '#2563eb' }}>{activeBatch.overwrite_count}</b>
                  &nbsp;·&nbsp;冲突 <b style={{ color: '#d97706' }}>{activeBatch.conflict_count}</b>
                  &nbsp;·&nbsp;失败 <b style={{ color: '#dc2626' }}>{activeBatch.fail_count}</b>
                </span>
              )}
            </div>
            {failOrConflictItems.length > 0 && (
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <select className="select" style={{ width: 160 }} value={retryMode} onChange={e => setRetryMode(e.target.value)} disabled={!isRegistrar}>
                  <option value="smart">智能判断</option>
                  <option value="overwrite">覆盖模式</option>
                  <option value="new">强制新增</option>
                </select>
                <button className="btn btn-primary btn-sm" onClick={retrySelected}
                  disabled={!isRegistrar || selectedItems.size === 0 || retryLoading}>
                  ↩️ 重试选中等 ({selectedItems.size}/{failOrConflictItems.length})
                </button>
              </div>
            )}
          </div>
          <div style={{ overflowX: 'auto' }}>
            <table className="table">
              <thead>
                <tr>
                  {failOrConflictItems.length > 0 && <th style={{ width: 44 }}></th>}
                  <th style={{ width: 60 }}>行号</th>
                  <th style={{ width: 160 }}>尾货处理单号</th>
                  <th style={{ width: 80 }}>结果</th>
                  <th>详情说明</th>
                  <th style={{ width: 80 }}>关联单据状态</th>
                  <th style={{ width: 70 }}>重试次数</th>
                  <th style={{ width: 140 }}>操作</th>
                </tr>
              </thead>
              <tbody>
                {!activeBatch && (
                  <tr><td colSpan={8} className="empty">{loading ? '加载中...' : '请选择左侧批次'}</td></tr>
                )}
                {activeBatch && activeItems.length === 0 && (
                  <tr><td colSpan={8} className="empty">该批次无条目</td></tr>
                )}
                {activeItems.map((item: any) => {
                  const needCheck = ['失败', '冲突'].includes(item.status);
                  const linkedOrder = item.order_id ? orderMap[item.order_id] : null;
                  const detailText = getItemDetail(item);
                  return (
                    <tr key={item.id} style={needCheck ? { background: '#fefce8' } : undefined}>
                      {failOrConflictItems.length > 0 && <td>
                        {needCheck && isRegistrar ? (
                          <input type="checkbox" checked={selectedItems.has(item.id)}
                            onChange={() => toggleItem(item.id)} />
                        ) : null}
                      </td>}
                      <td>{item.row_index}</td>
                      <td>
                        {item.order_id ? (
                          <a href={`/orders/detail?id=${item.order_id}`} style={{ color: '#2563eb', fontWeight: 600 }}>{item.order_no}</a>
                        ) : (
                          <span style={{ color: needCheck ? '#dc2626' : '#6b7280' }}>{item.order_no}</span>
                        )}
                      </td>
                      <td>
                        <span className={'badge ' + (BATCH_STATUS_CLASS[item.status] || 'bg-gray-100')}>{item.status}</span>
                      </td>
                      <td className="text-sm">
                        {detailText}
                        {needCheck && item.last_error && (
                          <div style={{ color: '#dc2626', marginTop: 2, fontSize: 12 }}>{item.last_error}</div>
                        )}
                      </td>
                      <td>
                        {linkedOrder ? (
                          <span className={'badge ' + (ORDER_STATUS_CLASS[linkedOrder.status] || 'bg-gray-100 text-gray-700 border-gray-200')} style={{ fontSize: 11 }}>{linkedOrder.status}</span>
                        ) : (
                          <span className="text-muted" style={{ fontSize: 12 }}>{needCheck ? '未关联' : '-'}</span>
                        )}
                      </td>
                      <td>{item.retry_count || 0}</td>
                      <td>
                        {item.order_id ? (
                          <a href={`/orders/detail?id=${item.order_id}`} className="btn btn-sm" style={{ fontSize: 12 }}>
                            查看单据 →
                          </a>
                        ) : needCheck ? (
                          <span className="text-sm" style={{ color: '#d97706' }}>待重试</span>
                        ) : (
                          <span className="text-muted" style={{ fontSize: 12 }}>-</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
