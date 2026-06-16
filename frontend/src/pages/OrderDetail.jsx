import { createSignal, createEffect, Show } from 'solid-js';
import { useParams, useNavigate } from '@solidjs/router';
import { api, statusMap, roleMap, actionMap } from '../api';

export default function OrderDetail() {
  const params = useParams();
  const navigate = useNavigate();
  const [order, setOrder] = useState(null);
  const [auditTrails, setAuditTrails] = useState([]);
  const [loading, setLoading] = useState(false);
  const [user, setUser] = useState(null);
  const [showProcessModal, setShowProcessModal] = useState(false);
  const [processAction, setProcessAction] = useState('');
  const [processRemark, setProcessRemark] = useState('');
  const [showEditModal, setShowEditModal] = useState(false);
  const [editForm, setEditForm] = useState({});

  createEffect(() => {
    const userStr = localStorage.getItem('user');
    if (userStr) {
      setUser(JSON.parse(userStr));
    }
    loadDetail();
  });

  const loadDetail = async () => {
    setLoading(true);
    try {
      const data = await api.getOrderDetail(params.id);
      setOrder(data);
      setAuditTrails(data.audit_trails || []);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const handleProcess = async () => {
    try {
      await api.processOrder(params.id, processAction(), processRemark());
      setShowProcessModal(false);
      setProcessRemark('');
      loadDetail();
    } catch (e) {
      alert(e.message);
    }
  };

  const handleEdit = async () => {
    try {
      await api.updateOrder(params.id, editForm());
      setShowEditModal(false);
      loadDetail();
    } catch (e) {
      alert(e.message);
    }
  };

  const openEdit = () => {
    setEditForm({
      patient_name: order().order.patient_name,
      patient_gender: order().order.patient_gender,
      patient_age: order().order.patient_age,
      diagnosis: order().order.diagnosis,
      therapy_items: order().order.therapy_items,
      schedule_date: order().order.schedule_date,
      schedule_time: order().order.schedule_time,
      remark: order().order.remark || '',
    });
    setShowEditModal(true);
  };

  const canEdit = () => {
    const role = user()?.role;
    const status = order()?.order?.status;
    if (role === 'registrar' && status === 'pending_assignment') return true;
    if (role === 'supervisor') return true;
    if (role === 'reviewer') return true;
    return false;
  };

  const availableActions = () => {
    const role = user()?.role;
    const status = order()?.order?.status;
    const actions = [];

    if (role === 'registrar' && status === 'pending_assignment') {
      actions.push({ key: 'transfer', label: '转办', type: 'primary' });
    }
    if (role === 'supervisor' && status === 'transferred') {
      actions.push({ key: 'visit', label: '回访完成', type: 'success' });
      actions.push({ key: 'reject', label: '驳回', type: 'danger' });
    }
    if (role === 'reviewer' && status === 'visited') {
      actions.push({ key: 'archive', label: '归档', type: 'success' });
    }

    return actions;
  };

  const actionLabels = {
    transfer: '转办理疗服务单',
    visit: '回访确认',
    archive: '归档确认',
    reject: '驳回确认',
  };

  return (
    <div>
      <div class="card">
        <div class="flex justify-between items-center mb-16">
          <div>
            <button class="link" onClick={() => navigate('/orders')}>← 返回列表</button>
            <h2 style={{ marginTop: '12px', fontSize: '18px' }}>
              理疗服务单详情
              <span
                class="status-tag"
                style={{ marginLeft: '12px', background: statusMap[order()?.order?.status]?.color || '#999' }}
              >
                {statusMap[order()?.order?.status]?.label || order()?.order?.status}
              </span>
            </h2>
          </div>
          <div class="flex gap-8">
            <Show when={canEdit()}>
              <button class="btn btn-default" onClick={openEdit}>编辑</button>
            </Show>
            {availableActions().map(action => (
              <button
                class={`btn btn-${action.type}`}
                onClick={() => { setProcessAction(action.key); setShowProcessModal(true); }}
              >
                {action.label}
              </button>
            ))}
          </div>
        </div>

        <Show when={order() && !loading()}>
          <div class="detail-grid">
            <div class="detail-item">
              <span class="detail-label">服务单号：</span>
              <span class="detail-value">{order().order.order_no}</span>
            </div>
            <div class="detail-item">
              <span class="detail-label">患者姓名：</span>
              <span class="detail-value">{order().order.patient_name}</span>
            </div>
            <div class="detail-item">
              <span class="detail-label">性别：</span>
              <span class="detail-value">{order().order.patient_gender}</span>
            </div>
            <div class="detail-item">
              <span class="detail-label">年龄：</span>
              <span class="detail-value">{order().order.patient_age} 岁</span>
            </div>
            <div class="detail-item">
              <span class="detail-label">诊断：</span>
              <span class="detail-value">{order().order.diagnosis}</span>
            </div>
            <div class="detail-item">
              <span class="detail-label">理疗项目：</span>
              <span class="detail-value">{order().order.therapy_items}</span>
            </div>
            <div class="detail-item">
              <span class="detail-label">排班日期：</span>
              <span class="detail-value">{order().order.schedule_date}</span>
            </div>
            <div class="detail-item">
              <span class="detail-label">排班时间：</span>
              <span class="detail-value">{order().order.schedule_time}</span>
            </div>
            <div class="detail-item">
              <span class="detail-label">登记员：</span>
              <span class="detail-value">{order().registrar_name || '-'}</span>
            </div>
            <div class="detail-item">
              <span class="detail-label">审核主管：</span>
              <span class="detail-value">{order().supervisor_name || '-'}</span>
            </div>
            <div class="detail-item">
              <span class="detail-label">复核负责人：</span>
              <span class="detail-value">{order().reviewer_name || '-'}</span>
            </div>
            <div class="detail-item">
              <span class="detail-label">创建时间：</span>
              <span class="detail-value">{new Date(order().order.created_at).toLocaleString('zh-CN')}</span>
            </div>
          </div>

          <div class="detail-section">
            <div class="detail-section-title">备注</div>
            <p style={{ color: '#666' }}>{order().order.remark || '暂无备注'}</p>
          </div>

          <div class="detail-section">
            <div class="detail-section-title">处理顺序 - 审计轨迹</div>
            <div class="timeline">
              {auditTrails().map(trail => (
                <div class="timeline-item">
                  <div class="timeline-time">
                    {new Date(trail.created_at).toLocaleString('zh-CN')}
                  </div>
                  <div class="timeline-title">
                    {actionMap[trail.action] || trail.action}
                    <span style={{ fontSize: '12px', color: '#888', marginLeft: '8px' }}>
                      {trail.operator_name}（{roleMap[trail.operator_role] || trail.operator_role}）
                    </span>
                  </div>
                  {trail.remark && (
                    <div class="timeline-desc">备注：{trail.remark}</div>
                  )}
                </div>
              ))}
            </div>
          </div>

          <Show when={user()?.role === 'pharmacy'}>
            <div class="detail-section">
              <div class="detail-section-title">药房管理员视图</div>
              <p style={{ color: '#666', fontSize: '13px' }}>
                药房管理员可查看接诊助理和坐诊医师的相关记录。
                当前服务单：{order().order.patient_name} - {order().order.diagnosis}
              </p>
            </div>
          </Show>
        </Show>

        <Show when={loading()}>
          <div style={{ textAlign: 'center', padding: '60px', color: '#999' }}>加载中...</div>
        </Show>
      </div>

      <Show when={showProcessModal()}>
        <div class="modal-overlay" onClick={() => setShowProcessModal(false)}>
          <div class="modal" onClick={(e) => e.stopPropagation()}>
            <div class="modal-header">
              <span class="modal-title">{actionLabels[processAction()] || '操作确认'}</span>
              <span class="modal-close" onClick={() => setShowProcessModal(false)}>×</span>
            </div>
            <div class="modal-body">
              <p style={{ marginBottom: '16px', color: '#666' }}>
                确定要对该理疗服务单执行「{actionMap[processAction()] || processAction()}」操作吗？
              </p>
              <div class="form-group">
                <label class="form-label">备注说明</label>
                <textarea
                  class="form-textarea"
                  placeholder="请输入备注说明（选填）"
                  value={processRemark()}
                  onInput={(e) => setProcessRemark(e.target.value)}
                />
              </div>
            </div>
            <div class="modal-footer">
              <button class="btn btn-default" onClick={() => setShowProcessModal(false)}>取消</button>
              <button class="btn btn-primary" onClick={handleProcess}>确认</button>
            </div>
          </div>
        </div>
      </Show>

      <Show when={showEditModal()}>
        <div class="modal-overlay" onClick={() => setShowEditModal(false)}>
          <div class="modal" onClick={(e) => e.stopPropagation()}>
            <div class="modal-header">
              <span class="modal-title">编辑理疗服务单</span>
              <span class="modal-close" onClick={() => setShowEditModal(false)}>×</span>
            </div>
            <div class="modal-body">
              <div class="form-group">
                <label class="form-label">患者姓名</label>
                <input
                  type="text"
                  class="form-input"
                  value={editForm().patient_name || ''}
                  onInput={(e) => setEditForm(d => ({ ...d, patient_name: e.target.value }))}
                />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
                <div class="form-group">
                  <label class="form-label">性别</label>
                  <select
                    class="form-select"
                    value={editForm().patient_gender || '男'}
                    onChange={(e) => setEditForm(d => ({ ...d, patient_gender: e.target.value }))}
                  >
                    <option value="男">男</option>
                    <option value="女">女</option>
                  </select>
                </div>
                <div class="form-group">
                  <label class="form-label">年龄</label>
                  <input
                    type="number"
                    class="form-input"
                    value={editForm().patient_age || 0}
                    onInput={(e) => setEditForm(d => ({ ...d, patient_age: parseInt(e.target.value) || 0 }))}
                  />
                </div>
              </div>
              <div class="form-group">
                <label class="form-label">诊断</label>
                <input
                  type="text"
                  class="form-input"
                  value={editForm().diagnosis || ''}
                  onInput={(e) => setEditForm(d => ({ ...d, diagnosis: e.target.value }))}
                />
              </div>
              <div class="form-group">
                <label class="form-label">理疗项目</label>
                <input
                  type="text"
                  class="form-input"
                  value={editForm().therapy_items || ''}
                  onInput={(e) => setEditForm(d => ({ ...d, therapy_items: e.target.value }))}
                />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
                <div class="form-group">
                  <label class="form-label">排班日期</label>
                  <input
                    type="date"
                    class="form-input"
                    value={editForm().schedule_date || ''}
                    onInput={(e) => setEditForm(d => ({ ...d, schedule_date: e.target.value }))}
                  />
                </div>
                <div class="form-group">
                  <label class="form-label">排班时间</label>
                  <input
                    type="time"
                    class="form-input"
                    value={editForm().schedule_time || ''}
                    onInput={(e) => setEditForm(d => ({ ...d, schedule_time: e.target.value }))}
                  />
                </div>
              </div>
              <div class="form-group">
                <label class="form-label">备注</label>
                <textarea
                  class="form-textarea"
                  value={editForm().remark || ''}
                  onInput={(e) => setEditForm(d => ({ ...d, remark: e.target.value }))}
                />
              </div>
            </div>
            <div class="modal-footer">
              <button class="btn btn-default" onClick={() => setShowEditModal(false)}>取消</button>
              <button class="btn btn-primary" onClick={handleEdit}>保存</button>
            </div>
          </div>
        </div>
      </Show>
    </div>
  );
}

function useState(initial) {
  const [s, setS] = createSignal(initial);
  return [s, setS];
}
