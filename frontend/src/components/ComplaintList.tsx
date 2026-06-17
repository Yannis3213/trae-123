import { useEffect, useState } from 'react';
import {
  listComplaints,
  getCurrentUser,
  type Complaint,
  type User,
} from '../lib/api';
import {
  STATUS_MAP,
  PHASE_MAP,
  ROLE_MAP,
  EXCEPTION_MAP,
  formatTime,
  formatDate,
} from '../lib/constants';

export default function ComplaintList() {
  const [user, setUser] = useState<User | null>(null);
  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [filterException, setFilterException] = useState('');
  const [filterBatch, setFilterBatch] = useState('');

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await listComplaints({
        status: filterStatus || undefined,
        has_exception: filterException || undefined,
        batch_no: filterBatch || undefined,
      });
      setComplaints(res.data);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setUser(getCurrentUser());
    load();
  }, []);

  useEffect(() => {
    if (user) load();
  }, [filterStatus, filterException, filterBatch]);

  const stats = {
    total: complaints.length,
    pending: complaints.filter((c) => c.status === 'pending_sign').length,
    exception: complaints.filter((c) => c.has_exception).length,
    overdue: complaints.filter((c) => c.is_overdue).length,
  };

  if (!user) return null;

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>投诉处理单列表</h1>
          <div className="sub">
            当前角色：<span className="badge badge-role">{ROLE_MAP[user.role]}</span>
            <span className="text-muted" style={{ marginLeft: 12 }}>
              住客投诉 → 补救措施 → 经理复盘（三段式办理）
            </span>
          </div>
        </div>
      </div>

      <div className="stats">
        <div className="stat-card">
          <div className="stat-label">单据总数</div>
          <div className="stat-value">{stats.total}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">待签收</div>
          <div className="stat-value">{stats.pending}</div>
        </div>
        <div className="stat-card warning">
          <div className="stat-label">异常单据</div>
          <div className="stat-value">{stats.exception}</div>
        </div>
        <div className="stat-card warning">
          <div className="stat-label">已逾期</div>
          <div className="stat-value">{stats.overdue}</div>
        </div>
      </div>

      <div className="card mb-0">
        <div className="status-legend" style={{ marginBottom: 16 }}>
          <span><span className="badge badge-pending">待签收</span> 登记员处理</span>
          <span><span className="badge badge-exception">异常回传</span> 登记员补正</span>
          <span><span className="badge badge-signed">签收完成</span> 进入办理/复核</span>
          <span><span className="badge badge-overdue">逾期</span> 超过补救截止日</span>
        </div>

        <div className="filters">
          <select value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)}>
            <option value="">全部状态</option>
            <option value="pending_sign">待签收</option>
            <option value="exception_back">异常回传</option>
            <option value="signed">签收完成</option>
          </select>
          <select value={filterException} onChange={(e) => setFilterException(e.target.value)}>
            <option value="">全部异常</option>
            <option value="true">有异常</option>
            <option value="false">无异常</option>
          </select>
          <input
            placeholder="输入批次号（如 BATCH20240101）"
            value={filterBatch}
            onChange={(e) => setFilterBatch(e.target.value)}
            style={{ width: 240 }}
          />
          <button className="btn btn-secondary btn-sm" onClick={load}>刷新</button>
        </div>

        {error && <div className="alert alert-error">{error}</div>}

        {loading ? (
          <div className="text-muted" style={{ padding: 40, textAlign: 'center' }}>加载中...</div>
        ) : (
          <table>
            <thead>
              <tr>
                <th>投诉单号</th>
                <th>批次/来源</th>
                <th>住客/房间</th>
                <th>酒店</th>
                <th>投诉时间</th>
                <th>阶段</th>
                <th>状态</th>
                <th>当前责任角色</th>
                <th>异常</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {complaints.map((c) => (
                <tr key={c.id}>
                  <td style={{ fontFamily: 'monospace' }}>{c.complaint_no}</td>
                  <td>
                    <div style={{ fontFamily: 'monospace', fontSize: 12 }}>{c.batch_no}</div>
                    <div className="text-muted">{c.source}</div>
                  </td>
                  <td>
                    <div>{c.guest_name || '-'}</div>
                    <div className="text-muted">{c.room_no || '-'}</div>
                  </td>
                  <td>{c.hotel_name || '-'}</td>
                  <td>{formatDate(c.complaint_time)}</td>
                  <td>
                    <span className="badge badge-phase">{PHASE_MAP[c.current_phase]}</span>
                    {c.is_overdue && <span className="badge badge-overdue" style={{ marginLeft: 4 }}>逾期</span>}
                  </td>
                  <td>
                    <span className={`badge ${STATUS_MAP[c.status]?.cls}`}>
                      {STATUS_MAP[c.status]?.label}
                    </span>
                  </td>
                  <td>
                    <span className="badge badge-role">{ROLE_MAP[c.current_role]}</span>
                  </td>
                  <td>
                    {c.has_exception ? (
                      <div>
                        <span className="badge badge-exception">
                          {EXCEPTION_MAP[c.exception_type] || '异常'}
                        </span>
                        {c.exception_reason && (
                          <div className="text-muted" style={{ fontSize: 12, marginTop: 4, maxWidth: 240 }}>
                            {c.exception_reason}
                          </div>
                        )}
                      </div>
                    ) : (
                      <span className="text-muted">-</span>
                    )}
                  </td>
                  <td>
                    <a className="btn btn-secondary btn-sm" href={`/complaints/${c.id}`}>
                      查看详情
                    </a>
                  </td>
                </tr>
              ))}
              {complaints.length === 0 && (
                <tr>
                  <td colSpan={10} style={{ textAlign: 'center', padding: 40 }} className="text-muted">
                    暂无投诉处理单
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
