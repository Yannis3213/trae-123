import { createSignal, createEffect, Show } from 'solid-js';
import { useNavigate, useParams } from '@solidjs/router';
import { api, statusMap, roleMap, actionMap } from '../api';

export default function OrderDetail() {
  const params = useParams();
  const navigate = useNavigate();
  const [detail, setDetail] = createSignal(null);
  const [loading, setLoading] = createSignal(true);
  const [remark, setRemark] = createSignal('');
  const [showRemarkInput, setShowRemarkInput] = createSignal(false);
  const [actioning, setActioning] = createSignal(null);

  const user = JSON.parse(localStorage.getItem('user') || '{}');

  const loadDetail = async () => {
    setLoading(true);
    try {
      const data = await api.getOrderDetail(params.id);
      setDetail(data);
    } catch (err) {
      alert('加载失败：' + err.message);
    } finally {
      setLoading(false);
    }
  };

  createEffect(() => {
    loadDetail();
  });

  const canPerformAction = (action) => {
    const d = detail();
    if (!d) return false;
    if (!d.available_actions || !d.available_actions.includes(action)) return false;

    if (action === 'transfer') return user.role === 'registrar';
    if (action === 'visit') return user.role === 'supervisor';
    if (action === 'archive') return user.role === 'reviewer';
    if (action === 'reject') {
      if (d.status === 'transferred') return user.role === 'supervisor';
      if (d.status === 'visited') return user.role === 'reviewer';
    }
    return false;
  };

  const handleAction = async (action) => {
    let actionRemark = '';
    if (action === 'reject') {
      actionRemark = window.prompt('请输入驳回原因：');
      if (actionRemark === null) return;
      if (!actionRemark.trim()) {
        alert('驳回原因不能为空');
        return;
      }
    }

    if (action === 'transfer' || action === 'visit' || action === 'archive') {
      if (!window.confirm(`确认${actionMap[action] || action}该服务单？`)) return;
    }

    setActioning(action);
    try {
      await api.processOrder(params.id, action, actionRemark);
      alert('操作成功');
      loadDetail();
    } catch (err) {
      alert('操作失败：' + err.message);
    } finally {
      setActioning(null);
    }
  };

  const processSteps = () => {
    const d = detail();
    if (!d) return [];
    const steps = [
      { key: 'create', label: '创建服务单', done: true, name: d.registrar_name, role: 'registrar' },
      { key: 'transfer', label: '转办办理', done: ['transferred', 'visited', 'archived'].includes(d.status), name: d.supervisor_name, role: 'supervisor' },
      { key: 'visit', label: '回访完成', done: ['visited', 'archived'].includes(d.status), name: d.supervisor_name, role: 'supervisor' },
      { key: 'archive', label: '复核归档', done: d.status === 'archived', name: d.reviewer_name, role: 'reviewer' },
    ];
    return steps;
  };

  const parseRawData = (raw) => {
    if (!raw) return null;
    try {
      return JSON.parse(raw);
    } catch {
      return null;
    }
  };

  return (
    <div>
      <button class="btn btn-default" style="margin-bottom: 16px;" onClick={() => navigate(-1)}>
        ← 返回列表
      </button>

      <Show when={loading()}>
        <div class="card"><p>加载中...</p></div>
      </Show>

      <Show when={!loading() && detail()}>
        {(d) => (
          <div>
            <div class="card">
              <div class="card-header">
                <h2 class="card-title">理疗服务单详情</h2>
                <div style="display: flex; gap: 8px;">
                  <Show when={canPerformAction('transfer')}>
                    <button
                      class="btn btn-primary"
                      disabled={actioning() === 'transfer'}
                      onClick={() => handleAction('transfer')}
                    >
                      {actioning() === 'transfer' ? '处理中...' : '转办服务单'}
                    </button>
                  </Show>
                  <Show when={canPerformAction('visit')}>
                    <button
                      class="btn btn-primary"
                      disabled={actioning() === 'visit'}
                      onClick={() => handleAction('visit')}
                    >
                      {actioning() === 'visit' ? '处理中...' : '完成回访'}
                    </button>
                  </Show>
                  <Show when={canPerformAction('archive')}>
                    <button
                      class="btn btn-success"
                      disabled={actioning() === 'archive'}
                      onClick={() => handleAction('archive')}
                    >
                      {actioning() === 'archive' ? '处理中...' : '复核归档'}
                    </button>
                  </Show>
                  <Show when={canPerformAction('reject')}>
                    <button
                      class="btn btn-danger"
                      disabled={actioning() === 'reject'}
                      onClick={() => handleAction('reject')}
                    >
                      {actioning() === 'reject' ? '处理中...' : '驳回'}
                    </button>
                  </Show>
                </div>
              </div>

              <div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 20px; padding: 16px;">
                <div>
                  <div class="detail-label">服务单号</div>
                  <div class="detail-value">{d.order_no}</div>
                </div>
                <div>
                  <div class="detail-label">当前状态</div>
                  <div>
                    <span class={`status-tag status-${d.status}`}>
                      {statusMap[d.status]?.label || d.status}
                    </span>
                  </div>
                </div>
                <div>
                  <div class="detail-label">当前处理角色</div>
                  <div class="detail-value">{roleMap[d.current_role] || d.current_role || '-'}</div>
                </div>
                <div>
                  <div class="detail-label">患者姓名</div>
                  <div class="detail-value">{d.patient_name}</div>
                </div>
                <div>
                  <div class="detail-label">性别/年龄</div>
                  <div class="detail-value">{d.patient_gender} / {d.patient_age}岁</div>
                </div>
                <div>
                  <div class="detail-label">排班时间</div>
                  <div class="detail-value">{d.schedule_date} {d.schedule_time}</div>
                </div>
                <div>
                  <div class="detail-label">诊断结果</div>
                  <div class="detail-value">{d.diagnosis}</div>
                </div>
                <div>
                  <div class="detail-label">理疗项目</div>
                  <div class="detail-value">{d.therapy_items}</div>
                </div>
                <div>
                  <div class="detail-label">登记时间</div>
                  <div class="detail-value">{d.created_at?.slice(0, 19).replace('T', ' ')}</div>
                </div>
                <div>
                  <div class="detail-label">登记员</div>
                  <div class="detail-value">{d.registrar_name || '-'}</div>
                </div>
                <div>
                  <div class="detail-label">审核主管</div>
                  <div class="detail-value">{d.supervisor_name || '-'}</div>
                </div>
                <div>
                  <div class="detail-label">复核负责人</div>
                  <div class="detail-value">{d.reviewer_name || '-'}</div>
                </div>
                <div style="grid-column: span 3;">
                  <div class="detail-label">备注</div>
                  <div class="detail-value">{d.remark || '-'}</div>
                </div>
              </div>
            </div>

            <div class="card">
              <div class="card-header">
                <h3 class="card-title">处理进度</h3>
              </div>
              <div style="padding: 24px; display: flex; align-items: center; gap: 0;">
                {processSteps().map((step, idx) => (
                  <div style="display: flex; align-items: center; flex: 1;">
                    <div style="display: flex; flex-direction: column; align-items: center; flex: 1;">
                      <div
                        style={{
                          width: 36,
                          height: 36,
                          borderRadius: '50%',
                          background: step.done ? '#52c41a' : '#d9d9d9',
                          color: '#fff',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontWeight: 600,
                          marginBottom: 8,
                        }}
                      >
                        {idx + 1}
                      </div>
                      <div style={{ fontSize: 14, fontWeight: 500 }}>{step.label}</div>
                      <div style={{ fontSize: 12, color: step.done ? '#52c41a' : '#999' }}>
                        {step.name || '待处理'}
                        {step.name && ` (${roleMap[step.role] || step.role})`}
                      </div>
                    </div>
                    {idx < processSteps().length - 1 && (
                      <div
                        style={{
                          height: 2,
                          flex: 1,
                          background: step.done ? '#52c41a' : '#d9d9d9',
                          marginBottom: 30,
                          marginLeft: -20,
                          marginRight: -20,
                        }}
                      />
                    )}
                  </div>
                ))}
              </div>
            </div>

            <Show when={d.consultation_records && d.consultation_records.length > 0}>
              <div class="card">
                <div class="card-header">
                  <h3 class="card-title">接诊记录（药房管理员可见）</h3>
                </div>
                <div style="padding: 16px;">
                  {d.consultation_records.map((rec, idx) => (
                    <div style={{ border: '1px solid #f0f0f0', borderRadius: 8, padding: 16, marginBottom: idx < d.consultation_records.length - 1 ? 12 : 0 }}>
                      <div style="display: grid; grid-template-columns: repeat(2, 1fr); gap: 16px;">
                        <div>
                          <div class="detail-label">接诊助理</div>
                          <div class="detail-value">{rec.assistant_name}</div>
                        </div>
                        <div>
                          <div class="detail-label">坐诊医师</div>
                          <div class="detail-value">{rec.physician_name}</div>
                        </div>
                        <div>
                          <div class="detail-label">主诉</div>
                          <div class="detail-value">{rec.chief_complaint || '-'}</div>
                        </div>
                        <div>
                          <div class="detail-label">现病史</div>
                          <div class="detail-value">{rec.present_illness || '-'}</div>
                        </div>
                        <div>
                          <div class="detail-label">舌象</div>
                          <div class="detail-value">{rec.tongue_condition || '-'}</div>
                        </div>
                        <div>
                          <div class="detail-label">脉象</div>
                          <div class="detail-value">{rec.pulse_condition || '-'}</div>
                        </div>
                        <div style="grid-column: span 2;">
                          <div class="detail-label">治疗方案</div>
                          <div class="detail-value">{rec.treatment_plan || '-'}</div>
                        </div>
                        <div style="grid-column: span 2;">
                          <div class="detail-label">处方</div>
                          <div class="detail-value">{rec.prescription || '-'}</div>
                        </div>
                        <div>
                          <div class="detail-label">记录时间</div>
                          <div class="detail-value">{rec.created_at?.slice(0, 19).replace('T', ' ')}</div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </Show>

            <div class="card">
              <div class="card-header">
                <h3 class="card-title">审计轨迹（操作日志）</h3>
              </div>
              <div style="padding: 16px;">
                {d.audit_trails.map((trail, idx) => (
                  <div style={{ display: 'flex', padding: '12px 0', borderBottom: idx < d.audit_trails.length - 1 ? '1px solid #f5f5f5' : 'none' }}>
                    <div style="flex-shrink: 0; width: 48px; display: flex; flex-direction: column; align-items: center;">
                      <div style={{ width: 10, height: 10, borderRadius: '50%', background: '#1890ff' }} />
                      {idx < d.audit_trails.length - 1 && <div style={{ flex: 1, width: 2, background: '#e8e8e8', marginTop: 6 }} />}
                    </div>
                    <div style="flex: 1; margin-left: 12px;">
                      <div style="display: flex; align-items: center; gap: 8px; marginBottom: 4px;">
                        <span style={{ fontWeight: 500 }}>{trail.operator_name}</span>
                        <span style={{ fontSize: 12, color: '#1890ff', padding: '2px 8px', background: '#e6f7ff', borderRadius: 4 }}>
                          {roleMap[trail.operator_role] || trail.operator_role}
                        </span>
                        <span style={{ fontSize: 12, padding: '2px 8px', background: '#f6ffed', color: '#52c41a', borderRadius: 4 }}>
                          {actionMap[trail.action] || trail.action}
                        </span>
                      </div>
                      {trail.remark && <div style={{ fontSize: 14, color: '#333', marginBottom: 4 }}>{trail.remark}</div>}
                      <div style={{ fontSize: 12, color: '#999' }}>{trail.created_at?.slice(0, 19).replace('T', ' ')}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </Show>
    </div>
  );
}
