import { useEffect, useState } from 'react';
import {
  api,
  type OrderDetail,
  type ProcessResult,
  statusLabelMap,
  roleLabelMap,
  type ExceptionReason,
} from '../lib/api';
import { useAuthStore } from '../lib/api';

interface Props {
  orderId: string;
}

type ModuleTab = 'inspection' | 'loss' | 'supplement';

export default function OrderDetailIsland({ orderId }: Props) {
  const { user } = useAuthStore();
  const [order, setOrder] = useState<OrderDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');
  const [activeModule, setActiveModule] = useState<ModuleTab>('inspection');

  const [showCorrectModal, setShowCorrectModal] = useState(false);
  const [correctModule, setCorrectModule] = useState<ModuleTab>('inspection');
  const [correctForm, setCorrectForm] = useState<any>({});
  const [correctLoading, setCorrectLoading] = useState(false);

  const [showAuditModal, setShowAuditModal] = useState(false);
  const [auditContent, setAuditContent] = useState('');
  const [auditLoading, setAuditLoading] = useState(false);

  const [processAction, setProcessAction] = useState('');
  const [processOpinion, setProcessOpinion] = useState('');
  const [processEvidence, setProcessEvidence] = useState('');
  const [processLoading, setProcessLoading] = useState(false);

  const fetchDetail = async () => {
    setLoading(true);
    try {
      const res = await api.getOrder(orderId);
      setOrder(res);
    } catch (err: any) {
      setMessage(err?.message || '加载详情失败');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDetail();
  }, [orderId]);

  useEffect(() => {
    if (message) {
      const t = setTimeout(() => setMessage(''), 3000);
      return () => clearTimeout(t);
    }
  }, [message]);

  const canProcess = () => {
    if (!order || !user) return false;
    if (order.current_handler !== user.username) return false;
    if (order.status === 'passed') return false;
    return true;
  };

  const canCorrect = (module: ModuleTab) => {
    if (!order || !user) return false;
    if (order.status === 'passed') return false;
    if (user.role === 'clerk') return module !== 'supplement' ? true : true;
    if (user.role === 'supervisor') return module === 'inspection' || module === 'loss';
    if (user.role === 'station_chief') return module === 'supplement';
    return false;
  };

  const getNextAction = () => {
    if (!order) return [];
    const actions: { key: string; label: string }[] = [];
    if (order.status === 'pending' && user?.role === 'supervisor') {
      actions.push({ key: 'accept', label: '接单' });
      actions.push({ key: 'return_clerk', label: '退回文员' });
    }
    if (order.status === 'accepted' && user?.role === 'station_chief') {
      actions.push({ key: 'pass', label: '验收通过' });
      actions.push({ key: 'return_supervisor', label: '退回监督员' });
      actions.push({ key: 'return_clerk', label: '退回文员' });
    }
    return actions;
  };

  const openCorrect = (module: ModuleTab) => {
    setCorrectModule(module);
    if (module === 'inspection') {
      setCorrectForm({
        inspection_date: order?.inspection_record?.inspection_date || '',
        inspector: order?.inspection_record?.inspector || '',
        result: order?.inspection_record?.result || '',
        issues: order?.inspection_record?.issues || '',
        evidence: order?.inspection_record?.evidence || '',
      });
    } else if (module === 'loss') {
      setCorrectForm({
        loss_type: order?.loss_record?.loss_type || '',
        loss_reason: order?.loss_record?.loss_reason || '',
        loss_date: order?.loss_record?.loss_date || '',
        quantity: order?.loss_record?.quantity || 0,
        evidence: order?.loss_record?.evidence || '',
      });
    } else {
      setCorrectForm({
        confirm_date: order?.supplement_confirm?.confirm_date || '',
        confirmer: order?.supplement_confirm?.confirmer || '',
        supplement_quantity: order?.supplement_confirm?.supplement_quantity || 0,
        remark: order?.supplement_confirm?.remark || '',
        evidence: order?.supplement_confirm?.evidence || '',
      });
    }
    setShowCorrectModal(true);
  };

  const handleCorrect = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!order) return;
    setCorrectLoading(true);
    try {
      await api.correctModule(order.id, correctModule, {
        ...correctForm,
        version: order.version,
      });
      setShowCorrectModal(false);
      setMessage('补正成功');
      fetchDetail();
    } catch (err: any) {
      setMessage(err?.message || '补正失败');
    } finally {
      setCorrectLoading(false);
    }
  };

  const handleProcess = async () => {
    if (!order || !processAction) return;
    setProcessLoading(true);
    try {
      const res: ProcessResult = (await api.processOrder({
        order_id: order.id,
        action: processAction,
        opinion: processOpinion,
        evidence: processEvidence,
        version: order.version,
      })) as unknown as ProcessResult;
      setMessage(`${res.action_label}成功`);
      setProcessAction('');
      setProcessOpinion('');
      setProcessEvidence('');
      fetchDetail();
    } catch (err: any) {
      setMessage(err?.message || '办理失败');
    } finally {
      setProcessLoading(false);
    }
  };

  const handleAddAudit = async () => {
    if (!order || !auditContent.trim()) return;
    setAuditLoading(true);
    try {
      await api.addAuditNote(order.id, auditContent.trim());
      setShowAuditModal(false);
      setAuditContent('');
      setMessage('审计备注已添加');
      fetchDetail();
    } catch (err: any) {
      setMessage(err?.message || '添加失败');
    } finally {
      setAuditLoading(false);
    }
  };

  if (loading && !order) {
    return <div style={{ padding: 40 }}>加载中...</div>;
  }

  if (!order) {
    return <div style={{ padding: 40 }}>加载失败</div>;
  }

  const actions = getNextAction();
  const exceptions = order.exception_reasons || [];

  return (
    <div className="page-container">
      {message && (
        <div className="toast" style={{ position: 'fixed', top: '60px', right: '20px', zIndex: 9999 }}>
          {message}
        </div>
      )}

      <div className="card">
        <div className="card-header">
          <h3 style={{ margin: 0 }}>
            {order.order_no}
            <span className={`badge badge-${order.status}`} style={{ marginLeft: 12 }}>
              {statusLabelMap[order.status]}
            </span>
            {exceptions.length > 0 && (
              <span className="badge badge-warning" style={{ marginLeft: 8 }}>
                有 {exceptions.length} 项异常
              </span>
            )}
          </h3>
          <div className="header-actions">
            <button className="btn btn-default btn-sm" onClick={fetchDetail}>
              刷新
            </button>
            <button
              className="btn btn-default btn-sm"
              onClick={() => setShowAuditModal(true)}
            >
              加备注
            </button>
          </div>
        </div>

        <div className="detail-grid">
          <div className="detail-item">
            <span className="detail-label">器材名称</span>
            <span className="detail-value">{order.equipment_name}</span>
          </div>
          <div className="detail-item">
            <span className="detail-label">规格型号</span>
            <span className="detail-value">{order.equipment_model || '-'}</span>
          </div>
          <div className="detail-item">
            <span className="detail-label">当前处理人</span>
            <span className="detail-value">
              {order.current_handler_name || '-'}
              ({order.current_handler_role ? roleLabelMap[order.current_handler_role] : ''})
            </span>
          </div>
          <div className="detail-item">
            <span className="detail-label">站点</span>
            <span className="detail-value">{order.station}</span>
          </div>
          <div className="detail-item">
            <span className="detail-label">巡检日期</span>
            <span className="detail-value">{order.inspection_date || '-'}</span>
          </div>
          <div className="detail-item">
            <span className="detail-label">截止日期</span>
            <span className="detail-value">{order.due_date || '-'}</span>
          </div>
          <div className="detail-item">
            <span className="detail-label">来源</span>
            <span className="detail-value">{order.source || '手工创建'}</span>
          </div>
          <div className="detail-item">
            <span className="detail-label">版本</span>
            <span className="detail-value">v{order.version}</span>
          </div>
        </div>

        {exceptions.length > 0 && (
          <div className="alert alert-warning" style={{ marginTop: 16 }}>
            <strong>异常原因：</strong>
            <ul style={{ margin: '8px 0 0 0', paddingLeft: 20 }}>
              {exceptions.map((e: ExceptionReason, i: number) => (
                <li key={i}>
                  [{e.module || '系统'}] {e.reason}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      <div className="card">
        <div className="card-header">
          <div className="tabs">
            <button
              className={`tab-btn ${activeModule === 'inspection' ? 'active' : ''}`}
              onClick={() => setActiveModule('inspection')}
            >
              巡检记录
            </button>
            <button
              className={`tab-btn ${activeModule === 'loss' ? 'active' : ''}`}
              onClick={() => setActiveModule('loss')}
            >
              损耗登记
            </button>
            <button
              className={`tab-btn ${activeModule === 'supplement' ? 'active' : ''}`}
              onClick={() => setActiveModule('supplement')}
            >
              补充确认
            </button>
          </div>
          {canCorrect(activeModule) && (
            <button
              className="btn btn-primary btn-sm"
              onClick={() => openCorrect(activeModule)}
            >
              补正此模块
            </button>
          )}
        </div>

        <div className="card-body">
          {activeModule === 'inspection' && (
            <div className="detail-grid">
              <div className="detail-item">
                <span className="detail-label">巡检日期</span>
                <span className="detail-value">
                  {order.inspection_record?.inspection_date || '（未填写）'}
                </span>
              </div>
              <div className="detail-item">
                <span className="detail-label">巡检员</span>
                <span className="detail-value">
                  {order.inspection_record?.inspector || '（未填写）'}
                </span>
              </div>
              <div className="detail-item" style={{ gridColumn: '1 / -1' }}>
                <span className="detail-label">巡检结果</span>
                <span className="detail-value">
                  {order.inspection_record?.result || '（未填写）'}
                </span>
              </div>
              <div className="detail-item" style={{ gridColumn: '1 / -1' }}>
                <span className="detail-label">发现问题</span>
                <span className="detail-value">
                  {order.inspection_record?.issues || '（未填写）'}
                </span>
              </div>
              <div className="detail-item" style={{ gridColumn: '1 / -1' }}>
                <span className="detail-label">证据材料</span>
                <span className="detail-value">
                  {order.inspection_record?.evidence || '（未提供）'}
                </span>
              </div>
            </div>
          )}

          {activeModule === 'loss' && (
            <div className="detail-grid">
              <div className="detail-item">
                <span className="detail-label">损耗类型</span>
                <span className="detail-value">
                  {order.loss_record?.loss_type || '（未登记）'}
                </span>
              </div>
              <div className="detail-item">
                <span className="detail-label">损耗数量</span>
                <span className="detail-value">
                  {order.loss_record?.quantity ?? '（未登记）'}
                </span>
              </div>
              <div className="detail-item">
                <span className="detail-label">损耗日期</span>
                <span className="detail-value">
                  {order.loss_record?.loss_date || '（未登记）'}
                </span>
              </div>
              <div className="detail-item" style={{ gridColumn: '1 / -1' }}>
                <span className="detail-label">损耗原因</span>
                <span className="detail-value">
                  {order.loss_record?.loss_reason || '（未登记）'}
                </span>
              </div>
            </div>
          )}

          {activeModule === 'supplement' && (
            <div className="detail-grid">
              <div className="detail-item">
                <span className="detail-label">确认日期</span>
                <span className="detail-value">
                  {order.supplement_confirm?.confirm_date || '（未确认）'}
                </span>
              </div>
              <div className="detail-item">
                <span className="detail-label">确认人</span>
                <span className="detail-value">
                  {order.supplement_confirm?.confirmer || '（未确认）'}
                </span>
              </div>
              <div className="detail-item">
                <span className="detail-label">补充数量</span>
                <span className="detail-value">
                  {order.supplement_confirm?.supplement_quantity ?? '（未确认）'}
                </span>
              </div>
              <div className="detail-item" style={{ gridColumn: '1 / -1' }}>
                <span className="detail-label">备注</span>
                <span className="detail-value">
                  {order.supplement_confirm?.remark || '（未填写）'}
                </span>
              </div>
            </div>
          )}
        </div>
      </div>

      {canProcess() && actions.length > 0 && (
        <div className="card">
          <div className="card-header">
            <h3 style={{ margin: 0 }}>办理操作</h3>
          </div>
          <div className="card-body">
            <div className="form-group">
              <label>操作类型</label>
              <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
                {actions.map((a) => (
                  <button
                    key={a.key}
                    className={`btn ${processAction === a.key ? 'btn-primary' : 'btn-default'}`}
                    onClick={() => setProcessAction(a.key)}
                  >
                    {a.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="form-group">
              <label>处理意见</label>
              <textarea
                className="input"
                rows={3}
                value={processOpinion}
                onChange={(e) => setProcessOpinion(e.target.value)}
                placeholder="请输入处理意见..."
              />
            </div>
            <div className="form-group">
              <label>证据说明 *</label>
              <input
                type="text"
                className="input"
                value={processEvidence}
                onChange={(e) => setProcessEvidence(e.target.value)}
                placeholder="请提供证据材料说明，办理必填"
              />
            </div>
            <button
              className="btn btn-primary"
              onClick={handleProcess}
              disabled={!processAction || processLoading}
            >
              {processLoading ? '办理中...' : '提交办理'}
            </button>
          </div>
        </div>
      )}

      <div className="card">
        <div className="card-header">
          <h3 style={{ margin: 0 }}>处理记录</h3>
        </div>
        <div className="card-body">
          <div className="timeline">
            {order.processing_records && order.processing_records.length > 0 ? (
              order.processing_records.map((r: any, i: number) => (
                <div className="timeline-item" key={i}>
                  <div className="timeline-dot" style={{ background: r.is_batch ? '#ff9800' : '#4CAF50' }}></div>
                  <div className="timeline-content">
                    <div className="timeline-title">
                      {r.action_label || r.action}
                      {r.is_batch && <span style={{ marginLeft: 8, fontSize: 12, color: '#ff9800', border: '1px solid #ff9800', padding: '1px 6px', borderRadius: 3 }}>批量</span>}
                      <span className="timeline-user">
                        {r.handler_name || ''}
                        ({r.handler_role ? roleLabelMap[r.handler_role] : ''})
                      </span>
                    </div>
                    <div className="timeline-time">
                      {r.created_at}
                      {r.from_status && r.to_status && (
                        <span style={{ marginLeft: 12, fontSize: 12, color: '#888' }}>
                          {statusLabelMap[r.from_status]} → {statusLabelMap[r.to_status]}
                        </span>
                      )}
                    </div>
                    {r.opinion && <div className="timeline-desc">意见：{r.opinion}</div>}
                    {r.evidence && <div className="timeline-desc">证据：{r.evidence}</div>}
                  </div>
                </div>
              ))
            ) : (
              <div style={{ color: '#999', padding: '20px 0' }}>暂无处理记录</div>
            )}
          </div>
        </div>
      </div>

      {order.audit_notes && order.audit_notes.length > 0 && (
        <div className="card">
          <div className="card-header">
            <h3 style={{ margin: 0 }}>审计备注</h3>
          </div>
          <div className="card-body">
            {order.audit_notes.map((n: any, i: number) => (
              <div
                key={i}
                style={{
                  padding: '12px',
                  background: '#f9f9f9',
                  borderRadius: 6,
                  marginBottom: 8,
                }}
              >
                <div style={{ fontSize: 13, color: '#666', marginBottom: 6 }}>
                  {n.author_name || ''} · {n.created_at}
                </div>
                <div>{n.content}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {showCorrectModal && (
        <div className="modal-overlay" onClick={() => setShowCorrectModal(false)}>
          <div
            className="modal-content"
            style={{ maxWidth: 520 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <h3>
                补正 -{' '}
                {correctModule === 'inspection'
                  ? '巡检记录'
                  : correctModule === 'loss'
                  ? '损耗登记'
                  : '补充确认'}
              </h3>
              <button className="modal-close" onClick={() => setShowCorrectModal(false)}>
                ×
              </button>
            </div>
            <form onSubmit={handleCorrect}>
              <div className="modal-body">
                {correctModule === 'inspection' && (
                  <>
                    <div className="form-group">
                      <label>巡检日期</label>
                      <input
                        type="date"
                        className="input"
                        value={correctForm.inspection_date || ''}
                        onChange={(e) =>
                          setCorrectForm({ ...correctForm, inspection_date: e.target.value })
                        }
                      />
                    </div>
                    <div className="form-group">
                      <label>巡检员</label>
                      <input
                        type="text"
                        className="input"
                        value={correctForm.inspector || ''}
                        onChange={(e) =>
                          setCorrectForm({ ...correctForm, inspector: e.target.value })
                        }
                      />
                    </div>
                    <div className="form-group">
                      <label>巡检结果</label>
                      <textarea
                        className="input"
                        rows={3}
                        value={correctForm.result || ''}
                        onChange={(e) =>
                          setCorrectForm({ ...correctForm, result: e.target.value })
                        }
                      />
                    </div>
                    <div className="form-group">
                      <label>发现问题</label>
                      <textarea
                        className="input"
                        rows={2}
                        value={correctForm.issues || ''}
                        onChange={(e) =>
                          setCorrectForm({ ...correctForm, issues: e.target.value })
                        }
                      />
                    </div>
                    <div className="form-group">
                      <label>证据说明 *</label>
                      <input
                        type="text"
                        className="input"
                        value={correctForm.evidence || ''}
                        onChange={(e) =>
                          setCorrectForm({ ...correctForm, evidence: e.target.value })
                        }
                        placeholder="请提供补正的证据材料说明"
                      />
                    </div>
                  </>
                )}
                {correctModule === 'loss' && (
                  <>
                    <div className="form-group">
                      <label>损耗类型</label>
                      <select
                        className="input"
                        value={correctForm.loss_type || ''}
                        onChange={(e) =>
                          setCorrectForm({ ...correctForm, loss_type: e.target.value })
                        }
                      >
                        <option value="">请选择</option>
                        <option value="正常损耗">正常损耗</option>
                        <option value="损坏">损坏</option>
                        <option value="丢失">丢失</option>
                        <option value="报废">报废</option>
                      </select>
                    </div>
                    <div className="form-group">
                      <label>损耗数量</label>
                      <input
                        type="number"
                        className="input"
                        value={correctForm.quantity || 0}
                        onChange={(e) =>
                          setCorrectForm({ ...correctForm, quantity: Number(e.target.value) })
                        }
                      />
                    </div>
                    <div className="form-group">
                      <label>损耗日期</label>
                      <input
                        type="date"
                        className="input"
                        value={correctForm.loss_date || ''}
                        onChange={(e) =>
                          setCorrectForm({ ...correctForm, loss_date: e.target.value })
                        }
                      />
                    </div>
                    <div className="form-group">
                      <label>损耗原因</label>
                      <textarea
                        className="input"
                        rows={3}
                        value={correctForm.loss_reason || ''}
                        onChange={(e) =>
                          setCorrectForm({ ...correctForm, loss_reason: e.target.value })
                        }
                      />
                    </div>
                    <div className="form-group">
                      <label>证据说明 *</label>
                      <input
                        type="text"
                        className="input"
                        value={correctForm.evidence || ''}
                        onChange={(e) =>
                          setCorrectForm({ ...correctForm, evidence: e.target.value })
                        }
                        placeholder="请提供补正的证据材料说明"
                      />
                    </div>
                  </>
                )}
                {correctModule === 'supplement' && (
                  <>
                    <div className="form-group">
                      <label>确认日期</label>
                      <input
                        type="date"
                        className="input"
                        value={correctForm.confirm_date || ''}
                        onChange={(e) =>
                          setCorrectForm({ ...correctForm, confirm_date: e.target.value })
                        }
                      />
                    </div>
                    <div className="form-group">
                      <label>确认人</label>
                      <input
                        type="text"
                        className="input"
                        value={correctForm.confirmer || ''}
                        onChange={(e) =>
                          setCorrectForm({ ...correctForm, confirmer: e.target.value })
                        }
                      />
                    </div>
                    <div className="form-group">
                      <label>补充数量</label>
                      <input
                        type="number"
                        className="input"
                        value={correctForm.supplement_quantity || 0}
                        onChange={(e) =>
                          setCorrectForm({
                            ...correctForm,
                            supplement_quantity: Number(e.target.value),
                          })
                        }
                      />
                    </div>
                    <div className="form-group">
                      <label>备注</label>
                      <textarea
                        className="input"
                        rows={3}
                        value={correctForm.remark || ''}
                        onChange={(e) =>
                          setCorrectForm({ ...correctForm, remark: e.target.value })
                        }
                      />
                    </div>
                    <div className="form-group">
                      <label>证据说明 *</label>
                      <input
                        type="text"
                        className="input"
                        value={correctForm.evidence || ''}
                        onChange={(e) =>
                          setCorrectForm({ ...correctForm, evidence: e.target.value })
                        }
                        placeholder="请提供补正的证据材料说明"
                      />
                    </div>
                  </>
                )}
              </div>
              <div className="modal-footer">
                <button
                  type="button"
                  className="btn btn-default"
                  onClick={() => setShowCorrectModal(false)}
                >
                  取消
                </button>
                <button type="submit" className="btn btn-primary" disabled={correctLoading}>
                  {correctLoading ? '提交中...' : '提交补正'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showAuditModal && (
        <div className="modal-overlay" onClick={() => setShowAuditModal(false)}>
          <div
            className="modal-content"
            style={{ maxWidth: 480 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <h3>添加审计备注</h3>
              <button className="modal-close" onClick={() => setShowAuditModal(false)}>
                ×
              </button>
            </div>
            <div className="modal-body">
              <textarea
                className="input"
                rows={5}
                value={auditContent}
                onChange={(e) => setAuditContent(e.target.value)}
                placeholder="请输入审计备注内容..."
              />
            </div>
            <div className="modal-footer">
              <button
                type="button"
                className="btn btn-default"
                onClick={() => setShowAuditModal(false)}
              >
                取消
              </button>
              <button
                className="btn btn-primary"
                onClick={handleAddAudit}
                disabled={!auditContent.trim() || auditLoading}
              >
                {auditLoading ? '提交中...' : '提交'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
