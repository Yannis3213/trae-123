import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { studentAPI, serviceOrderAPI } from '../services/api';

function HistoryTrace() {
  const navigate = useNavigate();
  const location = useLocation();
  const [students, setStudents] = useState([]);
  const [selectedStudentId, setSelectedStudentId] = useState('');
  const [orders, setOrders] = useState([]);
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [histories, setHistories] = useState([]);
  const [schedules, setSchedules] = useState([]);
  const [feedbacks, setFeedbacks] = useState([]);
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState('orders');

  useEffect(() => {
    loadStudents();
    const searchParams = new URLSearchParams(location.search);
    const studentId = searchParams.get('student_id');
    if (studentId) {
      setSelectedStudentId(studentId);
    }
  }, []);

  useEffect(() => {
    if (selectedStudentId) {
      loadStudentData();
    }
  }, [selectedStudentId]);

  const loadStudents = async () => {
    try {
      const response = await studentAPI.getStudents();
      setStudents(response.data);
    } catch (err) {
      console.error('加载学员失败:', err);
    }
  };

  const loadStudentData = async () => {
    setLoading(true);
    try {
      const [orderRes, schedRes, feedbackRes] = await Promise.all([
        serviceOrderAPI.getOrders({ student_id: selectedStudentId }),
        studentAPI.getCourseSchedules({ student_id: selectedStudentId }),
        studentAPI.getFeedbacks({ student_id: selectedStudentId }),
      ]);
      setOrders(orderRes.data);
      setSchedules(schedRes.data);
      setFeedbacks(feedbackRes.data);
    } catch (err) {
      console.error('加载数据失败:', err);
    } finally {
      setLoading(false);
    }
  };

  const viewOrderDetail = async (order) => {
    setSelectedOrder(order);
    setActiveTab('orders');
    try {
      const response = await serviceOrderAPI.getHistories(order.id);
      setHistories(response.data);
    } catch (err) {
      console.error('加载历史失败:', err);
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

  const getSelectedStudent = () => {
    return students.find(s => s.id == selectedStudentId);
  };

  return (
    <div>
      <h2 className="page-title">历史记录追溯</h2>

      <div className="card">
        <div className="form-group" style={{ maxWidth: '400px' }}>
          <label>选择学员（按学员档案线索筛选）</label>
          <select
            value={selectedStudentId}
            onChange={(e) => setSelectedStudentId(e.target.value)}
          >
            <option value="">请选择学员</option>
            {students.map(s => (
              <option key={s.id} value={s.id}>
                {s.name}（{s.student_no} - {s.grade}）
              </option>
            ))}
          </select>
        </div>

        {selectedStudent && (
          <div style={{ marginTop: '16px', padding: '12px', background: '#f6ffed', borderRadius: '4px' }}>
            <strong>当前学员：</strong>{getSelectedStudent()?.name} - {getSelectedStudent()?.student_no}
            <span style={{ marginLeft: '16px', color: '#666' }}>
              共 {orders.length} 条服务单，{schedules.length} 条课程排班，{feedbacks.length} 条课后反馈
            </span>
          </div>
        )}
      </div>

      {selectedStudentId && (
        <>
          <div className="card">
            <div className="tabs">
              <div className={`tab ${activeTab === 'orders' ? 'active' : ''}`} onClick={() => setActiveTab('orders')}>
                服务单历史
              </div>
              <div className={`tab ${activeTab === 'schedules' ? 'active' : ''}`} onClick={() => setActiveTab('schedules')}>
                课程排班
              </div>
              <div className={`tab ${activeTab === 'feedbacks' ? 'active' : ''}`} onClick={() => setActiveTab('feedbacks')}>
                课后反馈核验
              </div>
            </div>

            {activeTab === 'orders' && (
              <div>
                {loading ? (
                  <div style={{ textAlign: 'center', padding: '40px' }}>加载中...</div>
                ) : (
                  <table>
                    <thead>
                      <tr>
                        <th>服务单号</th>
                        <th>类型</th>
                        <th>状态</th>
                        <th>当前阶段</th>
                        <th>版本</th>
                        <th>创建人</th>
                        <th>创建时间</th>
                        <th>操作</th>
                      </tr>
                    </thead>
                    <tbody>
                      {orders.map(order => (
                        <tr key={order.id} style={{ background: selectedOrder?.id === order.id ? '#e6f7ff' : '' }}>
                          <td>{order.order_no}</td>
                          <td>{order.type}</td>
                          <td>
                            <span className={`status-tag ${getStatusClass(order.status)}`}>
                              {order.status}
                            </span>
                          </td>
                          <td><span className="stage-tag">{order.current_stage}</span></td>
                          <td>v{order.version}</td>
                          <td>{order.creator_name}</td>
                          <td>{new Date(order.created_at).toLocaleDateString()}</td>
                          <td>
                            <button className="link-btn" onClick={() => viewOrderDetail(order)}>
                              查看历史
                            </button>
                            <button
                              className="link-btn"
                              style={{ marginLeft: '12px' }}
                              onClick={() => navigate(`/service-orders/${order.id}`)}
                            >
                              详情
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
                {!loading && orders.length === 0 && (
                  <div style={{ textAlign: 'center', padding: '40px', color: '#999' }}>该学员暂无服务单</div>
                )}
              </div>
            )}

            {activeTab === 'schedules' && (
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
            )}

            {activeTab === 'feedbacks' && (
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
            )}
          </div>

          {selectedOrder && (
            <div className="card">
              <h3 style={{ marginBottom: '16px' }}>
                {selectedOrder.order_no} - 责任链追溯
              </h3>
              <div className="alert alert-info">
                教务老师登记 → 班主任核验 → 校区校长复核归档
              </div>
              <div className="timeline">
                {histories.map(h => (
                  <div key={h.id} className="timeline-item">
                    <div className="timeline-action">
                      {h.action}
                      {h.stage_before !== h.stage_after && h.stage_after && (
                        <span style={{ marginLeft: '8px' }}>
                          [阶段] {h.stage_before || '无'} → {h.stage_after}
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
        </>
      )}
    </div>
  );
}

export default HistoryTrace;
