import { useEffect, useState } from 'react';
import {
  batchImport,
  listBatches,
  getBatch,
  getCurrentUser,
  type ImportBatch,
  type ImportRecord,
  type ImportItem,
  type User,
} from '../lib/api';
import { EXCEPTION_MAP, formatTime } from '../lib/constants';

const DEMO_ITEMS: ImportItem[] = [
  {
    complaint_no: 'CP20240100',
    source: '线上平台',
    guest_name: '测试住客1',
    room_no: '1001',
    hotel_name: '集团总部大酒店',
    complaint_content: '测试导入：房间水龙头漏水',
    complaint_time: '2024-01-10 09:30:00',
    remedy_deadline: '2024-01-17 09:30:00',
  },
  {
    complaint_no: 'CP20240101',
    source: '电话投诉',
    guest_name: '测试住客2',
    room_no: '1002',
    hotel_name: '集团度假酒店',
    complaint_content: '测试导入：床单不干净',
    complaint_time: '2024-01-11 14:00:00',
    remedy_deadline: '2024-01-18 14:00:00',
  },
];

export default function BatchImport() {
  const [user, setUser] = useState<User | null>(null);
  const [batches, setBatches] = useState<ImportBatch[]>([]);
  const [selectedBatch, setSelectedBatch] = useState<{
    batch: ImportBatch;
    records: ImportRecord[];
  } | null>(null);

  const [fileName, setFileName] = useState('投诉工单_导入示例.xlsx');
  const [source, setSource] = useState('线上平台');
  const [itemsText, setItemsText] = useState(JSON.stringify(DEMO_ITEMS, null, 2));
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(false);
  const [loadingList, setLoadingList] = useState(false);

  const loadBatches = async () => {
    setLoadingList(true);
    try {
      const res = await listBatches();
      setBatches(res.data);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoadingList(false);
    }
  };

  useEffect(() => {
    setUser(getCurrentUser());
    loadBatches();
  }, []);

  const onImport = async () => {
    setError('');
    setSuccess('');
    if (!user || user.role !== 'registrar') {
      setError('仅投诉处理登记员可批量导入');
      return;
    }
    let items: ImportItem[];
    try {
      items = JSON.parse(itemsText);
      if (!Array.isArray(items)) throw new Error('请输入 JSON 数组');
    } catch (e: any) {
      setError('JSON 格式错误：' + e.message);
      return;
    }

    setLoading(true);
    try {
      const res = await batchImport({
        file_name: fileName,
        source,
        items,
      });
      setSuccess(
        `导入完成：共 ${res.batch.total_count} 条，成功 ${res.batch.success_count}，异常 ${res.batch.exception_count}，重复 ${res.batch.duplicate_count}，差异 ${res.batch.diff_count}`
      );
      setSelectedBatch({ batch: res.batch, records: res.records });
      await loadBatches();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const loadBatch = async (id: number) => {
    try {
      const res = await getBatch(id);
      setSelectedBatch(res);
    } catch (err: any) {
      setError(err.message);
    }
  };

  if (!user) return null;

  const canImport = user.role === 'registrar';

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>批量导入投诉处理单</h1>
          <div className="sub">
            自动校验：批次管理 · 来源追踪 · 字段差异对比 · 重复单号拦截
          </div>
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {success && <div className="alert alert-success">{success}</div>}

      <div className="card">
        <div className="section-title">导入配置</div>
        {!canImport ? (
          <div className="alert alert-warning mb-0">
            仅投诉处理登记员可执行批量导入，请使用 registrar / 123456 登录。
          </div>
        ) : (
          <>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
              <div className="form-group">
                <label>文件名</label>
                <input value={fileName} onChange={(e) => setFileName(e.target.value)} />
              </div>
              <div className="form-group">
                <label>来源</label>
                <select value={source} onChange={(e) => setSource(e.target.value)}>
                  <option>线上平台</option>
                  <option>电话投诉</option>
                  <option>前台登记</option>
                  <option>总部转办</option>
                </select>
              </div>
            </div>
            <div className="form-group">
              <label>导入数据（JSON 数组，字段：complaint_no, source, guest_name, room_no, hotel_name, complaint_content, complaint_time, remedy_deadline）</label>
              <textarea
                value={itemsText}
                onChange={(e) => setItemsText(e.target.value)}
                rows={14}
                style={{ fontFamily: 'monospace', fontSize: 12 }}
              />
            </div>
            <div className="flex-between gap-12">
              <span className="text-muted">
                系统会对重复单号标记异常回传、对字段差异记录 Diff、对缺必填字段拦截。
              </span>
              <button className="btn btn-primary" onClick={onImport} disabled={loading}>
                {loading ? '导入中...' : '执行批量导入'}
              </button>
            </div>
          </>
        )}
      </div>

      <div className="card">
        <div className="section-title">历史批次</div>
        {loadingList ? (
          <div className="text-muted" style={{ padding: 20, textAlign: 'center' }}>加载中...</div>
        ) : (
          <table>
            <thead>
              <tr>
                <th>批次号</th>
                <th>来源</th>
                <th>文件名</th>
                <th>总数</th>
                <th>成功</th>
                <th>异常</th>
                <th>重复</th>
                <th>差异</th>
                <th>导入人</th>
                <th>时间</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {batches.map((b) => (
                <tr key={b.id}>
                  <td style={{ fontFamily: 'monospace' }}>{b.batch_no}</td>
                  <td>{b.source}</td>
                  <td>{b.file_name}</td>
                  <td>{b.total_count}</td>
                  <td style={{ color: '#16a34a' }}>{b.success_count}</td>
                  <td style={{ color: '#dc2626' }}>{b.exception_count}</td>
                  <td style={{ color: '#f59e0b' }}>{b.duplicate_count}</td>
                  <td style={{ color: '#8b5cf6' }}>{b.diff_count}</td>
                  <td>{b.imported_by_name}</td>
                  <td>{formatTime(b.created_at)}</td>
                  <td>
                    <button className="btn btn-secondary btn-sm" onClick={() => loadBatch(b.id)}>
                      查看明细
                    </button>
                  </td>
                </tr>
              ))}
              {batches.length === 0 && (
                <tr>
                  <td colSpan={11} style={{ textAlign: 'center', padding: 32 }} className="text-muted">
                    暂无导入批次
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        )}
      </div>

      {selectedBatch && (
        <div className="card">
          <div className="section-title">
            批次明细：{selectedBatch.batch.batch_no}
            <span className="text-muted" style={{ fontWeight: 400, marginLeft: 12 }}>
              成功 {selectedBatch.batch.success_count} ｜
              异常 {selectedBatch.batch.exception_count} ｜
              重复 {selectedBatch.batch.duplicate_count} ｜
              差异 {selectedBatch.batch.diff_count}
            </span>
            <button
              className="btn btn-secondary btn-sm"
              style={{ marginLeft: 12 }}
              onClick={() => setSelectedBatch(null)}
            >
              关闭
            </button>
          </div>
          <table>
            <thead>
              <tr>
                <th>行号</th>
                <th>投诉单号（点击跳转详情）</th>
                <th>结果</th>
                <th>异常类型</th>
                <th>拦截原因 / 字段差异</th>
              </tr>
            </thead>
            <tbody>
              {selectedBatch.records.map((r) => (
                <tr
                  key={r.id}
                  style={
                    r.is_exception
                      ? { background: '#fff5f5' }
                      : r.is_success
                      ? { background: '#f0fdf4' }
                      : undefined
                  }
                >
                  <td>{r.row_index}</td>
                  <td style={{ fontFamily: 'monospace' }}>
                    {r.complaint_no ? (
                      r.complaint_id ? (
                        <a
                          href={`/complaints/${r.complaint_id}`}
                          style={{
                            color: '#2563eb',
                            textDecoration: 'underline',
                            fontWeight: 600,
                          }}
                        >
                          {r.complaint_no} →
                        </a>
                      ) : (
                        <span>{r.complaint_no}</span>
                      )
                    ) : (
                      <span className="text-muted">（缺失）</span>
                    )}
                  </td>
                  <td>
                    {r.is_success ? (
                      <span className="badge badge-signed">✓ 成功入库</span>
                    ) : (
                      <span className="badge badge-exception">⛔ 已拦截</span>
                    )}
                    {r.is_duplicate && (
                      <span className="badge badge-overdue" style={{ marginLeft: 4 }}>
                        重复
                      </span>
                    )}
                    {r.is_diff && (
                      <span className="badge badge-pending" style={{ marginLeft: 4 }}>
                        有差异
                      </span>
                    )}
                  </td>
                  <td>
                    {r.exception_type ? (
                      <span className="badge badge-exception" style={{ fontSize: 13 }}>
                        🚨 {EXCEPTION_MAP[r.exception_type] || r.exception_type}
                      </span>
                    ) : (
                      <span className="text-muted">-</span>
                    )}
                    {r.duplicate_of && (
                      <div className="text-muted" style={{ fontSize: 12, marginTop: 4 }}>
                        与 <code>{r.duplicate_of}</code> 重复
                      </div>
                    )}
                  </td>
                  <td style={{ maxWidth: 520 }}>
                    {r.exception_reason && (
                      <div
                        style={{
                          fontSize: 13,
                          color: '#991b1b',
                          background: '#fef2f2',
                          padding: '8px 12px',
                          borderRadius: 4,
                          border: '1px solid #fecaca',
                          fontWeight: 500,
                          lineHeight: 1.5,
                        }}
                      >
                        🛑 拦截原因：{r.exception_reason}
                        {r.complaint_id && (
                          <div style={{ marginTop: 6 }}>
                            <a
                              href={`/complaints/${r.complaint_id}`}
                              style={{
                                color: '#991b1b',
                                textDecoration: 'underline',
                                fontSize: 12,
                              }}
                            >
                              → 前往投诉单详情查看并补正
                            </a>
                          </div>
                        )}
                      </div>
                    )}
                    {r.diff_info && (
                      <div
                        style={{
                          fontSize: 12,
                          color: '#92400e',
                          background: '#fffbeb',
                          padding: 10,
                          borderRadius: 4,
                          border: '1px solid #fde68a',
                          marginTop: r.exception_reason ? 8 : 0,
                          fontFamily: 'monospace',
                          wordBreak: 'break-all',
                          lineHeight: 1.5,
                        }}
                      >
                        <strong>📋 字段差异 Diff：</strong>
                        <br />
                        {r.diff_info}
                      </div>
                    )}
                    {!r.exception_reason && !r.diff_info && (
                      <span className="text-muted">-</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
