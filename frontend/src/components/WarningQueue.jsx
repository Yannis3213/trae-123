import React, { useEffect, useState } from 'react';
import { useRole } from '../contexts/RoleContext';
import { getWarningQueue, processApplication } from '../api';

function getDaysRemaining(endDateStr) {
  const endDate = new Date(endDateStr);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  endDate.setHours(0, 0, 0, 0);
  return Math.ceil((endDate - today) / (1000 * 60 * 60 * 24));
}

const STATUS_MAP = {
  pending_review: '待审核',
  approved: '审核通过',
  returned: '已退回',
  synchronized: '已同步',
};

const PRIORITY_MAP = {
  normal: '普通',
  urgent: '紧急',
  critical: '特急',
};

export default function WarningQueue({ onSelectApplication }) {
  const { currentRole, currentHandler } = useRole();
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState(null);
  const [processingId, setProcessingId] = useState(null);

  useEffect(() => {
    fetchWarnings();
  }, [currentRole]);

  async function fetchWarnings() {
    setLoading(true);
    try {
      const result = await getWarningQueue(currentRole);
      setData(result.data || []);
    } catch (e) {
      console.error('获取预警队列失败:', e);
    } finally {
      setLoading(false);
    }
  }

  function canApprove(item) {
    return currentRole === 'compensation_supervisor' && item.status === 'pending_review' && item.warning_level !== 'overdue';
  }

  function canReturn(item) {
    return currentRole === 'compensation_supervisor' && item.status === 'pending_review';
  }

  function canResubmit(item) {
    return currentRole === 'hr_specialist' && item.status === 'returned';
  }

  function canSync(item) {
    return currentRole === 'hrbp_lead' && item.status === 'approved';
  }

  function canForceAdvance(item) {
    return currentRole === 'hrbp_lead' && item.status === 'pending_review' && item.warning_level === 'overdue';
  }

  function isMyTurn(item) {
    return item.current_handler === currentHandler && item.current_handler_role === currentRole;
  }

  async function handleAction(item, action) {
    const confirmMsg = action === 'force_advance_overdue'
      ? `确定要对 ${item.employee_name} 执行逾期强制推进吗？`
      : action === 'return'
        ? `确定要退回 ${item.employee_name} 的转正申请吗？`
        : `确定对 ${item.employee_name} 执行操作吗？`;

    if (!window.confirm(confirmMsg)) return;

    setProcessingId(item.id);
    setMessage(null);
    try {
      const comment = action === 'force_advance_overdue'
        ? '逾期强制推进'
        : action === 'return'
          ? '预警页快捷退回'
          : '预警页快捷办理';
      const result = await processApplication(item.id, {
        action,
        role: currentRole,
        handler: currentHandler,
        comment,
        version: item.version,
      });
      setMessage({ type: 'success', text: `${item.employee_name}: ${result.message}` });
      fetchWarnings();
      if (onSelectApplication) onSelectApplication(null);
    } catch (e) {
      setMessage({ type: 'error', text: `${item.employee_name}: ${e.message}` });
    } finally {
      setProcessingId(null);
    }
  }

  if (loading) {
    return <div className="loading-text">加载中...</div>;
  }

  const normal = data.filter((item) => item.warning_level === 'normal');
  const approaching = data.filter((item) => item.warning_level === 'approaching');
  const overdue = data.filter((item) => item.warning_level === 'overdue');

  function renderCard(item) {
    const days = getDaysRemaining(item.probation_end_date);
    const myTurn = isMyTurn(item);

    return (
      <div key={item.id} className={`warning-card ${myTurn ? 'warning-card-mine' : ''}`}>
        <div className="warning-card-header">
          <span className="warning-card-name">{item.employee_name}</span>
          <span className={`priority-badge priority-${item.priority}`}>{PRIORITY_MAP[item.priority] || item.priority}</span>
        </div>
        <div className="warning-card-info">
          <span>工号: {item.employee_id}</span>
          <span>{item.department}</span>
          <span>{item.position}</span>
          <span>截止: {item.probation_end_date}</span>
          <span className={days < 0 ? 'days-overdue' : days <= 7 ? 'days-approaching' : 'days-normal'}>
            {days < 0 ? `逾期${Math.abs(days)}天` : `剩余${days}天`}
          </span>
          <span>处理人: {item.current_handler || '-'}</span>
          <span>状态: {STATUS_MAP[item.status] || item.status}</span>
          {myTurn && <span className="my-turn-tag">待我处理</span>}
        </div>
        <div className="warning-card-actions">
          {canForceAdvance(item) && (
            <button
              className="btn btn-danger btn-sm"
              onClick={() => handleAction(item, 'force_advance_overdue')}
              disabled={processingId === item.id}
            >
              逾期推进
            </button>
          )}
          {canApprove(item) && (
            <button
              className="btn btn-success btn-sm"
              onClick={() => handleAction(item, 'approve')}
              disabled={processingId === item.id}
            >
              审核通过
            </button>
          )}
          {canReturn(item) && (
            <button
              className="btn btn-warning btn-sm"
              onClick={() => handleAction(item, 'return')}
              disabled={processingId === item.id}
            >
              退回
            </button>
          )}
          {canResubmit(item) && (
            <button
              className="btn btn-primary btn-sm"
              onClick={() => handleAction(item, 'submit')}
              disabled={processingId === item.id}
            >
              重新提交
            </button>
          )}
          {canSync(item) && (
            <button
              className="btn btn-primary btn-sm"
              onClick={() => handleAction(item, 'sync')}
              disabled={processingId === item.id}
            >
              同步归档
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="warning-queue">
      {message && (
        <div className={`alert ${message.type === 'success' ? 'alert-success' : 'alert-error'}`}>
          {message.text}
        </div>
      )}

      <div className="warning-section warning-section-overdue">
        <h3 className="warning-section-title">
          逾期
          <span className="section-count">{overdue.length}</span>
        </h3>
        <div className="warning-cards">
          {overdue.length === 0 ? (
            <div className="empty-text">暂无逾期申请</div>
          ) : (
            overdue.map(renderCard)
          )}
        </div>
      </div>

      <div className="warning-section warning-section-approaching">
        <h3 className="warning-section-title">
          临期
          <span className="section-count">{approaching.length}</span>
        </h3>
        <div className="warning-cards">
          {approaching.length === 0 ? (
            <div className="empty-text">暂无临期申请</div>
          ) : (
            approaching.map(renderCard)
          )}
        </div>
      </div>

      <div className="warning-section warning-section-normal">
        <h3 className="warning-section-title">
          正常
          <span className="section-count">{normal.length}</span>
        </h3>
        <div className="warning-cards">
          {normal.length === 0 ? (
            <div className="empty-text">暂无正常状态的申请</div>
          ) : (
            normal.map(renderCard)
          )}
        </div>
      </div>
    </div>
  );
}
