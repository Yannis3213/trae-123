import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { serviceOrderAPI } from '../services/api';
import { useAuth } from '../contexts/AuthContext';

function Dashboard() {
  const [stats, setStats] = useState({
    total: 0,
    pending: 0,
    exception: 0,
    reviewed: 0,
  });
  const [recentOrders, setRecentOrders] = useState([]);
  const { user, isAcademicTeacher, isHeadTeacher, isPrincipal } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    try {
      const response = await serviceOrderAPI.getOrders();
      const orders = response.data;

      setStats({
        total: orders.length,
        pending: orders.filter(o => o.status === '待确认').length,
        exception: orders.filter(o => o.status === '异常').length,
        reviewed: orders.filter(o => o.status === '已复查').length,
      });

      setRecentOrders(orders.slice(0, 5));
    } catch (err) {
      console.error('加载数据失败:', err);
    }
  };

  const getStageAction = () => {
    if (isAcademicTeacher()) return { text: '登记服务单', path: '/create-order' };
    if (isHeadTeacher()) return { text: '待核验服务单', path: '/service-orders?stage=过程核验' };
    if (isPrincipal()) return { text: '待复核服务单', path: '/service-orders?stage=复核归档' };
    return { text: '查看服务单', path: '/service-orders' };
  };

  const action = getStageAction();

  return (
    <div>
      <h2 className="page-title">工作台</h2>

      <div className="stat-cards">
        <div className="stat-card">
          <div className="stat-value" style={{ color: '#1890ff' }}>{stats.total}</div>
          <div className="stat-label">服务单总数</div>
        </div>
        <div className="stat-card">
          <div className="stat-value" style={{ color: '#fa8c16' }}>{stats.pending}</div>
          <div className="stat-label">待确认</div>
        </div>
        <div className="stat-card">
          <div className="stat-value" style={{ color: '#f5222d' }}>{stats.exception}</div>
          <div className="stat-label">异常</div>
        </div>
        <div className="stat-card">
          <div className="stat-value" style={{ color: '#52c41a' }}>{stats.reviewed}</div>
          <div className="stat-label">已复查</div>
        </div>
      </div>

      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
          <h3>快捷操作</h3>
        </div>
        <div style={{ display: 'flex', gap: '12px' }}>
          <button className="btn btn-primary" onClick={() => navigate(action.path)}>
            {action.text}
          </button>
          <button className="btn btn-default" onClick={() => navigate('/service-orders')}>
            全部服务单
          </button>
          <button className="btn btn-default" onClick={() => navigate('/history-trace')}>
            历史追溯
          </button>
        </div>
      </div>

      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
          <h3>最近服务单</h3>
          <button className="link-btn" onClick={() => navigate('/service-orders')}>查看全部</button>
        </div>
        <table>
          <thead>
            <tr>
              <th>服务单号</th>
              <th>学员</th>
              <th>类型</th>
              <th>状态</th>
              <th>当前阶段</th>
              <th>创建人</th>
              <th>创建时间</th>
            </tr>
          </thead>
          <tbody>
            {recentOrders.map(order => (
              <tr key={order.id} style={{ cursor: 'pointer' }} onClick={() => navigate(`/service-orders/${order.id}`)}>
                <td>{order.order_no}</td>
                <td>{order.student_name}</td>
                <td>{order.type}</td>
                <td>
                  <span className={`status-tag status-${order.status === '待确认' ? 'pending' : order.status === '异常' ? 'exception' : 'reviewed'}`}>
                    {order.status}
                  </span>
                </td>
                <td><span className="stage-tag">{order.current_stage}</span></td>
                <td>{order.creator_name}</td>
                <td>{new Date(order.created_at).toLocaleString()}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {recentOrders.length === 0 && <div style={{ textAlign: 'center', padding: '40px', color: '#999' }}>暂无数据</div>}
      </div>

      <div className="card">
        <h3>四类演示数据</h3>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '16px', marginTop: '16px' }}>
          <div style={{ padding: '16px', background: '#fffbe6', borderRadius: '4px' }}>
            <div style={{ fontWeight: '500', color: '#d48806' }}>缺材料</div>
            <div style={{ fontSize: '13px', color: '#666', marginTop: '8px' }}>SO20240301002 退费申请，缺少家长签字确认函</div>
          </div>
          <div style={{ padding: '16px', background: '#fff1f0', borderRadius: '4px' }}>
            <div style={{ fontWeight: '500', color: '#cf1322' }}>逾期</div>
            <div style={{ fontSize: '13px', color: '#666', marginTop: '8px' }}>SO20240215003 补课安排，超过15天未处理</div>
          </div>
          <div style={{ padding: '16px', background: '#e6f7ff', borderRadius: '4px' }}>
            <div style={{ fontWeight: '500', color: '#0050b3' }}>退回</div>
            <div style={{ fontSize: '13px', color: '#666', marginTop: '8px' }}>SO20240220004 课程投诉，证据不足被退回补正</div>
          </div>
          <div style={{ padding: '16px', background: '#f6ffed', borderRadius: '4px' }}>
            <div style={{ fontWeight: '500', color: '#389e0d' }}>并发冲突</div>
            <div style={{ fontSize: '13px', color: '#666', marginTop: '8px' }}>通过版本号机制防止覆盖写入</div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default Dashboard;
