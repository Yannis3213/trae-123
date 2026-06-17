import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { getStats } from '../api';
import StatsPanel from '../components/StatsPanel';
import NotificationPanel from '../components/NotificationPanel';

const ROLE_LABELS = {
  agent: '客服坐席',
  supervisor: '安检主管',
  manager: '运营负责人',
};

const ROLE_PATHS = {
  agent: '/agent',
  supervisor: '/supervisor',
  manager: '/manager',
};

export default function Dashboard() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [stats, setStats] = useState(null);

  useEffect(() => {
    getStats()
      .then(setStats)
      .catch(() => {});
  }, []);

  const role = user?.role || 'agent';
  const byStatus = stats?.by_status || {};
  const pendingCount = byStatus['待审核'] || 0;
  const approvedCount = byStatus['审核通过'] || 0;
  const actionCount = role === 'manager' ? approvedCount : pendingCount;

  return (
    <div>
      <div className="banner">
        <h2>燃气报修单权限校验说明</h2>
        <p>
          燃气报修单在权限校验阶段停顿的原因：
        </p>
        <ol>
          <li>该报修单当前状态需要特定岗位角色操作（客服坐席/安检主管/运营负责人）</li>
          <li>跨角色操作将被系统拦截，确保流程合规</li>
          <li>状态流转必须按照：待审核 → 审核通过 → 已同步 顺序进行</li>
        </ol>
      </div>

      <div className="action-cards">
        {role === 'agent' && (
          <div className="action-card" onClick={() => navigate('/agent')}>
            <div className="action-info">
              <h3>您有 {actionCount} 条待处理报修单</h3>
              <p>查看并处理您提交的报修单，可编辑、补正已退回的单据</p>
            </div>
          </div>
        )}
        {role === 'supervisor' && (
          <div className="action-card" onClick={() => navigate('/supervisor')}>
            <div className="action-info">
              <h3>您有 {actionCount} 条待审核报修单</h3>
              <p>审核客服提交的报修单，批准或退回</p>
            </div>
          </div>
        )}
        {role === 'manager' && (
          <div className="action-card" onClick={() => navigate('/manager')}>
            <div className="action-info">
              <h3>您有 {actionCount} 条待确认报修单</h3>
              <p>确认已审核通过的报修单，完成最终确认</p>
            </div>
          </div>
        )}
        <div className="action-card" onClick={() => navigate(ROLE_PATHS[role])}>
          <div className="action-info">
            <h3>查看全部报修单</h3>
            <p>浏览所有报修单记录，按状态筛选查看</p>
          </div>
        </div>
      </div>

      <StatsPanel />

      <div className="card">
        <div className="card-title">最近通知</div>
        <NotificationPanel embedded />
      </div>
    </div>
  );
}
