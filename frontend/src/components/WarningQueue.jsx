import React, { useEffect, useState } from 'react';
import { useRole } from '../contexts/RoleContext';
import { getWarningQueue } from '../api';

function getDaysRemaining(endDateStr) {
  const endDate = new Date(endDateStr);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  endDate.setHours(0, 0, 0, 0);
  return Math.ceil((endDate - today) / (1000 * 60 * 60 * 24));
}

export default function WarningQueue() {
  const { currentRole } = useRole();
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(true);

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

  if (loading) {
    return <div className="loading-text">加载中...</div>;
  }

  const normal = data.filter((item) => item.warning_level === 'normal');
  const approaching = data.filter((item) => item.warning_level === 'approaching');
  const overdue = data.filter((item) => item.warning_level === 'overdue');

  function renderCard(item) {
    const days = getDaysRemaining(item.probation_end_date);
    return (
      <div key={item.id} className="warning-card">
        <div className="warning-card-name">{item.employee_name}</div>
        <div className="warning-card-info">
          <span>{item.department}</span>
          <span>截止: {item.probation_end_date}</span>
          <span className={days < 0 ? 'days-overdue' : days <= 7 ? 'days-approaching' : 'days-normal'}>
            {days < 0 ? `逾期${Math.abs(days)}天` : `剩余${days}天`}
          </span>
          <span>处理人: {item.current_handler || '-'}</span>
          <span>状态: {item.status}</span>
        </div>
      </div>
    );
  }

  return (
    <div className="warning-queue">
      <div className="warning-section warning-section-normal">
        <h3 className="warning-section-title">正常</h3>
        <div className="warning-cards">
          {normal.length === 0 ? (
            <div className="empty-text">暂无正常状态的申请</div>
          ) : (
            normal.map(renderCard)
          )}
        </div>
      </div>

      <div className="warning-section warning-section-approaching">
        <h3 className="warning-section-title">临期</h3>
        <div className="warning-cards">
          {approaching.length === 0 ? (
            <div className="empty-text">暂无临期申请</div>
          ) : (
            approaching.map(renderCard)
          )}
        </div>
      </div>

      <div className="warning-section warning-section-overdue">
        <h3 className="warning-section-title">逾期</h3>
        <div className="warning-cards">
          {overdue.length === 0 ? (
            <div className="empty-text">暂无逾期申请</div>
          ) : (
            overdue.map(renderCard)
          )}
        </div>
      </div>
    </div>
  );
}
