import { createSignal, createEffect } from 'solid-js';
import { useNavigate } from '@solidjs/router';
import { api, statusMap, roleMap } from '../api';

export default function Workbench() {
  const navigate = useNavigate();
  const [statistics, setStatistics] = createSignal(null);
  const [recentOrders, setRecentOrders] = createSignal([]);
  const [user, setUser] = createSignal(null);

  createEffect(() => {
    const userStr = localStorage.getItem('user');
    if (userStr) {
      setUser(JSON.parse(userStr));
    }
    loadData();
  });

  const loadData = async () => {
    try {
      const [stats, orders] = await Promise.all([
        api.getStatistics(),
        api.getOrders({ page: 1, page_size: 5 }),
      ]);
      setStatistics(stats);
      setRecentOrders(orders.items || []);
    } catch (e) {
      console.error(e);
    }
  };

  const renderCurrentHandler = (order) => {
    const handler = order.current_handler;
    const role = order.current_role;
    if (handler) return handler;
    if (role) return roleMap[role] || role;
    return '-';
  };

  return (
    <div>
      <div class="card">
        <div style={{ display: 'flex', alignItems: 'center', marginBottom: '20px' }}>
          <div style={{ fontSize: '24px', marginRight: '16px' }}>👋</div>
          <div>
            <div style={{ fontSize: '18px', fontWeight: '600' }}>
              欢迎回来，{user()?.real_name || '用户'}
            </div>
            <div style={{ color: '#888', marginTop: '4px' }}>
              角色：{roleMap[user()?.role] || user()?.role}
            </div>
          </div>
        </div>
      </div>

      <div class="stat-cards">
        <div class="stat-card primary">
          <div class="stat-value">{statistics()?.total_orders || 0}</div>
          <div class="stat-label">全部理疗服务单</div>
        </div>
        <div class="stat-card warning">
          <div class="stat-value">{statistics()?.pending_assignment || 0}</div>
          <div class="stat-label">待分派</div>
        </div>
        <div class="stat-card info">
          <div class="stat-value">{statistics()?.transferred || 0}</div>
          <div class="stat-label">已转办</div>
        </div>
        <div class="stat-card success">
          <div class="stat-value">{statistics()?.visited || 0}</div>
          <div class="stat-label">已回访</div>
        </div>
      </div>

      <div class="workbench-grid">
        <div>
          <div class="card">
            <div class="workbench-section-title">
              <span>📋 理疗排班</span>
              <span class="link" onClick={() => navigate('/orders')}>查看全部 →</span>
            </div>
            <table class="table">
              <thead>
                <tr>
                  <th>服务单号</th>
                  <th>患者姓名</th>
                  <th>理疗项目</th>
                  <th>排班时间</th>
                  <th>当前处理人</th>
                  <th>状态</th>
                </tr>
              </thead>
              <tbody>
                {recentOrders().map(order => (
                  <tr onClick={() => navigate(`/orders/${order.id}`)} style={{ cursor: 'pointer' }}>
                    <td style={{ fontSize: '12px', color: '#666' }}>{order.order_no}</td>
                    <td>{order.patient_name}</td>
                    <td style={{ fontSize: '13px', color: '#666' }}>{order.therapy_items || '-'}</td>
                    <td style={{ fontSize: '13px' }}>
                      {order.schedule_date} {order.schedule_time}
                    </td>
                    <td style={{ fontSize: '13px' }}>{renderCurrentHandler(order)}</td>
                    <td>
                      <span
                        class="status-tag"
                        style={{ background: statusMap[order.status]?.color || '#999' }}
                      >
                        {statusMap[order.status]?.label || order.status}
                      </span>
                    </td>
                  </tr>
                ))}
                {recentOrders().length === 0 && (
                  <tr>
                    <td colspan="6" style={{ textAlign: 'center', color: '#999', padding: '40px' }}>
                      暂无数据
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <div class="card">
            <div class="workbench-section-title">
              <span>✅ 疗效反馈</span>
            </div>
            <div style={{ color: '#666', fontSize: '14px', padding: '20px 0' }}>
              <p style={{ marginBottom: '12px' }}>• 今日完成回访：{statistics()?.today_orders || 0} 例</p>
              <p style={{ marginBottom: '12px' }}>• 本周理疗服务：{statistics()?.this_week_orders || 0} 例</p>
              <p>• 本月理疗服务：{statistics()?.this_month_orders || 0} 例</p>
            </div>
          </div>
        </div>

        <div>
          <div class="card">
            <div class="workbench-section-title">
              <span>📥 项目登记快捷入口</span>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <button
                class="btn btn-primary"
                onClick={() => navigate('/import')}
                style={{ width: '100%' }}
              >
                批量导入
              </button>
              <button
                class="btn btn-default"
                onClick={() => navigate('/orders')}
                style={{ width: '100%' }}
              >
                服务单列表
              </button>
              <button
                class="btn btn-default"
                onClick={() => navigate('/import')}
                style={{ width: '100%' }}
              >
                补正处理
              </button>
            </div>
          </div>

          <div class="card">
            <div class="workbench-section-title">
              <span>📢 最近通知</span>
            </div>
            <div style={{ color: '#999', textAlign: 'center', padding: '20px 0', fontSize: '13px' }}>
              <a onClick={() => navigate('/notifications')} class="link">
                点击查看通知列表
              </a>
            </div>
          </div>

          <div class="card">
            <div class="workbench-section-title">
              <span>📊 数据概览</span>
            </div>
            <div style={{ color: '#666', fontSize: '13px', padding: '10px 0' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '10px' }}>
                <span>今日新增</span>
                <span style={{ color: '#333', fontWeight: '500' }}>{statistics()?.today_orders || 0}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '10px' }}>
                <span>本周新增</span>
                <span style={{ color: '#333', fontWeight: '500' }}>{statistics()?.this_week_orders || 0}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>本月新增</span>
                <span style={{ color: '#333', fontWeight: '500' }}>{statistics()?.this_month_orders || 0}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
