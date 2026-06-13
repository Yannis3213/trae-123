'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import HeaderLayout from '@/components/HeaderLayout';
import { useAuth } from '@/lib/auth';
import { getDeviationOrders, getStatistics, getUsers } from '@/lib/api';
import { AssignModal } from '@/components/AssignModal';
import CreateOrderModal from '@/components/CreateOrderModal';

export default function DeviationOrdersPage() {
  const { user } = useAuth();
  const [orders, setOrders] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [stats, setStats] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [filters, setFilters] = useState({
    status: '',
    warning_level: '',
    keyword: '',
  });
  const [page, setPage] = useState(1);
  const pageSize = 10;
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [showAssignModal, setShowAssignModal] = useState(false);
  const [currentOrder, setCurrentOrder] = useState<any>(null);
  const [traders, setTraders] = useState<any[]>([]);
  const [showCreateModal, setShowCreateModal] = useState(false);

  useEffect(() => {
    if (user) {
      loadData();
      loadStats();
      loadTraders();
    }
  }, [user, page, filters]);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      (window as any).refreshListData = () => {
        loadData();
        loadStats();
      };
    }
    return () => {
      if (typeof window !== 'undefined') {
        delete (window as any).refreshListData;
      }
    };
  }, [filters, page]);

  const loadData = async () => {
    setLoading(true);
    try {
      const data = await getDeviationOrders({
        ...filters,
        skip: (page - 1) * pageSize,
        limit: pageSize,
      });
      setOrders(data.items);
      setTotal(data.total);
    } catch (e: any) {
      alert(e.message || '加载失败');
    } finally {
      setLoading(false);
    }
  };

  const loadStats = async () => {
    try {
      const data = await getStatistics();
      setStats(data);
    } catch (e) {
      // ignore
    }
  };

  const loadTraders = async () => {
    try {
      const data = await getUsers();
      setTraders(data.filter((u: any) => u.role === '交易专员'));
    } catch (e) {
      // ignore
    }
  };

  const getStatusClass = (status: string) => {
    switch (status) {
      case '待分派': return 'status-pending';
      case '已转办': return 'status-processing';
      case '已回访': return 'status-review';
      case '已完结': return 'status-completed';
      default: return 'status-pending';
    }
  };

  const getWarningClass = (level: string) => {
    switch (level) {
      case '高': return 'warning-high';
      case '中': return 'warning-medium';
      default: return 'warning-low';
    }
  };

  const handleFilterChange = (key: string, value: string) => {
    setFilters((prev) => ({ ...prev, [key]: value }));
    setPage(1);
  };

  const handleSelectAll = (checked: boolean) => {
    if (checked) {
      setSelectedIds(orders.map((o) => o.id));
    } else {
      setSelectedIds([]);
    }
  };

  const handleSelectOne = (id: number, checked: boolean) => {
    if (checked) {
      setSelectedIds((prev) => [...prev, id]);
    } else {
      setSelectedIds((prev) => prev.filter((i) => i !== id));
    }
  };

  const handleAssign = (order: any) => {
    setCurrentOrder(order);
    setShowAssignModal(true);
  };

  const handleAssignSuccess = () => {
    setShowAssignModal(false);
    setCurrentOrder(null);
    loadData();
    loadStats();
  };

  const totalPages = Math.ceil(total / pageSize);

  if (!user) return null;

  return (
    <HeaderLayout>
      <div>
        <div className="stats-cards">
          <div className="stat-card">
            <div className="stat-value">{stats?.total || 0}</div>
            <div className="stat-label">全部</div>
          </div>
          <div className="stat-card pending">
            <div className="stat-value">{stats?.pending || 0}</div>
            <div className="stat-label">待分派</div>
          </div>
          <div className="stat-card processing">
            <div className="stat-value">{stats?.processing || 0}</div>
            <div className="stat-label">处理中</div>
          </div>
          <div className="stat-card completed">
            <div className="stat-value">{stats?.completed || 0}</div>
            <div className="stat-label">已完结</div>
          </div>
          <div className="stat-card exception">
            <div className="stat-value">{stats?.exception || 0}</div>
            <div className="stat-label">异常</div>
          </div>
        </div>

        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
            <div className="card-title" style={{ marginBottom: 0 }}>偏差处理单列表</div>
            {user.role === '客户经理' && (
              <button className="btn btn-primary" onClick={() => setShowCreateModal(true)}>
                + 新建偏差处理单
              </button>
            )}
          </div>

          <div className="filter-bar">
            <div className="filter-item">
              <label>状态</label>
              <select
                className="form-select"
                value={filters.status}
                onChange={(e) => handleFilterChange('status', e.target.value)}
                style={{ width: 140 }}
              >
                <option value="">全部状态</option>
                <option value="待分派">待分派</option>
                <option value="已转办">已转办</option>
                <option value="已回访">已回访</option>
                <option value="已完结">已完结</option>
              </select>
            </div>
            <div className="filter-item">
              <label>预警等级</label>
              <select
                className="form-select"
                value={filters.warning_level}
                onChange={(e) => handleFilterChange('warning_level', e.target.value)}
                style={{ width: 120 }}
              >
                <option value="">全部等级</option>
                <option value="高">高</option>
                <option value="中">中</option>
                <option value="低">低</option>
              </select>
            </div>
            <div className="filter-item">
              <label>关键词</label>
              <input
                className="form-input"
                placeholder="客户名称/单号/户号"
                value={filters.keyword}
                onChange={(e) => handleFilterChange('keyword', e.target.value)}
                style={{ width: 240 }}
              />
            </div>
            <button className="btn btn-default" onClick={() => {
              setFilters({ status: '', warning_level: '', keyword: '' });
              setPage(1);
            }}>
              重置
            </button>
          </div>

          {user.role === '交易专员' && selectedIds.length > 0 && (
            <div className="actions-bar">
              <span style={{ fontSize: 14, color: '#666' }}>
                已选择 {selectedIds.length} 项
              </span>
              <Link
                href={`/batch?ids=${selectedIds.join(',')}`}
                className="btn btn-primary btn-sm"
              >
                批量处理
              </Link>
            </div>
          )}

          <div style={{ overflowX: 'auto' }}>
            <table>
              <thead>
                <tr>
                  {user.role === '交易专员' && (
                    <th className="checkbox-cell">
                      <input
                        type="checkbox"
                        checked={selectedIds.length === orders.length && orders.length > 0}
                        onChange={(e) => handleSelectAll(e.target.checked)}
                      />
                    </th>
                  )}
                  <th>单号</th>
                  <th>客户名称</th>
                  <th>用电户号</th>
                  <th>偏差电量(度)</th>
                  <th>偏差率</th>
                  <th>预警等级</th>
                  <th>状态</th>
                  <th>当前处理人</th>
                  <th>异常类型</th>
                  <th>创建时间</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={user.role === '交易专员' ? 12 : 11} style={{ textAlign: 'center', padding: 40 }}>
                      加载中...
                    </td>
                  </tr>
                ) : orders.length === 0 ? (
                  <tr>
                    <td colSpan={user.role === '交易专员' ? 12 : 11} className="empty-state">
                      暂无数据
                    </td>
                  </tr>
                ) : (
                  orders.map((order) => (
                    <tr key={order.id}>
                      {user.role === '交易专员' && (
                        <td className="checkbox-cell">
                          <input
                            type="checkbox"
                            checked={selectedIds.includes(order.id)}
                            onChange={(e) => handleSelectOne(order.id, e.target.checked)}
                          />
                        </td>
                      )}
                      <td style={{ color: '#1890ff' }}>{order.order_no}</td>
                      <td>{order.customer_name}</td>
                      <td>{order.electricity_account}</td>
                      <td>{order.deviation_amount.toLocaleString()}</td>
                      <td>{order.deviation_rate}%</td>
                      <td className={getWarningClass(order.warning_level)}>{order.warning_level}</td>
                      <td>
                        <span className={`status-tag ${getStatusClass(order.status)}`}>
                          {order.status}
                        </span>
                      </td>
                      <td>{order.current_handler || '-'}</td>
                      <td>
                        {order.exception_type ? (
                          <span className="status-tag status-exception">
                            {order.exception_type}
                          </span>
                        ) : '-'}
                      </td>
                      <td>{new Date(order.created_at).toLocaleString()}</td>
                      <td>
                        <Link href={`/deviation-orders/${order.id}`} className="link-button">
                          查看
                        </Link>
                        {user.role === '客户经理' && order.status === '待分派' && (
                          <>
                            {' | '}
                            <button className="link-button" onClick={() => handleAssign(order)}>
                              分派
                            </button>
                          </>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {totalPages > 1 && (
            <div className="pagination">
              <button
                className="page-btn"
                disabled={page === 1}
                onClick={() => setPage((p) => p - 1)}
              >
                上一页
              </button>
              {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => (
                <button
                  key={p}
                  className={`page-btn ${p === page ? 'active' : ''}`}
                  onClick={() => setPage(p)}
                >
                  {p}
                </button>
              ))}
              <button
                className="page-btn"
                disabled={page === totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                下一页
              </button>
            </div>
          )}
        </div>
      </div>

      {showAssignModal && currentOrder && (
        <AssignModal
          order={currentOrder}
          traders={traders}
          onClose={() => setShowAssignModal(false)}
          onSuccess={handleAssignSuccess}
        />
      )}

      {showCreateModal && (
        <CreateOrderModal
          onClose={() => setShowCreateModal(false)}
          onSuccess={() => {
            setShowCreateModal(false);
            loadData();
            loadStats();
          }}
        />
      )}
    </HeaderLayout>
  );
}
