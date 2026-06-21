import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { serviceOrderAPI, studentAPI } from '../services/api';
import { useAuth } from '../contexts/AuthContext';
import OperationModal from '../components/OperationModal';

function ServiceOrderDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [order, setOrder] = useState(null);
  const [histories, setHistories] = useState([]);
  const [schedules, setSchedules] = useState([]);
  const [feedbacks, setFeedbacks] = useState([]);
  const [activeTab, setActiveTab] = useState('basic');
  const [showOperationModal, setShowOperationModal] = useState(false);
  const [operationType, setOperationType] = useState('');
  const [loading, setLoading] = useState(true);
  const { isAcademicTeacher, isHeadTeacher, isPrincipal } = useAuth();

  useEffect(() => {
    loadData();
  }, [id]);

  const loadData = async () => {
    setLoading(true);
    try {
      const [orderRes, historyRes] = await Promise.all([
        serviceOrderAPI.getOrder(id),
        serviceOrderAPI.getHistories(id),
      ]);
      setOrder(orderRes.data);
      setHistories(historyRes.data);

      if (orderRes.data.student_id) {
        const [schedRes, feedbackRes] = await Promise.all([
          studentAPI.getCourseSchedules({ student_id: orderRes.data.student_id }),
          studentAPI.getFeedbacks({ student_id: orderRes.data.student_id }),
        ]);
        setSchedules(schedRes.data);
        setFeedbacks(feedbackRes.data);
      }
    } catch (err) {
      console.error('加载详情失败:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleOperation = async (data) => {
    try {
      switch (operationType) {
        case 'submit_verification':
          await serviceOrderAPI.submitVerification(id, order.version);
          break;
        case 'verify_pass':
          await serviceOrderAPI.verifyOrder(id, { status: '待确认', version: order.version, ...data });
          break;
        case 'verify_exception':
          await serviceOrderAPI.verifyOrder(id, { status: '异常', version: order.version, ...data });
          break;
        case 'return':
          await serviceOrderAPI.returnOrder(id, { version: order.version, ...data });
          break;
        case 'correct':
          await serviceOrderAPI.correctOrder(id, { version: order.version, ...data });
          break;
        case 'principal_pass':
          await serviceOrderAPI.principalReview(id, { status: '已复查', version: order.version, ...data });
          break;
        case 'principal_exception':
          await serviceOrderAPI.principalReview(id, { status: '异常', version: order.version, ...data });
          break;
        default:
          break;
      }
      setShowOperationModal(false);
      loadData();
    } catch (err) {
      if (err.response?.status === 409) {
        alert('并发冲突：' + (err.response.data.reason || err.response.data.error));
      } else {
        alert(err.response?.data?.error || '操作失败');
      }
    }
  };

  const openOperation = (type) => {
    setOperationType(type);
    setShowOperationModal(true);
  };

  const getStatusClass = (status) => {
    switch (status) {
      case '待确认': return 'status-pending';
      case '异常': return 'status-exception';
      case '已复查': return 'status-reviewed';
      default: return 'status-pending';
    }
  };

  const renderActions = () => {
    if (!order) return null;

    const buttons = [];

    if (isAcademicTeacher()) {
      if (order.current_stage === '登记' && !order.is_returned) {
        buttons.push(
          <button key="submit" className="btn btn-primary" onClick={() => openOperation('submit_verification')}>
            提交核验
          </button>
        );
      }
      if (order.is_returned && order.current_stage === '登记') {
        buttons.push(
          <button key="correct" className="btn btn-warning" onClick={() => openOperation('correct')}>
            补正后重提
          </button>
        );
      }
    }

    if (isHeadTeacher() && order.current_stage === '过程核验') {
      buttons.push(
        <button key="verify-pass" className="btn btn-success" onClick={() => openOperation('verify_pass')}>
          核验通过
        </button>
      );
      buttons.push(
        <button key="verify-exception" className="btn btn-danger" onClick={() => openOperation('verify_exception')}>
          标记异常
        </button>
      );
      buttons.push(
        <button key="return" className="btn btn-warning" onClick={() => openOperation('return')}>
          退回补正
        </button>
      );
    }

    if (isPrincipal() && order.current_stage === '复核归档') {
      buttons.push(
        <button key="principal-pass" className="btn btn-success" onClick={() => openOperation('principal_pass')}>
          复核通过
        </button>
      );
      buttons.push(
        <button key="principal-exception" className="btn btn-danger" onClick={() => openOperation('principal_exception')}>
          标记异常
        </button>
      );
    }

    return buttons;
  };

  if (loading) {
    return <div>加载中...</div>;
  }

  if (!order) {
    return <div>服务单不存在</div>;
  }

  const operationConfig = {
    submit_verification: { title: '提交核验', showEvidence: false, showRemark: true, showExceptionReason: false },
    verify_pass: { title: '核验通过', showEvidence: true, showRemark: true, showExceptionReason: false },
    verify_exception: { title: '标记异常', showEvidence: false, showRemark: true, showExceptionReason: true },
    return: { title: '退回补正', showEvidence: false, showRemark: false, showReturnReason: true },
    correct: { title: '补正后重提', showEvidence: true, showRemark: true, showExceptionReason: false },
    principal_pass: { title: '校长复核通过', showEvidence: false, showRemark: true, showExceptionReason: false },
    principal_exception: { title: '校长标记异常', showEvidence: false, showRemark: true, showExceptionReason: true },
  };

  const config = operationConfig[operationType] || {};

  return (
    <div>
      <div className="breadcrumb">
        <button className="link-btn" onClick={() => navigate('/service-orders')}>服务单列表</button>
        <span>/</span>
        <span>服务单详情</span>
      </div>

      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
          <div>
            <h2 style={{ display: 'inline-block', marginRight: '12px' }}>{order.order_no}</h2>
            <span className={`status-tag ${getStatusClass(order.status)}`} style={{ fontSize: '14px', padding: '4px 12px' }}>
              {order.status}
            </span>
            <span className="stage-tag" style={{ marginLeft: '8px', fontSize: '14px', padding: '4px 12px' }}>
              {order.current_stage}
            </span>
            {order.is_overdue && <span className="status-tag status-exception" style={{ marginLeft: '8px' }}>逾期</span>}
            {order.is_missing_materials && <span className="status-tag status-exception" style={{ marginLeft: '8px' }}>缺材料</span>}
            {order.is_returned && <span className="status-tag status-pending" style={{ marginLeft: '8px' }}>已退回</span>}
          </div>
          <div className="action-buttons">
            {renderActions()}
            <button className="btn btn-default" onClick={() => navigate('/service-orders')}>
              返回列表
            </button>
          </div>
        </div>

        <div className="tabs">
          <div className={`tab ${activeTab === 'basic' ? 'active' : ''}`} onClick={() => setActiveTab('basic')}>
            基本信息
          </div>
          <div className={`tab ${activeTab === 'history' ? 'active' : ''}`} onClick={() => setActiveTab('history')}>
            操作历史
          </div>
          <div className={`tab ${activeTab === 'student' ? 'active' : ''}`} onClick={() => setActiveTab('student')}>
            学员档案线索
          </div>
        </div>

        {activeTab === 'basic' && (
          <div>
            <div className="detail-section">
              <h3>服务单信息</h3>
              <div className="detail-row">
                <div className="detail-label">服务单号</div>
                <div className="detail-value">{order.order_no}</div>
              </div>
              <div className="detail-row">
                <div className="detail-label">类型</div>
                <div className="detail-value">{order.type}</div>
              </div>
              <div className="detail-row">
                <div className="detail-label">描述</div>
                <div className="detail-value">{order.description || '-'}</div>
              </div>
              <div className="detail-row">
                <div className="detail-label">证据材料</div>
                <div className="detail-value">{order.evidence || '-'}</div>
              </div>
              {order.exception_reason && (
                <div className="detail-row">
                  <div className="detail-label">异常原因</div>
                  <div className="detail-value" style={{ color: '#f5222d' }}>{order.exception_reason}</div>
                </div>
              )}
              {order.return_reason && (
                <div className="detail-row">
                  <div className="detail-label">退回原因</div>
                  <div className="detail-value" style={{ color: '#fa8c16' }}>{order.return_reason}</div>
                </div>
              )}
            </div>

            <div className="detail-section">
              <h3>学员信息 <button className="link-btn" onClick={() => navigate(`/history-trace?student_id=${order.student_id}`)} style={{ fontSize: '13px', marginLeft: '12px' }}>→ 查看该学员全部历史追溯</button></h3>
              <div className="detail-row">
                <div className="detail-label">学员姓名</div>
                <div className="detail-value">{order.student_name}</div>
              </div>
              <div className="detail-row">
                <div className="detail-label">学号</div>
                <div className="detail-value">{order.student_no}</div>
              </div>
            </div>

            <div className="detail-section">
              <h3>处理信息</h3>
              <div className="detail-row">
                <div className="detail-label">创建人</div>
                <div className="detail-value">{order.creator_name}（{order.creator_role}）</div>
              </div>
              <div className="detail-row">
                <div className="detail-label">版本</div>
                <div className="detail-value">v{order.version}</div>
              </div>
              <div className="detail-row">
                <div className="detail-label">创建时间</div>
                <div className="detail-value">{new Date(order.created_at).toLocaleString()}</div>
              </div>
              <div className="detail-row">
                <div className="detail-label">更新时间</div>
                <div className="detail-value">{new Date(order.updated_at).toLocaleString()}</div>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'history' && (
          <div>
            <div className="alert alert-info">
              责任链追溯：教务老师登记 → 班主任核验 → 校区校长复核归档
            </div>
            <div className="timeline">
              {histories.map(h => (
                <div key={h.id} className="timeline-item">
                  <div className="timeline-action">
                    {h.action}
                    {h.status_before !== h.status_after && h.status_after && (
                      <span style={{ marginLeft: '8px' }}>
                        <span className={`status-tag ${getStatusClass(h.status_before)}`}>{h.status_before || '无'}</span>
                        {' → '}
                        <span className={`status-tag ${getStatusClass(h.status_after)}`}>{h.status_after}</span>
                      </span>
                    )}
                  </div>
                  <div className="timeline-meta">
                    {h.operator_name}（{h.operator_role}）· {new Date(h.created_at).toLocaleString()}
                  </div>
                  {(h.remark || h.evidence || h.exception_reason) && (
                    <div className="timeline-content">
                      {h.remark && <p>备注：{h.remark}</p>}
                      {h.evidence && <p>证据：{h.evidence}</p>}
                      {h.exception_reason && <p style={{ color: '#f5222d' }}>异常原因：{h.exception_reason}</p>}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {activeTab === 'student' && (
          <div>
            <div className="detail-section">
              <h3>课程排班</h3>
              <table>
                <thead>
                  <tr>
                    <th>课程名称</th>
                    <th>授课老师</th>
                    <th>上课时间</th>
                    <th>教室</th>
                    <th>状态</th>
                  </tr>
                </thead>
                <tbody>
                  {schedules.map(s => (
                    <tr key={s.id}>
                      <td>{s.course_name}</td>
                      <td>{s.teacher}</td>
                      <td>{s.class_time}</td>
                      <td>{s.classroom}</td>
                      <td>{s.status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {schedules.length === 0 && <div style={{ padding: '20px', color: '#999', textAlign: 'center' }}>暂无排班数据</div>}
            </div>

            <div className="detail-section">
              <h3>课后反馈核验状态</h3>
              <table>
                <thead>
                  <tr>
                    <th>课程</th>
                    <th>反馈内容</th>
                    <th>核验状态</th>
                    <th>创建时间</th>
                  </tr>
                </thead>
                <tbody>
                  {feedbacks.map(f => (
                    <tr key={f.id}>
                      <td>{f.course_name}</td>
                      <td>{f.content}</td>
                      <td>
                        <span className={`status-tag ${f.verify_status === '已核验' ? 'status-reviewed' : f.verify_status === '异常' ? 'status-exception' : 'status-pending'}`}>
                          {f.verify_status}
                        </span>
                      </td>
                      <td>{new Date(f.created_at).toLocaleDateString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {feedbacks.length === 0 && <div style={{ padding: '20px', color: '#999', textAlign: 'center' }}>暂无反馈数据</div>}
            </div>
          </div>
        )}
      </div>

      {showOperationModal && (
        <OperationModal
          title={config.title}
          showEvidence={config.showEvidence}
          showRemark={config.showRemark}
          showExceptionReason={config.showExceptionReason}
          showReturnReason={config.showReturnReason}
          onSubmit={handleOperation}
          onClose={() => setShowOperationModal(false)}
        />
      )}
    </div>
  );
}

export default ServiceOrderDetail;
