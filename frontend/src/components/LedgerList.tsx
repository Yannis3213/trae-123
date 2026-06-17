import { useEffect, useState } from 'react';
import { listLedgers, getCurrentUser, type Ledger, type User } from '../lib/api';
import {
  STATUS_MAP,
  PHASE_MAP,
  ROLE_MAP,
  EXCEPTION_MAP,
  ACTION_MAP,
  formatTime,
} from '../lib/constants';

export default function LedgerList() {
  const [user, setUser] = useState<User | null>(null);
  const [ledgers, setLedgers] = useState<Ledger[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [fComplaintNo, setFComplaintNo] = useState('');
  const [fBatchNo, setFBatchNo] = useState('');
  const [fActionType, setFActionType] = useState('');
  const [fException, setFException] = useState('');

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await listLedgers({
        complaint_no: fComplaintNo || undefined,
        batch_no: fBatchNo || undefined,
        action_type: fActionType || undefined,
        has_exception: fException || undefined,
      });
      setLedgers(res.data);
      setTotal(res.total);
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

  if (!user) return null;

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>线下台账</h1>
          <div className="sub">
            记录投诉处理单的全部操作轨迹：导入、签收、退回、办理、复核、归档、补正、异常拦截
          </div>
        </div>
      </div>

      <div className="card">
        <div className="filters">
          <input
            placeholder="投诉单号"
            value={fComplaintNo}
            onChange={(e) => setFComplaintNo(e.target.value)}
          />
          <input
            placeholder="批次号"
            value={fBatchNo}
            onChange={(e) => setFBatchNo(e.target.value)}
          />
          <select value={fActionType} onChange={(e) => setFActionType(e.target.value)}>
            <option value="">全部操作类型</option>
            <option value="import">导入创建</option>
            <option value="sign">签收</option>
            <option value="return">退回补正</option>
            <option value="handle">办理补救</option>
            <option value="review">经理复盘</option>
            <option value="archive">归档</option>
            <option value="correct">补正</option>
            <option value="exception">异常拦截</option>
            <option value="timeout">超时标记</option>
            <option value="duplicate">重复拦截</option>
          </select>
          <select value={fException} onChange={(e) => setFException(e.target.value)}>
            <option value="">全部异常</option>
            <option value="true">仅异常</option>
          </select>
          <button className="btn btn-primary btn-sm" onClick={load}>查询</button>
        </div>

        {error && <div className="alert alert-error">{error}</div>}

        {loading ? (
          <div className="text-muted" style={{ padding: 40, textAlign: 'center' }}>加载中...</div>
        ) : (
          <table>
            <thead>
              <tr>
                <th>时间</th>
                <th>投诉单号</th>
                <th>批次号</th>
                <th>操作</th>
                <th>状态变更</th>
                <th>阶段变更</th>
                <th>操作人 / 角色</th>
                <th>异常</th>
                <th>备注 / Diff</th>
              </tr>
            </thead>
            <tbody>
              {ledgers.map((l) => (
                <tr key={l.id}>
                  <td style={{ whiteSpace: 'nowrap' }}>{formatTime(l.created_at)}</td>
                  <td style={{ fontFamily: 'monospace' }}>
                    <a href={`/complaints/${l.complaint_id}`}>{l.complaint_no}</a>
                  </td>
                  <td style={{ fontFamily: 'monospace', fontSize: 12 }}>{l.batch_no || '-'}</td>
                  <td>
                    <span className={l.exception_type ? 'badge badge-exception' : 'badge badge-phase'}>
                      {ACTION_MAP[l.action_type] || l.action_type}
                    </span>
                  </td>
                  <td style={{ fontSize: 13 }}>
                    {l.from_status && l.to_status ? (
                      <>
                        {STATUS_MAP[l.from_status]?.label || l.from_status} →{' '}
                        {STATUS_MAP[l.to_status]?.label || l.to_status}
                      </>
                    ) : (
                      <span className="text-muted">-</span>
                    )}
                  </td>
                  <td style={{ fontSize: 13 }}>
                    {l.from_phase && l.to_phase ? (
                      <>
                        {PHASE_MAP[l.from_phase]} → {PHASE_MAP[l.to_phase]}
                      </>
                    ) : (
                      <span className="text-muted">-</span>
                    )}
                  </td>
                  <td>
                    <div>{l.operator_name}</div>
                    <div className="text-muted" style={{ fontSize: 12 }}>
                      {ROLE_MAP[l.operator_role] || l.operator_role}
                    </div>
                  </td>
                  <td>
                    {l.exception_type ? (
                      <span className="badge badge-exception">
                        {EXCEPTION_MAP[l.exception_type] || l.exception_type}
                      </span>
                    ) : (
                      <span className="text-muted">-</span>
                    )}
                    {l.duplicate_of && (
                      <div className="text-muted" style={{ fontSize: 12 }}>
                        与 {l.duplicate_of} 重复
                      </div>
                    )}
                  </td>
                  <td style={{ maxWidth: 320, fontSize: 13 }}>
                    {l.remark && <div>{l.remark}</div>}
                    {l.exception_reason && (
                      <div style={{ color: '#991b1b', marginTop: 2 }}>{l.exception_reason}</div>
                    )}
                    {l.diff_data && (
                      <div
                        style={{
                          marginTop: 4,
                          fontSize: 11,
                          fontFamily: 'monospace',
                          background: '#fffbeb',
                          padding: 6,
                          borderRadius: 4,
                          color: '#92400e',
                          wordBreak: 'break-all',
                        }}
                      >
                        Diff: {l.diff_data}
                      </div>
                    )}
                    {!l.remark && !l.exception_reason && !l.diff_data && (
                      <span className="text-muted">-</span>
                    )}
                  </td>
                </tr>
              ))}
              {ledgers.length === 0 && (
                <tr>
                  <td colSpan={9} style={{ textAlign: 'center', padding: 40 }} className="text-muted">
                    暂无台账记录
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        )}

        <div className="text-muted mt-16">共 {total} 条记录</div>
      </div>
    </div>
  );
}
