import { useEffect, useState } from 'react';
import { api, type InspectionOrder, statusLabelMap } from '../lib/api';
import { useAuthStore } from '../stores/auth';

const STATUS_TABS: { key: string; label: string }[] = [
  { key: 'pending', label: '待接单' },
  { key: 'accepted', label: '已接单' },
  { key: 'passed', label: '验收通过' },
];

export default function OrderListIsland() {
  const { user, isLoggedIn } = useAuthStore();
  const [activeTab, setActiveTab] = useState<string>('pending');
  const [orders, setOrders] = useState<InspectionOrder[]>([]);
  const [loading, setLoading] = useState(false);
  const [keyword, setKeyword] = useState('');
  const [onlyMine, setOnlyMine] = useState(false);
  const [hasException, setHasException] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [statistics, setStatistics] = useState({
    total: 0,
    pending: 0,
    accepted: 0,
    passed: 0,
    has_exception: 0,
  });
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [createForm, setCreateForm] = useState({
    order_no: '',
    equipment_name: '',
    equipment_model: '',
    inspection_date: '',
    inspector: '',
    due_date: '',
  });
  const [createLoading, setCreateLoading] = useState(false);
  const [message, setMessage] = useState<string>('');

  const canCreate = user?.role === 'clerk';

  const fetchList = async () => {
    if (!isLoggedIn) return;
    setLoading(true);
    try {
      const [res, stats] = await Promise.all([
        api.listOrders({
          status: activeTab,
          keyword,
          onlyMine,
          has_exception: hasException || undefined,
        }),
        api.statistics(),
      ]);
      setOrders(res.list);
      setStatistics(stats as any);
      setSelectedIds([]);
    } catch (err: any) {
      setMessage(err?.message || '加载失败');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchList();
  }, [activeTab, isLoggedIn, user]);

  useEffect(() => {
    if (!showCreateModal) {
      setCreateForm({
        order_no: '',
        equipment_name: '',
        equipment_model: '',
        inspection_date: '',
        inspector: '',
        due_date: '',
      });
    }
  }, [showCreateModal]);

  const handleSearch = () => {
    fetchList();
  };

  const handleTabClick = (key: string) => {
    setActiveTab(key);
    setSelectedIds([]);
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const toggleSelectAll = () => {
    if (selectedIds.length === orders.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(orders.map((o) => o.id));
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!createForm.order_no || !createForm.equipment_name) {
      setMessage('单据编号和器材名称不能为空');
      return;
    }
    setCreateLoading(true);
    try {
      const res = await api.createOrder(createForm as any);
      setShowCreateModal(false);
      setMessage(`创建成功：${res.order_no}`);
      fetchList();
    } catch (err: any) {
      setMessage(err?.message || '创建失败');
    } finally {
      setCreateLoading(false);
    }
  };

  const goToBatch = () => {
    if (selectedIds.length === 0) {
      setMessage('请先选择要批量处理的单据');
      return;
    }
    const ids = selectedIds.join(',');
    window.location.href = `/batch?ids=${encodeURIComponent(ids)}`;
  };

  const goToDetail = (id: string) => {
    window.location.href = `/orders/${id}`;
  };

  const refresh = () => {
    fetchList();
  };

  useEffect(() => {
    if (message) {
      const timer = setTimeout(() => setMessage(''), 3000);
      return () => clearTimeout(timer);
    }
  }, [message]);

  return (
    <div className="page-container">
      {message && (
        <div className="toast" style={{ position: 'fixed', top: '60px', right: '20px', zIndex: 9999 }}>
          {message}
        </div>
      )}

      <div className="stat-grid">
        <div className="stat-card">
          <div className="stat-value">{statistics.total}</div>
          <div className="stat-label">全部</div>
        </div>
        <div className="stat-card pending">
          <div className="stat-value">{statistics.pending}</div>
          <div className="stat-label">待接单</div>
        </div>
        <div className="stat-card accepted">
          <div className="stat-value">{statistics.accepted}</div>
          <div className="stat-label">已接单</div>
        </div>
        <div className="stat-card passed">
          <div className="stat-value">{statistics.passed}</div>
          <div className="stat-label">验收通过</div>
        </div>
        <div className="stat-card" style={{ background: '#fff3cd' }}>
          <div className="stat-value" style={{ color: '#856404' }}>{statistics.has_exception}</div>
          <div className="stat-label" style={{ color: '#856404' }}>有异常</div>
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <div className="tabs">
            {STATUS_TABS.map((tab) => (
              <button
                key={tab.key}
                className={`tab-btn ${activeTab === tab.key ? 'active' : ''}`}
                onClick={() => handleTabClick(tab.key)}
              >
                {tab.label}
              </button>
            ))}
          </div>
          <div className="header-actions">
            <button className="btn btn-default btn-sm" onClick={refresh}>
              刷新
            </button>
            {canCreate && (
              <button
                className="btn btn-primary btn-sm"
                onClick={() => setShowCreateModal(true)}
              >
                + 新建单据
              </button>
            )}
          </div>
        </div>

        <div className="filter-bar">
          <div className="filter-item">
            <input
              type="text"
              className="input"
              placeholder="搜索单据号、器材名称..."
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
            />
            <button className="btn btn-primary btn-sm" onClick={handleSearch}>
              搜索
            </button>
          </div>
          <label className="checkbox-label">
            <input
              type="checkbox"
              checked={onlyMine}
              onChange={(e) => setOnlyMine(e.target.checked)}
            />
            只看我处理的
          </label>
          <label className="checkbox-label">
            <input
              type="checkbox"
              checked={hasException}
              onChange={(e) => setHasException(e.target.checked)}
            />
            只看有异常
          </label>
          {selectedIds.length > 0 && (
            <button className="btn btn-primary btn-sm" onClick={goToBatch}>
              批量处理 ({selectedIds.length})
            </button>
          )}
        </div>

        <div className="table-container">
          <table className="table">
            <thead>
              <tr>
                <th style={{ width: 40 }}>
                  <input
                    type="checkbox"
                    checked={selectedIds.length === orders.length && orders.length > 0}
                    onChange={toggleSelectAll}
                  />
                </th>
                <th>单据编号</th>
                <th>器材名称</th>
                <th>状态</th>
                <th>当前处理人</th>
                <th>巡检日期</th>
                <th>截止日期</th>
                <th>来源</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={9} style={{ textAlign: 'center', padding: '40px' }}>
                    加载中...
                  </td>
                </tr>
              ) : orders.length === 0 ? (
                <tr>
                  <td colSpan={9} style={{ textAlign: 'center', padding: '40px', color: '#999' }}>
                    暂无数据
                  </td>
                </tr>
              ) : (
                orders.map((order) => (
                  <tr key={order.id}>
                    <td>
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(order.id)}
                        onChange={() => toggleSelect(order.id)}
                      />
                    </td>
                    <td>
                      <a onClick={() => goToDetail(order.id)} style={{ cursor: 'pointer', color: '#1677ff' }}>
                        {order.order_no}
                      </a>
                      {order.exception_reasons && order.exception_reasons.length > 0 && (
                        <span className="badge badge-warning" style={{ marginLeft: 8 }}>异常</span>
                      )}
                    </td>
                    <td>{order.equipment_name} {order.equipment_model ? `(${order.equipment_model})` : ''}</td>
                    <td>
                      <span className={`badge badge-${order.status}`}>
                        {statusLabelMap[order.status]}
                      </span>
                    </td>
                    <td>{order.current_handler_name || '-'}</td>
                    <td>{order.inspection_date || '-'}</td>
                    <td>{order.due_date || '-'}</td>
                    <td>{order.source || '手工创建'}</td>
                    <td>
                      <button className="btn-link" onClick={() => goToDetail(order.id)}>
                        详情
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {showCreateModal && (
        <div className="modal-overlay" onClick={() => setShowCreateModal(false)}>
          <div className="modal-content" style={{ maxWidth: 560 }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>新建器材巡检单</h3>
              <button className="modal-close" onClick={() => setShowCreateModal(false)}>
                ×
              </button>
            </div>
            <form onSubmit={handleCreate}>
              <div className="modal-body">
                <div className="form-group">
                  <label>单据编号 *</label>
                  <input
                    type="text"
                    className="input"
                    value={createForm.order_no}
                    onChange={(e) => setCreateForm({ ...createForm, order_no: e.target.value })}
                    placeholder="例如：XJ202501001"
                  />
                </div>
                <div className="form-group">
                  <label>器材名称 *</label>
                  <input
                    type="text"
                    className="input"
                    value={createForm.equipment_name}
                    onChange={(e) => setCreateForm({ ...createForm, equipment_name: e.target.value })}
                    placeholder="例如：正压式消防空气呼吸器"
                  />
                </div>
                <div className="form-group">
                  <label>规格型号</label>
                  <input
                    type="text"
                    className="input"
                    value={createForm.equipment_model}
                    onChange={(e) => setCreateForm({ ...createForm, equipment_model: e.target.value })}
                  />
                </div>
                <div className="form-row">
                  <div className="form-group">
                    <label>巡检日期</label>
                    <input
                      type="date"
                      className="input"
                      value={createForm.inspection_date}
                      onChange={(e) => setCreateForm({ ...createForm, inspection_date: e.target.value })}
                    />
                  </div>
                  <div className="form-group">
                    <label>截止日期</label>
                    <input
                      type="date"
                      className="input"
                      value={createForm.due_date}
                      onChange={(e) => setCreateForm({ ...createForm, due_date: e.target.value })}
                    />
                  </div>
                </div>
                <div className="form-group">
                  <label>巡检员</label>
                  <input
                    type="text"
                    className="input"
                    value={createForm.inspector}
                    onChange={(e) => setCreateForm({ ...createForm, inspector: e.target.value })}
                  />
                </div>
              </div>
              <div className="modal-footer">
                <button
                  type="button"
                  className="btn btn-default"
                  onClick={() => setShowCreateModal(false)}
                >
                  取消
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={createLoading}
                >
                  {createLoading ? '创建中...' : '创建'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
