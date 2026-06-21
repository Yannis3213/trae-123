import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { serviceOrderAPI } from '../services/api';
import { useAuth } from '../contexts/AuthContext';
import BatchOperationModal from '../components/BatchOperationModal';

function ServiceOrderList() {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(false);
  const [selectedIds, setSelectedIds] = useState([]);
  const [showBatchModal, setShowBatchModal] = useState(false);
  const [filters, setFilters] = useState({
    status: '',
    current_stage: '',
    student_id: '',
    keyword: '',
    is_overdue: '',
    is_missing_materials: '',
    is_returned: '',
  });
  const { user, isAcademicTeacher, isHeadTeacher, isPrincipal } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const loadOrders = useCallback(async () => {
    setLoading(true);
    try {
      const params = { ...filters };
      Object.keys(params).forEach(key => {
        if (!params[key]) delete params[key];
      });
      const response = await serviceOrderAPI.getOrders(params);
      setOrders(response.data);
    } catch (err) {
      console.error('加载服务单失败:', err);
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    const searchParams = new URLSearchParams(location.search);
    const stage = searchParams.get('stage');
    const studentId = searchParams.get('student_id');
    if (stage) {
      setFilters(f => ({ ...f, current_stage: stage }));
    }
    if (studentId) {
      setFilters(f => ({ ...f, student_id: studentId }));
    }
  }, [location.search]);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  const handleFilterChange = (key, value) => {
    setFilters(f => ({ ...f, [key]: value }));
  };

  const handleSelectAll = (e) => {
    if (e.target.checked) {
      setSelectedIds(orders.map(o => o.id));
    } else {
      setSelectedIds([]);
    }
  };

  const handleSelect = (id, checked) => {
    if (checked) {
      setSelectedIds([...selectedIds, id]);
    } else {
      setSelectedIds(selectedIds.filter(i => i !== id));
    }
  };

  const handleBatchSubmit = async (formData) => {
    try {
      const selectedOrders = orders.filter(o => selectedIds.includes(o.id));
      const res = await serviceOrderAPI.batchOperation({
        order_ids: selectedIds,
        orders: selectedOrders.map(o => ({ id: o.id, version: o.version })),
        ...formData,
      });
      setShowBatchModal(false);
      setSelectedIds([]);
      loadOrders();
      const data = res.data;
      let msg = data.message || '批量操作完成';
      if (data.errors && data.errors.length > 0) {
        msg += `\n\n【失败详情】\n${data.errors.slice(0, 5).join('\n')}`;
        if (data.errors.length > 5) {
          msg += `\n...还有${data.errors.length - 5}条错误`;
        }
      }
      alert(msg);
    } catch (err) {
      if (err.response?.status === 409) {
        alert('并发冲突：' + (err.response.data.reason || err.response.data.error));
      } else {
        const errors = err.response?.data?.errors;
        let msg = err.response?.data?.error || '批量操作失败';
        if (errors && errors.length > 0) {
          msg += `\n\n【详情】\n${errors.slice(0, 5).join('\n')}`;
        }
        alert(msg);
      }
    }
  };

  const getStatusClass = (status) => {
    switch (status) {
      case '待确认': return 'status-pending';
      case '异常': return 'status-exception';
      case '已复查': return 'status-reviewed';
      default: return 'status-pending';
    }
  };

  const canShowOperationButtons = (order) => {
    if (isAcademicTeacher()) {
      return order.current_stage === '登记';
    }
    if (isHeadTeacher()) {
      return order.current_stage === '过程核验';
    }
    if (isPrincipal()) {
      return order.current_stage === '复核归档';
    }
    return false;
  };

  return (
    <div>
      <h2 className="page-title">课程服务单台账</h2>

      <div className="card">
        {filters.student_id && (
          <div style={{ marginBottom: '16px', padding: '12px', background: '#e6f7ff', borderRadius: '4px' }}>
            <strong>学员档案筛选模式</strong>：当前只显示指定学员的服务单
            <button
              className="link-btn"
              style={{ marginLeft: '12px' }}
              onClick={() => handleFilterChange('student_id', '')}
            >
              清除学员筛选
            </button>
            <button
              className="link-btn"
              style={{ marginLeft: '12px' }}
              onClick={() => navigate(`/history-trace?student_id=${filters.student_id}`)}
            >
              → 查看该学员历史追溯
            </button>
          </div>
        )}
        <div className="filter-bar">
          <div className="form-group">
            <label>状态</label>
            <select value={filters.status} onChange={(e) => handleFilterChange('status', e.target.value)}>
              <option value="">全部</option>
              <option value="待确认">待确认</option>
              <option value="异常">异常</option>
              <option value="已复查">已复查</option>
            </select>
          </div>
          <div className="form-group">
            <label>阶段</label>
            <select value={filters.current_stage} onChange={(e) => handleFilterChange('current_stage', e.target.value)}>
              <option value="">全部</option>
              <option value="登记">登记</option>
              <option value="过程核验">过程核验</option>
              <option value="复核归档">复核归档</option>
            </select>
          </div>
          <div className="form-group">
            <label>关键词</label>
            <input
              type="text"
              placeholder="搜索单号、学员名、学号..."
              value={filters.keyword}
              onChange={(e) => handleFilterChange('keyword', e.target.value)}
            />
          </div>
          <div className="form-group">
            <label>特殊标记</label>
            <select value={filters.is_overdue} onChange={(e) => handleFilterChange('is_overdue', e.target.value)}>
              <option value="">全部</option>
              <option value="1">逾期</option>
            </select>
          </div>
          <div className="form-group">
            <label>&nbsp;</label>
            <select value={filters.is_missing_materials} onChange={(e) => handleFilterChange('is_missing_materials', e.target.value)}>
              <option value="">全部</option>
              <option value="1">缺材料</option>
            </select>
          </div>
          <div className="form-group">
            <label>&nbsp;</label>
            <select value={filters.is_returned} onChange={(e) => handleFilterChange('is_returned', e.target.value)}>
              <option value="">全部</option>
              <option value="1">已退回</option>
            </select>
          </div>
          <div className="form-group">
            <label>&nbsp;</label>
            <button className="btn btn-default" onClick={() => setFilters({
              status: '', current_stage: '', student_id: '', keyword: '',
              is_overdue: '', is_missing_materials: '', is_returned: ''
            })}>重置</button>
          </div>
        </div>

        <div className="toolbar">
          <div className="toolbar-left">
            {isAcademicTeacher() && (
              <button className="btn btn-primary" onClick={() => navigate('/create-order')}>
                + 登记服务单
              </button>
            )}
            {selectedIds.length > 0 && isAcademicTeacher() && (
              <button className="btn btn-default" onClick={() => setShowBatchModal(true)}>
                批量操作 ({selectedIds.length})
              </button>
            )}
          </div>
          <div style={{ color: '#666', fontSize: '14px' }}>
            共 {orders.length} 条记录
          </div>
        </div>

        <table>
          <thead>
            <tr>
              <th className="checkbox-cell">
                <input
                  type="checkbox"
                  checked={selectedIds.length === orders.length && orders.length > 0}
                  onChange={handleSelectAll}
                />
              </th>
              <th>服务单号</th>
              <th>学员</th>
              <th>学号</th>
              <th>类型</th>
              <th>状态</th>
              <th>当前阶段</th>
              <th>异常标记</th>
              <th>版本</th>
              <th>创建人</th>
              <th>创建时间</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            {orders.map(order => (
              <tr key={order.id}>
                <td className="checkbox-cell">
                  <input
                    type="checkbox"
                    checked={selectedIds.includes(order.id)}
                    onChange={(e) => handleSelect(order.id, e.target.checked)}
                  />
                </td>
                <td>
                  <button className="link-btn" onClick={() => navigate(`/service-orders/${order.id}`)}>
                    {order.order_no}
                  </button>
                </td>
                <td>
                  <button
                    className="link-btn"
                    onClick={() => navigate(`/service-orders?student_id=${order.student_id}`)}
                    title="查看该学员所有服务单"
                  >
                    {order.student_name}
                  </button>
                </td>
                <td>{order.student_no}</td>
                <td>{order.type}</td>
                <td>
                  <span className={`status-tag ${getStatusClass(order.status)}`}>
                    {order.status}
                  </span>
                </td>
                <td><span className="stage-tag">{order.current_stage}</span></td>
                <td>
                  {order.is_overdue && <span className="status-tag status-exception" style={{ marginRight: '4px' }}>逾期</span>}
                  {order.is_missing_materials && <span className="status-tag status-exception" style={{ marginRight: '4px' }}>缺材料</span>}
                  {order.is_returned && <span className="status-tag status-pending">已退回</span>}
                  {!order.is_overdue && !order.is_missing_materials && !order.is_returned && '-'}
                </td>
                <td>v{order.version}</td>
                <td>{order.creator_name}</td>
                <td>{new Date(order.created_at).toLocaleDateString()}</td>
                <td>
                  <button className="link-btn" onClick={() => navigate(`/service-orders/${order.id}`)}>
                    详情
                  </button>
                  <button
                    className="link-btn"
                    style={{ marginLeft: '8px' }}
                    onClick={() => navigate(`/history-trace?student_id=${order.student_id}`)}
                    title="查看该学员历史追溯"
                  >
                    追溯
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        {loading && <div style={{ textAlign: 'center', padding: '40px' }}>加载中...</div>}
        {!loading && orders.length === 0 && (
          <div style={{ textAlign: 'center', padding: '40px', color: '#999' }}>暂无数据</div>
        )}
      </div>

      {showBatchModal && (
        <BatchOperationModal
          selectedOrders={orders.filter(o => selectedIds.includes(o.id))}
          role={user?.role}
          onSubmit={handleBatchSubmit}
          onClose={() => setShowBatchModal(false)}
        />
      )}
    </div>
  );
}

export default ServiceOrderList;
