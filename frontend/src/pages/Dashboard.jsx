import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { appointmentAPI, exceptionAPI } from '../api';
import { showToast } from '../components/Toast';
import { QUEUE_ROLE_NAMES } from '../utils/constants';
import dayjs from 'dayjs';

export default function Dashboard() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [stats, setStats] = useState(null);
  const [recentAppointments, setRecentAppointments] = useState([]);
  const [exceptions, setExceptions] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    try {
      const [statsRes, aptRes, excRes] = await Promise.all([
        appointmentAPI.getStatistics(),
        appointmentAPI.getList({ pageSize: 5 }),
        exceptionAPI.getList({ status: '待处理' })
      ]);
      setStats(statsRes.data.statistics);
      setRecentAppointments(aptRes.data.appointments.slice(0, 5));
      setExceptions(excRes.data.exceptions.slice(0, 5));
    } catch (e) {
      showToast('加载数据失败', 'error');
    } finally {
      setLoading(false);
    }
  };

  if (loading) return <div>加载中...</div>;

  const queueRole = user?.queue_role ? QUEUE_ROLE_NAMES[user.queue_role] : null;

  return (
    <div>
      <div className="page-header">
        <h2 className="page-title">数据概览</h2>
        <div style={{ fontSize: '13px', color: '#8c8c8c' }}>
          {dayjs().format('YYYY年MM月DD日 HH:mm:ss')}
        </div>
      </div>

      <div className="stats-cards">
        <div className="stat-card">
          <div className="stat-value">{stats?.total || 0}</div>
          <div className="stat-label">全部预约单</div>
        </div>
        <div className="stat-card">
          <div className="stat-value">{stats?.pending || 0}</div>
          <div className="stat-label">待派发</div>
        </div>
        <div className="stat-card">
          <div className="stat-value">{stats?.processing || 0}</div>
          <div className="stat-label">处理中</div>
        </div>
        <div className="stat-card success">
          <div className="stat-value">{stats?.closed || 0}</div>
          <div className="stat-label">已关闭</div>
        </div>
        <div className="stat-card warning">
          <div className="stat-value">{stats?.approaching || 0}</div>
          <div className="stat-label">临期预警</div>
        </div>
        <div className="stat-card danger">
          <div className="stat-value">{stats?.overdue || 0}</div>
          <div className="stat-label">已逾期</div>
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <div className="card-title">快捷操作</div>
        </div>
        <div className="quick-actions">
          {user?.role === 'registrar' && (
            <div className="quick-action-btn" onClick={() => navigate('/appointments/new')}>
            <span className="icon">➕</span>
            <span>新建预约单</span>
          </div>
          )}
          <div className="quick-action-btn" onClick={() => navigate('/appointments')}>
            <span className="icon">📋</span>
            <span>查看全部</span>
          </div>
          {queueRole && (
            <div className="quick-action-btn" onClick={() => navigate('/my-queue')}>
            <span className="icon">👥</span>
            <span>我的队列</span>
          </div>
          )}
          {user?.role === 'auditor' && !user?.queue_role && (
            <div className="quick-action-btn" onClick={() => navigate('/appointments?status=待派发')}>
            <span className="icon">📤</span>
            <span>待派发处理</span>
          </div>
          )}
          {user?.role === 'reviewer' && (
            <div className="quick-action-btn" onClick={() => navigate('/appointments?stage=成交跟进')}>
            <span className="icon">✅</span>
            <span>待复核</span>
          </div>
          )}
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <div className="card-title">最近预约单</div>
          <button className="default" onClick={() => navigate('/appointments')}>
            查看全部 →
          </button>
        </div>
        {recentAppointments.length === 0 ? (
          <div className="empty-state">暂无数据</div>
        ) : (
          <table>
            <thead>
              <tr>
              <th>预约单号</th>
              <th>客户</th>
              <th>车型</th>
              <th>状态</th>
              <th>阶段</th>
              <th>预警</th>
              <th>到期日</th>
              <th>操作</th>
            </tr>
            </thead>
            <tbody>
              {recentAppointments.map(apt => (
                <tr key={apt.id}>
                  <td>{apt.appointment_no}</td>
                  <td>{apt.customer_name}</td>
                  <td>{apt.car_model}</td>
                  <td><span className="badge badge-status">{apt.status}</span></td>
                  <td><span className="badge badge-stage">{apt.stage}</span></td>
                  <td>
                    <span className={`badge badge-warning-${apt.warning_level === '正常' ? 'normal' : apt.warning_level === '临期' ? 'approaching' : 'overdue'}`}>
                      {apt.warning_level}
                    </span>
                  </td>
                  <td>{dayjs(apt.due_date).format('YYYY-MM-DD')}</td>
                  <td>
                    <button className="default" style={{ padding: '4px 10px', fontSize: '12px' }} onClick={() => navigate(`/appointments/${apt.id}`)}>
                      详情
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {exceptions.length > 0 && (
        <div className="card">
          <div className="card-header">
            <div className="card-title">待处理异常</div>
          </div>
          {exceptions.map(exc => (
            <div key={exc.id} className="exception-item">
              <span className="exception-type">{exc.reason_type}</span>
              <div className="exception-content">
                <strong>{exc.appointment_no}</strong> - {exc.reason_content}
              </div>
              <div className="exception-meta">
                报告人：{exc.reporter_name} | 处理人：{exc.handler_name || '未分配'} | {dayjs(exc.created_at).format('MM-DD HH:mm')}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
