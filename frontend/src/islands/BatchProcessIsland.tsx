import { useEffect, useState } from 'react';
import {
  api, statusLabel, roleLabel,
  type InspectionOrder, type BatchResult,
} from '../lib/api';
import { useAuthStore } from '../stores/auth';

export default function BatchProcessIsland() {
  const { user } = useAuthStore();
  const [orders, setOrders] = useState<InspectionOrder[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [action, setAction] = useState('');
  const [opinion, setOpinion] = useState('');
  const [evidence, setEvidence] = useState('');
  const [processing, setProcessing] = useState(false);
  const [results, setResults] = useState<BatchResult[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [keyword, setKeyword] = useState('');

  useEffect(() => {
    const saved = localStorage.getItem('batch_selected_ids');
    if (saved) {
      try {
        const ids = JSON.parse(saved);
        if (Array.isArray(ids)) setSelected(ids);
      } catch {}
    }
    loadOrders();
  }, []);

  const loadOrders = async () => {
    setLoading(true);
    try {
      const res = await api.listOrders({ keyword });
      setOrders(res.data.list.filter(o => o.status !== 'passed'));
    } catch {} finally {
      setLoading(false);
    }
  };

  const availableActions = () => {
    if (!user) return [];
    const actions: { key: string; label: string }[] = [];
    if (user.role === 'supervisor') {
      actions.push({ key: 'accept', label: '批量接单' });
      actions.push({ key: 'reject', label: '批量退回补正' });
    }
    if (user.role === 'station_chief') {
      actions.push({ key: 'pass', label: '批量验收通过' });
      actions.push({ key: 'reject', label: '批量退回补正' });
    }
    if (user.role === 'clerk') {
      actions.push({ key: 'reject', label: '批量标记退回处理' });
    }
    return actions;
  };

  const toggleSelect = (id: string) => {
    setSelected(s => s.includes(id) ? s.filter(x => x !== id) : [...s, id]);
  };

  const toggleSelectAll = () => {
    const filtered = orders.filter(o => isEligible(o));
    if (selected.length === filtered.length && filtered.length > 0) {
      setSelected([]);
    } else {
      setSelected(filtered.map(o => o.id));
    }
  };

  const isEligible = (o: InspectionOrder) => {
    if (!user) return false;
    if (o.status === 'passed') return false;
    if (user.role === 'supervisor' && o.status !== 'pending') return false;
    if (user.role === 'station_chief' && o.status !== 'accepted') return false;
    if (o.current_handler && o.current_handler !== user.username) return false;
    return true;
  };

  const handleProcess = async () => {
    if (selected.length === 0) {
      alert('请选择要处理的单据');
      return;
    }
    if (!action) {
      alert('请选择操作类型');
      return;
    }
    if ((action === 'accept' || action === 'pass') && !evidence) {
      alert('请提供证据材料');
      return;
    }

    setProcessing(true);
    setResults(null);
    try {
      const res = await api.batchProcess({
        order_ids: selected,
        action,
        opinion,
        evidence,
      });
      setResults(res.data.results);
      localStorage.removeItem('batch_selected_ids');
      loadOrders();
    } catch (err: any) {
      alert(err.message || '处理失败');
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div>
      <div className="page-header">
        <div className="page-title">批量处理</div>
        <div style={{ display: 'flex', gap: 8 }}>
          <a className="btn" href="/orders">返回列表</a>
        </div>
      </div>

      {!user && <div className="alert alert-error">请先登录</div>}

      <div className="card">
        <div className="form-row">
          <label className="form-label">操作类型</label>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {availableActions().map(a => (
              <label
                key={a.key}
                style={{
                  padding: '10px 16px',
                  border: action === a.key ? '2px solid #409eff' : '1px solid #dcdfe6',
                  borderRadius: 4,
                  cursor: 'pointer',
                  fontSize: 14,
                }}
              >
                <input
                  type="radio"
                  checked={action === a.key}
                  onChange={() => setAction(a.key)}
                  style={{ marginRight: 6 }}
                />
                {a.label}
              </label>
            ))}
          </div>
        </div>

        <div className="form-row">
          <label className="form-label">统一处理意见</label>
          <textarea
            className="textarea"
            placeholder="对所有选中单据使用相同的处理意见（可选）"
            value={opinion}
            onChange={e => setOpinion(e.target.value)}
          />
        </div>

        <div className="form-row">
          <label className="form-label">
            证据材料
            {(action === 'accept' || action === 'pass') && (
              <span style={{ color: '#f56c6c' }}> * 必填</span>
            )}
          </label>
          <textarea
            className="textarea"
            placeholder="请输入证据描述或附件链接..."
            value={evidence}
            onChange={e => setEvidence(e.target.value)}
          />
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          <span style={{ alignSelf: 'center', color: '#606266', fontSize: 14 }}>
            已选 {selected.length} 项
          </span>
          <button
            className="btn btn-primary"
            onClick={handleProcess}
            disabled={processing || selected.length === 0 || !action}
          >
            {processing ? '处理中...' : '执行批量处理'}
          </button>
        </div>
      </div>

      {results && (
        <div className="card">
          <h3 style={{ fontSize: 16, fontWeight: 500, marginBottom: 12 }}>
            处理结果
            <span className="tag tag-success" style={{ marginLeft: 8 }}>
              成功 {results.filter(r => r.success).length}
            </span>
            <span className="tag tag-danger" style={{ marginLeft: 4 }}>
              失败 {results.filter(r => !r.success).length}
            </span>
          </h3>
          <table>
            <thead>
              <tr>
                <th>单据号</th>
                <th>结果</th>
                <th>说明</th>
              </tr>
            </thead>
            <tbody>
              {results.map(r => (
                <tr key={r.order_id}>
                  <td>
                    <a href={`/orders/${r.order_id}`}>{r.order_no}</a>
                  </td>
                  <td>
                    <span className={`badge ${r.success ? 'badge-passed' : 'badge-overdue'}`}>
                      {r.success ? '成功' : '失败'}
                    </span>
                  </td>
                  <td>{r.message}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="card">
        <h3 style={{ fontSize: 16, fontWeight: 500, marginBottom: 12 }}>选择单据</h3>
        <div className="toolbar">
          <div>
            <label>搜索</label>
            <input
              className="input"
              style={{ width: 200 }}
              placeholder="单据号/器材名称"
              value={keyword}
              onChange={e => setKeyword(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && loadOrders()}
            />
          </div>
          <div>
            <label>&nbsp;</label>
            <button className="btn" onClick={loadOrders}>搜索</button>
          </div>
        </div>

        {loading ? (
          <div style={{ padding: 40, textAlign: 'center', color: '#909399' }}>加载中...</div>
        ) : orders.length === 0 ? (
          <div style={{ padding: 40, textAlign: 'center', color: '#909399' }}>暂无可处理单据</div>
        ) : (
          <table>
            <thead>
              <tr>
                <th style={{ width: 40 }}>
                  <input
                    type="checkbox"
                    className="checkbox"
                    checked={
                      selected.length === orders.filter(isEligible).length &&
                      orders.filter(isEligible).length > 0
                    }
                    onChange={toggleSelectAll}
                  />
                </th>
                <th>单据号</th>
                <th>器材名称</th>
                <th>状态</th>
                <th>当前处理人</th>
                <th>是否可处理</th>
              </tr>
            </thead>
            <tbody>
              {orders.map(o => {
                const eligible = isEligible(o);
                return (
                  <tr key={o.id} style={{ opacity: eligible ? 1 : 0.4 }}>
                    <td>
                      <input
                        type="checkbox"
                        className="checkbox"
                        checked={selected.includes(o.id)}
                        onChange={() => toggleSelect(o.id)}
                        disabled={!eligible}
                      />
                    </td>
                    <td><a href={`/orders/${o.id}`}>{o.order_no}</a></td>
                    <td>{o.equipment_name}</td>
                    <td>
                      <span className={`badge badge-${o.status}`}>{statusLabel[o.status]}</span>
                      {o.is_overdue && <span className="badge badge-overdue" style={{ marginLeft: 4 }}>已逾期</span>}
                    </td>
                    <td>{o.current_handler || '-'}</td>
                    <td>
                      {eligible ? (
                        <span className="tag tag-success">可处理</span>
                      ) : (
                        <span className="tag tag-warning">
                          {o.status === 'passed' ? '已完成' :
                           user?.role === 'supervisor' && o.status !== 'pending' ? '非待接单' :
                           user?.role === 'station_chief' && o.status !== 'accepted' ? '非已接单' :
                           o.current_handler && o.current_handler !== user?.username ? '其他处理人负责' : '不可处理'}
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
