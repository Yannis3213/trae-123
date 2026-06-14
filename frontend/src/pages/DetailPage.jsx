import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  request, STATUS_LABELS, STATUS_COLORS, ROLE_LABELS,
  PRIORITY_LABELS, PRIORITY_COLORS, EXCEPTION_LABELS, formatDateTime,
} from '../api.js';

export default function DetailPage({ currentUser, showToast }) {
  const { id } = useParams();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(id !== 'new');
  const [isNew, setIsNew] = useState(id === 'new');
  const [form, setForm] = useState({
    title: '', department: '', responsible_person: '',
    priority: 'normal', deadline: '', original_budget: 0, adjust_amount: 0, adjust_reason: '',
  });
  const [actionModal, setActionModal] = useState(null);
  const [actionForm, setActionForm] = useState({ comment: '', return_reason: '', audit_remark: '' });

  const fetchDetail = async () => {
    if (!currentUser || isNew) return;
    setLoading(true);
    try {
      const d = await request(`/api/budget-adjustments/${id}`);
      setData(d);
    } catch (e) {
      showToast(e.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchDetail(); }, [currentUser, id]);

  const canSubmit = data && currentUser &&
    currentUser.role === 'requester' &&
    data.requester_id === currentUser.id &&
    ['draft', 'returned'].includes(data.status);

  const canResubmit = data && currentUser &&
    currentUser.role === 'requester' &&
    data.requester_id === currentUser.id &&
    data.status === 'returned';

  const canConfirm = data && currentUser &&
    currentUser.role === 'accountant' &&
    ['submitted', 'resubmitted'].includes(data.status) &&
    data.current_handler_id === currentUser.id;

  const canReturn = data && currentUser && (
    (currentUser.role === 'accountant' && ['submitted', 'resubmitted'].includes(data.status)) ||
    (currentUser.role === 'manager' && ['submitted', 'resubmitted', 'dept_confirmed'].includes(data.status))
  );

  const canApprove = data && currentUser &&
    currentUser.role === 'manager' &&
    data.status === 'dept_confirmed' &&
    data.current_handler_id === currentUser.id;

  const canEffect = data && currentUser &&
    currentUser.role === 'manager' &&
    data.status === 'approved';

  const doCreate = async () => {
    if (!form.title || !form.department || form.adjust_amount === '') {
      showToast('标题、部门、调整金额为必填项', 'error');
      return;
    }
    try {
      const d = await request('/api/budget-adjustments', {
        method: 'POST',
        body: JSON.stringify({
          ...form,
          original_budget: Number(form.original_budget) || 0,
          adjust_amount: Number(form.adjust_amount) || 0,
        }),
      });
      showToast('创建成功', 'success');
      navigate(`/detail/${d.id}`);
    } catch (e) {
      showToast(e.message, 'error');
    }
  };

  const doAction = async (action) => {
    if (!data) return;
    if (action === 'return' && !actionForm.return_reason) {
      showToast('退回原因必填', 'error');
      return;
    }
    try {
      const d = await request(`/api/budget-adjustments/${data.id}/action`, {
        method: 'POST',
        body: JSON.stringify({
          action,
          client_version: data.version,
          ...actionForm,
        }),
      });
      setData(d);
      setActionModal(null);
      setActionForm({ comment: '', return_reason: '', audit_remark: '' });
      showToast('操作成功', 'success');
    } catch (e) {
      const details = e.details;
      const msg = details?.code === 'version_conflict'
        ? '版本冲突：单据已被他人更新，请刷新后重试'
        : details?.code === 'duplicate_submit'
          ? '重复操作：单据状态已变更'
          : details?.code === 'missing_evidence'
            ? '缺少凭证：请先上传附件'
            : e.message;
      showToast(msg, 'error');
    }
  };

  if (isNew) {
    return (
      <div>
        <div className="page-header">
          <div className="page-title">新建预算调整单</div>
        </div>
        <div className="card">
          <div className="form-item">
            <label>标题 <span className="required">*</span></label>
            <input value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} placeholder="请输入预算调整标题" />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
            <div className="form-item">
              <label>部门 <span className="required">*</span></label>
              <input value={form.department} onChange={e => setForm({ ...form, department: e.target.value })} placeholder="如：市场部" />
            </div>
            <div className="form-item">
              <label>责任人</label>
              <input value={form.responsible_person} onChange={e => setForm({ ...form, responsible_person: e.target.value })} />
            </div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 16 }}>
            <div className="form-item">
              <label>优先级</label>
              <select value={form.priority} onChange={e => setForm({ ...form, priority: e.target.value })}>
                {Object.entries(PRIORITY_LABELS).map(([v, l]) => (
                  <option key={v} value={v}>{l}</option>
                ))}
              </select>
            </div>
            <div className="form-item">
              <label>截止时间</label>
              <input type="datetime-local" value={form.deadline} onChange={e => setForm({ ...form, deadline: e.target.value.replace('T', ' ') })} />
            </div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
            <div className="form-item">
              <label>原预算金额</label>
              <input type="number" value={form.original_budget} onChange={e => setForm({ ...form, original_budget: e.target.value })} />
            </div>
            <div className="form-item">
              <label>调整金额 <span className="required">*</span></label>
              <input type="number" value={form.adjust_amount} onChange={e => setForm({ ...form, adjust_amount: e.target.value })} placeholder="正数追加，负数缩减" />
            </div>
          </div>
          <div className="form-item">
            <label>调整原因</label>
            <textarea value={form.adjust_reason} onChange={e => setForm({ ...form, adjust_reason: e.target.value })} placeholder="请详细说明调整原因" />
          </div>
          <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
            <button className="btn" onClick={() => navigate('/list')}>取消</button>
            <button className="btn btn-primary" onClick={doCreate}>创建（待提交）</button>
          </div>
        </div>
      </div>
    );
  }

  if (loading) return <div className="card"><div className="empty">加载中...</div></div>;
  if (!data) return <div className="card"><div className="empty">未找到单据</div></div>;

  return (
    <div>
      <div className="page-header">
        <div className="page-title">
          预算调整单详情 - {data.doc_no}
          <span className="tag status-tag" style={{ background: STATUS_COLORS[data.status], marginLeft: 12 }}>
            {STATUS_LABELS[data.status]}
          </span>
          {data.version > 1 && <span style={{ marginLeft: 8, fontSize: 13, color: '#8c8c8c' }}>版本 v{data.version}</span>}
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="btn" onClick={() => navigate('/list')}>返回列表</button>
          {canSubmit && <button className="btn btn-primary" onClick={() => setActionModal('submit')}>提交</button>}
          {canResubmit && <button className="btn btn-primary" onClick={() => setActionModal('resubmit')}>重新提交</button>}
          {canConfirm && <button className="btn btn-primary" onClick={() => setActionModal('confirm')}>部门确认</button>}
          {canReturn && <button className="btn btn-danger" onClick={() => setActionModal('return')}>退回</button>}
          {canApprove && <button className="btn btn-primary" onClick={() => setActionModal('approve')}>审批通过</button>}
          {canEffect && <button className="btn btn-primary" onClick={() => setActionModal('effect')}>确认生效</button>}
        </div>
      </div>

      <div className="card">
        <div className="section-title">基本信息</div>
        <div className="detail-grid">
          <div className="detail-item">
            <label>单据标题</label>
            <div className="value">{data.title}</div>
          </div>
          <div className="detail-item">
            <label>部门</label>
            <div className="value">{data.department}</div>
          </div>
          <div className="detail-item">
            <label>责任人</label>
            <div className="value">{data.responsible_person || '-'}</div>
          </div>
          <div className="detail-item">
            <label>优先级</label>
            <div className="value">
              <span className="tag priority-tag" style={{ color: PRIORITY_COLORS[data.priority] }}>
                {PRIORITY_LABELS[data.priority]}
              </span>
            </div>
          </div>
          <div className="detail-item">
            <label>截止时间</label>
            <div className="value">
              {formatDateTime(data.deadline)}
              {data.overdue && <span className="tag exception-tag overdue" style={{ marginLeft: 8 }}>已逾期</span>}
            </div>
          </div>
          <div className="detail-item">
            <label>当前处理人</label>
            <div className="value">{data.handler_name || '-'}</div>
          </div>
          <div className="detail-item">
            <label>发起人</label>
            <div className="value">{data.requester_name}</div>
          </div>
          <div className="detail-item">
            <label>创建时间</label>
            <div className="value">{formatDateTime(data.created_at)}</div>
          </div>
          <div className="detail-item">
            <label>来源</label>
            <div className="value">
              {data.source === 'online' ? '线上创建' : data.source === 'import_excel' ? '批量导入' : data.source}
              {data.batch_no && <span style={{ color: '#8c8c8c', marginLeft: 6 }}>(批次 {data.batch_no})</span>}
            </div>
          </div>
        </div>
      </div>

      <div className="card">
        <div className="section-title">预算调整信息</div>
        <div className="detail-grid">
          <div className="detail-item">
            <label>原预算金额</label>
            <div className="value">¥ {Number(data.original_budget || 0).toLocaleString()}</div>
          </div>
          <div className="detail-item">
            <label>调整金额</label>
            <div className="value" style={{ color: Number(data.adjust_amount) >= 0 ? '#389e0d' : '#cf1322', fontWeight: 600 }}>
              {Number(data.adjust_amount) >= 0 ? '+' : ''} ¥ {Number(data.adjust_amount || 0).toLocaleString()}
            </div>
          </div>
          <div className="detail-item">
            <label>调整后预算</label>
            <div className="value">¥ {(Number(data.original_budget || 0) + Number(data.adjust_amount || 0)).toLocaleString()}</div>
          </div>
          <div className="detail-item" style={{ gridColumn: '1 / 4' }}>
            <label>调整原因</label>
            <div className="value">{data.adjust_reason || '-'}</div>
          </div>
        </div>
        {data.exception_tags?.length > 0 && (
          <div style={{ marginTop: 12 }}>
            <label style={{ fontSize: 13, color: '#8c8c8c', display: 'block', marginBottom: 6 }}>异常标签</label>
            {data.exception_tags.map(t => (
              <span
                key={t}
                className={`tag exception-tag ${t === 'missing_attachment' || t === 'overdue' ? 'missing' : ''}`}
                style={{ marginRight: 6 }}
              >
                {EXCEPTION_LABELS[t] || t}
              </span>
            ))}
          </div>
        )}
      </div>

      <div className="card">
        <div className="section-title">处理结果与退回原因</div>
        <div className="detail-grid">
          <div className="detail-item" style={{ gridColumn: '1 / 2' }}>
            <label>处理结果</label>
            <div className="value">{data.process_result || '-'}</div>
          </div>
          <div className="detail-item" style={{ gridColumn: '2 / 4' }}>
            <label>退回原因</label>
            <div className="value" style={{ color: data.return_reason ? '#cf1322' : 'inherit' }}>
              {data.return_reason || '-'}
            </div>
          </div>
          <div className="detail-item" style={{ gridColumn: '1 / 4' }}>
            <label>审计备注</label>
            <div className="value">{data.audit_remark || '-'}</div>
          </div>
        </div>
      </div>

      <div className="card">
        <div className="section-title">附件列表</div>
        {(!data.attachments || data.attachments.length === 0) && <div className="empty" style={{ padding: '24px' }}>暂无附件</div>}
        {data.attachments?.map(a => (
          <div key={a.id} className="attachment-item">
            <span style={{ fontSize: 18 }}>📄</span>
            <div style={{ flex: 1 }}>
              <div style={{ fontWeight: 500 }}>{a.filename}</div>
              <div style={{ fontSize: 12, color: '#8c8c8c', marginTop: 2 }}>
                {a.uploader_name} 上传于 {formatDateTime(a.created_at)}
                {a.file_size && ` · ${(a.file_size / 1024).toFixed(1)} KB`}
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="card">
        <div className="section-title">审计轨迹</div>
        <div className="timeline">
          {data.processing_records?.map(r => (
            <div key={r.id} className="timeline-item">
              <div className="timeline-time">
                {formatDateTime(r.created_at)} · {r.operator_name}（{ROLE_LABELS[r.operator_id?.startsWith?.('u_accountant') ? 'accountant' : r.operator_id?.startsWith?.('u_manager') ? 'manager' : 'requester']}） · v{r.version}
              </div>
              <div className="timeline-title">
                {r.from_status_label ? `${r.from_status_label} → ` : ''}
                <strong style={{ color: STATUS_COLORS[r.to_status] }}>{r.to_status_label}</strong>
              </div>
              {r.comment && <div className="timeline-desc">{r.comment}</div>}
            </div>
          ))}
        </div>
      </div>

      <div className="card">
        <div className="section-title">审计备注记录</div>
        {(!data.audit_remarks || data.audit_remarks.length === 0) && <div className="empty" style={{ padding: '24px' }}>暂无审计备注</div>}
        {data.audit_remarks?.map(a => (
          <div key={a.id} style={{ padding: '12px', borderBottom: '1px solid #f0f0f0' }}>
            <div style={{ fontSize: 12, color: '#8c8c8c', marginBottom: 4 }}>
              {a.operator_name} · {formatDateTime(a.created_at)}
            </div>
            <div style={{ fontSize: 14 }}>{a.remark}</div>
          </div>
        ))}
      </div>

      {actionModal && (
        <div className="modal-mask" onClick={() => setActionModal(null)}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <strong>
                {actionModal === 'submit' && '提交单据'}
                {actionModal === 'resubmit' && '重新提交单据'}
                {actionModal === 'confirm' && '部门确认'}
                {actionModal === 'return' && '退回单据'}
                {actionModal === 'approve' && '审批通过'}
                {actionModal === 'effect' && '确认预算生效'}
              </strong>
              <span style={{ cursor: 'pointer', color: '#8c8c8c' }} onClick={() => setActionModal(null)}>×</span>
            </div>
            <div className="modal-body">
              <div className="form-item">
                <label>处理意见</label>
                <textarea
                  value={actionForm.comment}
                  onChange={e => setActionForm({ ...actionForm, comment: e.target.value })}
                  placeholder="请填写处理意见（可选）"
                />
              </div>
              {actionModal === 'return' && (
                <div className="form-item">
                  <label>退回原因 <span className="required">*</span></label>
                  <textarea
                    value={actionForm.return_reason}
                    onChange={e => setActionForm({ ...actionForm, return_reason: e.target.value })}
                    placeholder="请详细填写退回原因，必填"
                  />
                </div>
              )}
              {(currentUser?.role === 'accountant' || currentUser?.role === 'manager') && (
                <div className="form-item">
                  <label>审计备注</label>
                  <textarea
                    value={actionForm.audit_remark}
                    onChange={e => setActionForm({ ...actionForm, audit_remark: e.target.value })}
                    placeholder="审计备注，会记录在案（可选）"
                  />
                </div>
              )}
            </div>
            <div className="modal-footer">
              <button className="btn" onClick={() => setActionModal(null)}>取消</button>
              <button
                className={`btn ${actionModal === 'return' ? 'btn-danger' : 'btn-primary'}`}
                onClick={() => doAction(actionModal)}
              >
                确认
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
