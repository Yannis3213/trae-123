import { useEffect, useState } from 'react';
import {
  api, statusLabel, roleLabel,
  type InspectionOrder, type Statistics, type OrderStatus,
} from '../lib/api';
import { useAuthStore } from '../stores/auth';

export default function OrderListIsland() {
  const { user } = useAuthStore();
  const [orders, setOrders] = useState<InspectionOrder[]>([]);
  const [stats, setStats] = useState<Statistics | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [status, setStatus] = useState<OrderStatus | ''>('');
  const [keyword, setKeyword] = useState('');
  const [onlyMine, setOnlyMine] = useState(false);
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState<'all' | 'pending' | 'accepted' | 'passed'>('all');

  useEffect(() => {
    loadData();
  }, [status, keyword, onlyMine, activeTab]);

  const loadData = async () => {
    setLoading(true);
    try {
      const tabStatus = activeTab === 'all' ? '' : activeTab;
      const [ordersRes, statsRes] = await Promise.all([
        api.listOrders({ status: status || tabStatus, keyword, onlyMine }),
        api.statistics(),
      ]);
      setOrders(ordersRes.data.list);
      setStats(statsRes.data);
    } catch {} finally {
      setLoading(false);
    }
  };

  const toggleSelect = (id: string) => {
    setSelected(s => s.includes(id) ? s.filter(x => x !== id) : [...s, id]);
  };

  const toggleSelectAll = () => {
    if (selected.length === orders.length) {
      setSelected([]);
    } else {
      setSelected(orders.map(o => o.id));
    }
  };

  const goDetail = (id: string) => {
    window.location.href = `/orders/${id}`;
  };

  const goBatch = () => {
    if (selected.length === 0) {
      alert('请先选择要批量处理的单据');
      return;
    }
    localStorage.setItem('batch_selected_ids', JSON.stringify(selected));
    window.location.href = '/batch';
  };

  return (
    <div>
      {stats && (
        <div className="stats-grid">
          <div className="stat-card">
            <div className="stat-label">本站点总数</div>
            <div className="stat-value">{stats.total}</div>
          </div>
          <div className="stat-card">
            <div className="stat-label">待接单</div>
            <div className="stat-value" style={{ color: '#e6a23c' }}>{stats.pending}</div>
          </div>
          <div className="stat-card">
            <div className="stat-label">已接单</div>
            <div className="stat-value" style={{ color: '#409eff' }}>{stats.accepted}</div>
          </div>
          <div className="stat-card">
            <div className="stat-label">验收通过</div>
            <div className="stat-value" style={{ color: '#67c23a' }}>{stats.passed}</div>
          </div>
          <div className="stat-card">
            <div className="stat-label">已逾期</div>
            <div className="stat-value" style={{ color: '#f56c6c' }}>{stats.overdue}</div>
          </div>
          <div className="stat-card">
            <div className="stat-label">我的待办</div>
            <div className="stat-value" style={{ color: '#909399' }}>{stats.my_pending}</div>
          </div>
        </div>
      )}

      <div className="card">
        <div className="page-header">
          <div className="page-title">器材巡检单列表</div>
          <div style={{ display: 'flex', gap: 8 }}>
            {selected.length > 0 && (
              <span style={{ alignSelf: 'center', fontSize: 14, color: '#606266' }}>
                已选 {selected.length} 项
              </span>
            )}
            <button className="btn btn-primary" onClick={goBatch} disabled={selected.length === 0}>
              批量办理
            </button>
            <a className="btn" href="/import">批量导入</a>
          </div>
        </div>

        <div className="tabs">
          <div
            className={`tab ${activeTab === 'all' ? 'active' : ''}`}
            onClick={() => setActiveTab('all')}
          >全部</div>
          <div
            className={`tab ${activeTab === 'pending' ? 'active' : ''}`}
            onClick={() => setActiveTab('pending')}
          >待接单</div>
          <div
            className={`tab ${activeTab === 'accepted' ? 'active' : ''}`}
            onClick={() => setActiveTab('accepted')}
          >已接单</div>
          <div
            className={`tab ${activeTab === 'passed' ? 'active' : ''}`}
            onClick={() => setActiveTab('passed')}
          >验收通过</div>
        </div>

        <div className="toolbar">
          <div>
            <label>关键词搜索</label>
            <input
              className="input"
              style={{ width: 200 }}
              placeholder="单据号/器材名称"
              value={keyword}
              onChange={e => setKeyword(e.target.value)}
            />
          </div>
          <div>
            <label>状态</label>
            <select
              className="select"
              style={{ width: 140 }}
              value={status}
              onChange={e => setStatus(e.target.value as any)}
            >
              <option value="">全部状态</option>
              <option value="pending">待接单</option>
              <option value="accepted">已接单</option>
              <option value="passed">验收通过</option>
            </select>
          </div>
          <div>
            <label>&nbsp;</label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <input
                type="checkbox"
                checked={onlyMine}
                onChange={e => setOnlyMine(e.target.checked)}
              />
              只看我的待办
            </label>
          </div>
          <div>
            <label>&nbsp;</label>
            <button className="btn" onClick={loadData}>刷新</button>
          </div>
        </div>

        <table>
          <thead>
            <tr>
              <th style={{ width: 40 }}>
                <input
                  type="checkbox"
                  className="checkbox"
                  checked={selected.length === orders.length && orders.length > 0}
                  onChange={toggleSelectAll}
                />
              </th>
              <th>单据号</th>
              <th>器材名称</th>
              <th>规格型号</th>
              <th>所属站点</th>
              <th>巡检日期</th>
              <th>状态</th>
              <th>当前处理人</th>
              <th>到期日期</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={10} style={{ textAlign: 'center', padding: 40 }}>加载中...</td></tr>
            ) : orders.length === 0 ? (
              <tr><td colSpan={10} style={{ textAlign: 'center', padding: 40, color: '#909399' }}>暂无数据</td></tr>
            ) : orders.map(o => (
              <tr key={o.id}>
                <td>
                  <input
                    type="checkbox"
                    className="checkbox"
                    checked={selected.includes(o.id)}
                    onChange={() => toggleSelect(o.id)}
                  />
                </td>
                <td>
                  <a onClick={() => goDetail(o.id)} style={{ cursor: 'pointer' }}>
                    {o.order_no}
                  </a>
                  {o.import_batch_no && (
                    <span className="tag tag-info">导入批次</span>
                  )}
                </td>
                <td>{o.equipment_name}</td>
                <td>{o.equipment_model || '-'}</td>
                <td>{o.station}</td>
                <td>{o.inspection_date || '-'}</td>
                <td>
                  <span className={`badge badge-${o.status}`}>
                    {statusLabel[o.status]}
                  </span>
                  {o.is_overdue && <span className="badge badge-overdue" style={{ marginLeft: 4 }}>已逾期</span>}
                </td>
                <td>{o.current_handler || '-'}</td>
                <td>{o.due_date || '-'}</td>
                <td>
                  <button className="btn" onClick={() => goDetail(o.id)}>查看办理</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
