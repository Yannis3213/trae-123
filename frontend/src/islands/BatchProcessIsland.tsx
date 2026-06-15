import { useEffect, useState } from 'react';
import { api, statusLabelMap, type BatchProcessResponse, type BatchResult } from '../lib/api';
import { useAuthStore } from '../lib/api';

export default function BatchProcessIsland() {
  const { user, isLoggedIn } = useAuthStore();
  const [orderIds, setOrderIds] = useState<string[]>([]);
  const [orders, setOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [action, setAction] = useState('accept');
  const [opinion, setOpinion] = useState('');
  const [evidence, setEvidence] = useState('');
  const [processing, setProcessing] = useState(false);
  const [results, setResults] = useState<BatchResult[] | null>(null);
  const [summary, setSummary] = useState<{
    total: number;
    success_count: number;
    fail_count: number;
    action_label?: string;
    audit_note?: string;
  } | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const ids = params.get('ids');
    if (ids) {
      const idArr = ids.split(',').filter(Boolean);
      setOrderIds(idArr);
    }
  }, []);

  const getActionOptions = () => {
    if (!user) return [];
    if (user.role === 'supervisor') {
      return [
        { key: 'accept', label: '接单' },
        { key: 'return_clerk', label: '退回文员' },
      ];
    }
    if (user.role === 'station_chief') {
      return [
        { key: 'pass', label: '验收通过' },
        { key: 'return_supervisor', label: '退回监督员' },
        { key: 'return_clerk', label: '退回文员' },
      ];
    }
    return [];
  };

  const actionOptions = getActionOptions();

  useEffect(() => {
    if (actionOptions.length > 0 && !actionOptions.find((a) => a.key === action)) {
      setAction(actionOptions[0].key);
    }
  }, [actionOptions, user?.role]);

  const fetchOrders = async () => {
    if (orderIds.length === 0) return;
    setLoading(true);
    try {
      const all = await api.listOrders();
      const list = all.list.filter((o: any) => orderIds.includes(o.id));
      setOrders(list);
      if (list.length > 0) {
        const firstStatus = list[0].status;
        if (firstStatus === 'accepted' && user?.role === 'station_chief') {
          setAction('pass');
        } else if (firstStatus === 'pending' && user?.role === 'supervisor') {
          setAction('accept');
        }
      }
    } catch (err: any) {
      setMessage(err?.message || '加载失败');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchOrders();
  }, [orderIds, isLoggedIn, user?.role]);

  useEffect(() => {
    if (message) {
      const t = setTimeout(() => setMessage(''), 3000);
      return () => clearTimeout(t);
    }
  }, [message]);

  const canProcess = (order: any) => {
    if (!user) return false;
    if (order.status === 'passed') return false;
    if (order.current_handler !== user.username) return false;
    if (user.role === 'supervisor' && order.status !== 'pending') return false;
    if (user.role === 'station_chief' && order.status !== 'accepted') return false;
    return true;
  };

  const processableCount = orders.filter((o) => canProcess(o)).length;

  const handleBatch = async () => {
    if (processableCount === 0) {
      setMessage('没有可处理的单据');
      return;
    }
    if (!evidence.trim()) {
      setMessage('请填写证据说明');
      return;
    }
    setProcessing(true);
    setResults(null);
    setSummary(null);
    try {
      const ids = orders.filter((o) => canProcess(o)).map((o) => o.id);
      const res = (await api.batchProcess({
        order_ids: ids,
        action,
        opinion,
        evidence,
      })) as unknown as BatchProcessResponse;
      setResults(res.results);
      setSummary({
        total: res.total,
        success_count: res.success_count,
        fail_count: res.fail_count,
        action_label: res.action_label,
        audit_note: res.audit_note,
      });
      setMessage(`批量${res.action_label}完成：成功 ${res.success_count}，失败 ${res.fail_count}`);
      fetchOrders();
    } catch (err: any) {
      setMessage(err?.message || '批量处理失败');
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="page-container">
      {message && (
        <div className="toast" style={{ position: 'fixed', top: '60px', right: '20px', zIndex: 9999 }}>
          {message}
        </div>
      )}

      <div className="card">
        <div className="card-header">
          <h3 style={{ margin: 0 }}>批量处理</h3>
          <div className="header-actions">
            <button className="btn btn-default btn-sm" onClick={fetchOrders}>
              刷新
            </button>
          </div>
        </div>

        <div className="card-body">
          <div className="stat-grid" style={{ gridTemplateColumns: 'repeat(3, 1fr)' }}>
            <div className="stat-card">
              <div className="stat-value">{orders.length}</div>
              <div className="stat-label">已选单据</div>
            </div>
            <div className="stat-card accepted">
              <div className="stat-value">{processableCount}</div>
              <div className="stat-label">可处理</div>
            </div>
            <div className="stat-card" style={{ background: '#f8d7da' }}>
              <div className="stat-value" style={{ color: '#721c24' }}>
                {orders.length - processableCount}
              </div>
              <div className="stat-label" style={{ color: '#721c24' }}>不可处理</div>
            </div>
          </div>

          {actionOptions.length > 0 && (
            <div className="form-group" style={{ marginTop: 20 }}>
              <label>批量操作</label>
              <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
                {actionOptions.map((a) => (
                  <button
                    key={a.key}
                    className={`btn ${action === a.key ? 'btn-primary' : 'btn-default'}`}
                    onClick={() => setAction(a.key)}
                  >
                    {a.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="form-group">
            <label>处理意见</label>
            <textarea
              className="input"
              rows={2}
              value={opinion}
              onChange={(e) => setOpinion(e.target.value)}
              placeholder="请输入批量处理意见（可选）"
            />
          </div>

          <div className="form-group">
            <label>证据说明 *</label>
            <input
              type="text"
              className="input"
              value={evidence}
              onChange={(e) => setEvidence(e.target.value)}
              placeholder="请提供证据材料说明，批量办理必填"
            />
          </div>

          <button
            className="btn btn-primary"
            onClick={handleBatch}
            disabled={processing || processableCount === 0}
          >
            {processing ? '处理中...' : `批量处理 (${processableCount})`}
          </button>
        </div>
      </div>

      {summary && results && (
        <div className="card">
          <div className="card-header">
            <h3 style={{ margin: 0 }}>
              处理结果
              {summary.action_label && (
                <span className="badge" style={{ marginLeft: 12, background: '#2196F3', color: '#fff' }}>
                  {summary.action_label}
                </span>
              )}
              <span className="badge badge-success" style={{ marginLeft: 12 }}>
                成功 {summary.success_count}
              </span>
              <span className="badge badge-danger" style={{ marginLeft: 8 }}>
                失败 {summary.fail_count}
              </span>
            </h3>
          </div>
          <div className="card-body">
            {summary.audit_note && (
              <div
                style={{
                  padding: '10px 12px',
                  background: '#fffbe6',
                  border: '1px solid #ffe58f',
                  borderRadius: 6,
                  marginBottom: 16,
                  fontSize: 13,
                }}
              >
                📋 审计记录：{summary.audit_note}
              </div>
            )}
            <div className="table-container">
              <table className="table">
                <thead>
                  <tr>
                    <th>单据编号</th>
                    <th>新状态</th>
                    <th>版本</th>
                    <th>结果</th>
                    <th>说明</th>
                  </tr>
                </thead>
                <tbody>
                  {results.map((r: BatchResult, i: number) => (
                    <tr key={i}>
                      <td>{r.order_no}</td>
                      <td>
                        <span className={`badge badge-${r.status}`}>
                          {statusLabelMap[r.status] || r.status}
                        </span>
                      </td>
                      <td>{r.version ? `v${r.version}` : '-'}</td>
                      <td>
                        <span className={`badge ${r.success ? 'badge-success' : 'badge-danger'}`}>
                          {r.success ? '成功' : '失败'}
                        </span>
                      </td>
                      <td>{r.message || (r.success ? '处理成功' : '-')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      <div className="card">
        <div className="card-header">
          <h3 style={{ margin: 0 }}>单据列表</h3>
        </div>
        <div className="table-container">
          <table className="table">
            <thead>
              <tr>
                <th>单据编号</th>
                <th>器材名称</th>
                <th>状态</th>
                <th>当前处理人</th>
                <th>是否可处理</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={5} style={{ textAlign: 'center', padding: 40 }}>
                    加载中...
                  </td>
                </tr>
              ) : orders.length === 0 ? (
                <tr>
                  <td colSpan={5} style={{ textAlign: 'center', padding: 40, color: '#999' }}>
                    暂无选中的单据（请从列表页选择后跳转）
                  </td>
                </tr>
              ) : (
                orders.map((order) => (
                  <tr key={order.id}>
                    <td>{order.order_no}</td>
                    <td>{order.equipment_name}</td>
                    <td>
                      <span className={`badge badge-${order.status}`}>
                        {statusLabelMap[order.status]}
                      </span>
                    </td>
                    <td>{order.current_handler_name || '-'}</td>
                    <td>
                      {canProcess(order) ? (
                        <span className="badge badge-success">可处理</span>
                      ) : (
                        <span className="badge badge-default">不可处理</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
