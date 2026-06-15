import { useEffect, useState } from 'react';
import {
  api, statusLabel, roleLabel,
  type OrderDetail, type OrderStatus, type Role,
} from '../lib/api';
import { useAuthStore } from '../stores/auth';

interface Props {
  orderId: string;
}

type ModuleKey = 'inspection' | 'loss' | 'supplement';

const moduleLabel: Record<ModuleKey, string> = {
  inspection: '器材巡检',
  loss: '损耗登记',
  supplement: '补充确认',
};

export default function OrderDetailIsland({ orderId }: Props) {
  const { user } = useAuthStore();
  const [detail, setDetail] = useState<OrderDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [action, setAction] = useState('');
  const [opinion, setOpinion] = useState('');
  const [evidence, setEvidence] = useState('');
  const [processing, setProcessing] = useState(false);

  const [correctModule, setCorrectModule] = useState<ModuleKey | null>(null);
  const [correctContent, setCorrectContent] = useState<Record<string, string>>({});
  const [correctEvidence, setCorrectEvidence] = useState('');
  const [correctRemark, setCorrectRemark] = useState('');
  const [correcting, setCorrecting] = useState(false);

  const [auditNote, setAuditNote] = useState('');
  const [addingNote, setAddingNote] = useState(false);
  const [showAuditModal, setShowAuditModal] = useState(false);

  const [activeSubTab, setActiveSubTab] = useState<'info' | 'inspection' | 'loss' | 'supplement' | 'records'>('info');

  useEffect(() => {
    loadDetail();
  }, [orderId]);

  const loadDetail = async () => {
    setLoading(true);
    try {
      const res = await api.getOrder(orderId);
      setDetail(res.data);
    } catch (err: any) {
      setError(err.message || '加载失败');
    } finally {
      setLoading(false);
    }
  };

  if (loading) return <div className="card">加载中...</div>;
  if (!detail) return <div className="card"><div className="alert alert-error">{error || '单据不存在'}</div></div>;

  const { order, completeness } = detail;

  const canProcess = (): { can: boolean; reason?: string } => {
    if (!user) return { can: false, reason: '未登录' };
    if (order.status === 'passed') return { can: false, reason: '已验收通过，不可再处理' };
    if (order.current_handler && order.current_handler !== user.username) {
      return { can: false, reason: `该单据由 ${order.current_handler} 负责处理` };
    }

    if (user.role === 'supervisor' && order.status !== 'pending') {
      return { can: false, reason: '防火监督员只能处理待接单单据' };
    }
    if (user.role === 'station_chief' && order.status !== 'accepted') {
      return { can: false, reason: '站点负责人只能处理已接单单据' };
    }
    return { can: true };
  };

  const processPerm = canProcess();

  const availableActions = () => {
    if (!user) return [];
    const actions: { key: string; label: string; type: string; needEvidence: boolean }[] = [];
    if (user.role === 'supervisor' && order.status === 'pending') {
      actions.push({ key: 'accept', label: '接单处理', type: 'btn-primary', needEvidence: true });
      actions.push({ key: 'reject', label: '退回补正', type: 'btn-warning', needEvidence: false });
    }
    if (user.role === 'station_chief' && order.status === 'accepted') {
      actions.push({ key: 'pass', label: '复核通过（验收通过）', type: 'btn-success', needEvidence: true });
      actions.push({ key: 'reject', label: '退回补正', type: 'btn-warning', needEvidence: false });
    }
    return actions;
  };

  const handleProcess = async () => {
    if (!action) {
      setError('请选择操作类型');
      return;
    }
    const needsEvidence = availableActions().find(a => a.key === action)?.needEvidence;
    if (needsEvidence && !evidence) {
      setError('请提供证据材料');
      return;
    }

    setProcessing(true);
    setError('');
    setSuccess('');
    try {
      await api.processOrder({
        order_id: orderId,
        version: order.version,
        opinion,
        evidence,
        action,
      });
      setSuccess('办理成功');
      setAction('');
      setOpinion('');
      setEvidence('');
      await loadDetail();
    } catch (err: any) {
      setError(err.message || '办理失败');
    } finally {
      setProcessing(false);
    }
  };

  const openCorrect = (module: ModuleKey) => {
    setCorrectModule(module);
    setCorrectContent({});
    setCorrectEvidence('');
    setCorrectRemark('');
  };

  const handleCorrect = async () => {
    if (!correctModule) return;
    if (!correctEvidence) {
      setError('补正必须提供证据');
      return;
    }
    setCorrecting(true);
    setError('');
    setSuccess('');
    try {
      await api.correctModule(orderId, correctModule, {
        content: correctContent,
        evidence: correctEvidence,
        remark: correctRemark,
      });
      setSuccess(`${moduleLabel[correctModule]}补正成功`);
      setCorrectModule(null);
      await loadDetail();
    } catch (err: any) {
      setError(err.message || '补正失败');
    } finally {
      setCorrecting(false);
    }
  };

  const handleAddAuditNote = async () => {
    if (!auditNote.trim()) return;
    setAddingNote(true);
    try {
      await api.addAuditNote(orderId, auditNote.trim());
      setAuditNote('');
      setShowAuditModal(false);
      await loadDetail();
    } catch (err: any) {
      setError(err.message || '添加失败');
    } finally {
      setAddingNote(false);
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <a className="btn" href="/orders" style={{ marginRight: 12 }}>← 返回列表</a>
          <span className="page-title" style={{ fontSize: 18 }}>
            {order.order_no} - {order.equipment_name}
          </span>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="btn" onClick={() => setShowAuditModal(true)}>添加审计备注</button>
          <button className="btn" onClick={loadDetail}>刷新</button>
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {success && <div className="alert alert-success">{success}</div>}

      {detail.exception_reasons.length > 0 && (
        <div className="alert alert-warning">
          <strong>异常提示：</strong>
          <ul style={{ marginLeft: 20, marginTop: 8 }}>
            {detail.exception_reasons.map(e => (
              <li key={e.id}>{e.reason}（{e.module}）</li>
            ))}
          </ul>
        </div>
      )}

      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 16, paddingBottom: 16, borderBottom: '1px solid #ebeef5' }}>
          <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
            <span className={`badge badge-${order.status}`} style={{ fontSize: 14, padding: '4px 14px' }}>
              {statusLabel[order.status]}
            </span>
            {order.is_overdue && <span className="badge badge-overdue">已逾期</span>}
            <span className="tag tag-info">版本 v{order.version}</span>
            {order.import_batch_no && <span className="tag">批次：{order.import_batch_no}</span>}
            {order.import_source && <span className="tag">来源：{order.import_source}</span>}
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            {(['inspection', 'loss', 'supplement'] as ModuleKey[]).map(m => (
              <span
                key={m}
                className={`tag ${completeness[m] ? 'tag-success' : 'tag-danger'}`}
              >
                {moduleLabel[m]}：{completeness[m] ? '已填' : '缺项'}
              </span>
            ))}
          </div>
        </div>

        <div className="tabs" style={{ marginBottom: 16 }}>
          <div className={`tab ${activeSubTab === 'info' ? 'active' : ''}`} onClick={() => setActiveSubTab('info')}>基本信息</div>
          <div className={`tab ${activeSubTab === 'inspection' ? 'active' : ''}`} onClick={() => setActiveSubTab('inspection')}>
            器材巡检 {!completeness.inspection && <span style={{ color: '#f56c6c' }}>●</span>}
          </div>
          <div className={`tab ${activeSubTab === 'loss' ? 'active' : ''}`} onClick={() => setActiveSubTab('loss')}>
            损耗登记 {!completeness.loss && <span style={{ color: '#f56c6c' }}>●</span>}
          </div>
          <div className={`tab ${activeSubTab === 'supplement' ? 'active' : ''}`} onClick={() => setActiveSubTab('supplement')}>
            补充确认 {!completeness.supplement && <span style={{ color: '#f56c6c' }}>●</span>}
          </div>
          <div className={`tab ${activeSubTab === 'records' ? 'active' : ''}`} onClick={() => setActiveSubTab('records')}>处理记录</div>
        </div>

        {activeSubTab === 'info' && (
          <div>
            <div className="detail-grid">
              <div className="detail-item">
                <div className="detail-label">单据号</div>
                <div className="detail-value">{order.order_no}</div>
              </div>
              <div className="detail-item">
                <div className="detail-label">器材名称</div>
                <div className="detail-value">{order.equipment_name}</div>
              </div>
              <div className="detail-item">
                <div className="detail-label">规格型号</div>
                <div className="detail-value">{order.equipment_model || '-'}</div>
              </div>
              <div className="detail-item">
                <div className="detail-label">所属站点</div>
                <div className="detail-value">{order.station}</div>
              </div>
              <div className="detail-item">
                <div className="detail-label">巡检日期</div>
                <div className="detail-value">{order.inspection_date || '-'}</div>
              </div>
              <div className="detail-item">
                <div className="detail-label">巡检人</div>
                <div className="detail-value">{order.inspector || '-'}</div>
              </div>
              <div className="detail-item">
                <div className="detail-label">当前处理人</div>
                <div className="detail-value">{order.current_handler || '-'}</div>
              </div>
              <div className="detail-item">
                <div className="detail-label">到期日期</div>
                <div className="detail-value">
                  {order.due_date || '-'}
                  {order.is_overdue && <span className="badge badge-overdue" style={{ marginLeft: 8 }}>已逾期</span>}
                </div>
              </div>
              <div className="detail-item" style={{ gridColumn: 'span 2' }}>
                <div className="detail-label">上一处理人意见</div>
                <div className="detail-value" style={{
                  background: '#f5f7fa', padding: 12, borderRadius: 4, marginTop: 4,
                }}>
                  {order.last_opinion || '（无）'}
                  {order.last_handler && <div style={{ fontSize: 12, color: '#909399', marginTop: 4 }}>处理人：{order.last_handler}</div>}
                </div>
              </div>
            </div>

            {detail.audit_notes.length > 0 && (
              <div>
                <h4 style={{ fontSize: 14, fontWeight: 500, marginBottom: 12 }}>审计备注</h4>
                {detail.audit_notes.map(n => (
                  <div key={n.id} style={{
                    padding: 12, background: '#f5f7fa', borderRadius: 4, marginBottom: 8,
                  }}>
                    <div style={{ fontSize: 12, color: '#909399', marginBottom: 4 }}>
                      {n.created_by} · {new Date(n.created_at).toLocaleString()}
                    </div>
                    <div style={{ fontSize: 14 }}>{n.content}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {activeSubTab === 'inspection' && (
          <ModuleRecords
            title="器材巡检"
            records={detail.inspection_records}
            complete={completeness.inspection}
            fields={[
              { key: 'check_items', label: '检查项目' },
              { key: 'check_result', label: '检查结果' },
            ]}
            onCorrect={() => openCorrect('inspection')}
            canCorrect={user?.role === 'clerk' || user?.role === 'supervisor'}
          />
        )}

        {activeSubTab === 'loss' && (
          <ModuleRecords
            title="损耗登记"
            records={detail.loss_records}
            complete={completeness.loss}
            fields={[
              { key: 'loss_items', label: '损耗项目' },
              { key: 'loss_reason', label: '损耗原因' },
            ]}
            onCorrect={() => openCorrect('loss')}
            canCorrect={user?.role === 'clerk' || user?.role === 'supervisor'}
          />
        )}

        {activeSubTab === 'supplement' && (
          <ModuleRecords
            title="补充确认"
            records={detail.supplement_confirms}
            complete={completeness.supplement}
            fields={[
              { key: 'confirm_items', label: '确认项目' },
              { key: 'confirm_result', label: '确认结果' },
            ]}
            onCorrect={() => openCorrect('supplement')}
            canCorrect={user?.role === 'station_chief' || user?.role === 'clerk'}
          />
        )}

        {activeSubTab === 'records' && (
          <div>
            {detail.processing_records.length === 0 ? (
              <div style={{ color: '#909399', textAlign: 'center', padding: 20 }}>暂无处理记录</div>
            ) : (
              <ul className="timeline">
                {detail.processing_records.map(r => (
                  <li key={r.id} className="timeline-item">
                    <div className="timeline-time">
                      {new Date(r.created_at).toLocaleString()}
                    </div>
                    <div className="timeline-content">
                      <div style={{ fontWeight: 500, marginBottom: 4 }}>
                        {r.handler}
                        <span className={`badge badge-role-${r.handler_role}`} style={{ margin: '0 6px' }}>
                          {roleLabel[r.handler_role]}
                        </span>
                        {r.action}
                        {r.from_status && r.to_status && (
                          <span style={{ color: '#909399', marginLeft: 6 }}>
                            （{statusLabel[r.from_status]} → {statusLabel[r.to_status]}）
                          </span>
                        )}
                      </div>
                      {r.opinion && <div style={{ color: '#606266' }}>意见：{r.opinion}</div>}
                      {r.evidence && <div style={{ color: '#606266' }}>证据：{r.evidence}</div>}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>

      {processPerm.can && order.status !== 'passed' && (
        <div className="card">
          <h3 style={{ fontSize: 16, fontWeight: 500, marginBottom: 16 }}>办理</h3>
          <div className="form-row">
            <label className="form-label">操作类型</label>
            <div style={{ display: 'flex', gap: 8 }}>
              {availableActions().map(a => (
                <label
                  key={a.key}
                  style={{
                    padding: '10px 16px',
                    border: action === a.key ? '2px solid #409eff' : '1px solid #dcdfe6',
                    borderRadius: 4,
                    cursor: 'pointer',
                    fontSize: 14,
                  }}
                >
                  <input
                    type="radio"
                    checked={action === a.key}
                    onChange={() => setAction(a.key)}
                    style={{ marginRight: 6 }}
                  />
                  {a.label}
                </label>
              ))}
            </div>
          </div>
          <div className="form-row">
            <label className="form-label">处理意见</label>
            <textarea
              className="textarea"
              placeholder="请输入处理意见..."
              value={opinion}
              onChange={e => setOpinion(e.target.value)}
            />
          </div>
          <div className="form-row">
            <label className="form-label">
              证据材料
              {availableActions().find(a => a.key === action)?.needEvidence && (
                <span style={{ color: '#f56c6c' }}> * 必填</span>
              )}
            </label>
            <textarea
              className="textarea"
              placeholder="请输入证据描述或附件链接..."
              value={evidence}
              onChange={e => setEvidence(e.target.value)}
            />
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button
              className={`btn ${availableActions().find(a => a.key === action)?.type || 'btn-primary'}`}
              onClick={handleProcess}
              disabled={!action || processing}
            >
              {processing ? '提交中...' : '提交办理'}
            </button>
          </div>
        </div>
      )}

      {!processPerm.can && order.status !== 'passed' && (
        <div className="alert alert-info">
          {processPerm.reason}
        </div>
      )}

      {correctModule && (
        <div className="modal-mask" onClick={() => setCorrectModule(null)}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <div className="modal-title">补正{moduleLabel[correctModule]}信息</div>
              <button className="modal-close" onClick={() => setCorrectModule(null)}>×</button>
            </div>
            <div className="modal-body">
              {correctModule === 'inspection' && (
                <>
                  <div className="form-row">
                    <label className="form-label">检查项目</label>
                    <textarea
                      className="textarea"
                      placeholder="请输入检查项目（如：外观、压力、有效期等）"
                      value={correctContent.check_items || ''}
                      onChange={e => setCorrectContent({ ...correctContent, check_items: e.target.value })}
                    />
                  </div>
                  <div className="form-row">
                    <label className="form-label">检查结果</label>
                    <textarea
                      className="textarea"
                      placeholder="请输入检查结果"
                      value={correctContent.check_result || ''}
                      onChange={e => setCorrectContent({ ...correctContent, check_result: e.target.value })}
                    />
                  </div>
                </>
              )}
              {correctModule === 'loss' && (
                <>
                  <div className="form-row">
                    <label className="form-label">损耗项目</label>
                    <textarea
                      className="textarea"
                      placeholder="请输入损耗项目（如：无损耗、橡胶老化等）"
                      value={correctContent.loss_items || ''}
                      onChange={e => setCorrectContent({ ...correctContent, loss_items: e.target.value })}
                    />
                  </div>
                  <div className="form-row">
                    <label className="form-label">损耗原因</label>
                    <textarea
                      className="textarea"
                      placeholder="请输入损耗原因"
                      value={correctContent.loss_reason || ''}
                      onChange={e => setCorrectContent({ ...correctContent, loss_reason: e.target.value })}
                    />
                  </div>
                </>
              )}
              {correctModule === 'supplement' && (
                <>
                  <div className="form-row">
                    <label className="form-label">确认项目</label>
                    <textarea
                      className="textarea"
                      placeholder="请输入确认项目（如：数量核对、状态确认、签字等）"
                      value={correctContent.confirm_items || ''}
                      onChange={e => setCorrectContent({ ...correctContent, confirm_items: e.target.value })}
                    />
                  </div>
                  <div className="form-row">
                    <label className="form-label">确认结果</label>
                    <textarea
                      className="textarea"
                      placeholder="请输入确认结果"
                      value={correctContent.confirm_result || ''}
                      onChange={e => setCorrectContent({ ...correctContent, confirm_result: e.target.value })}
                    />
                  </div>
                </>
              )}
              <div className="form-row">
                <label className="form-label">证据材料 <span style={{ color: '#f56c6c' }}>*</span></label>
                <textarea
                  className="textarea"
                  placeholder="请输入证据描述或附件链接，必填"
                  value={correctEvidence}
                  onChange={e => setCorrectEvidence(e.target.value)}
                />
              </div>
              <div className="form-row">
                <label className="form-label">备注</label>
                <input
                  className="input"
                  placeholder="可选"
                  value={correctRemark}
                  onChange={e => setCorrectRemark(e.target.value)}
                />
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn" onClick={() => setCorrectModule(null)}>取消</button>
              <button
                className="btn btn-primary"
                onClick={handleCorrect}
                disabled={correcting || !correctEvidence}
              >
                {correcting ? '提交中...' : '确认补正'}
              </button>
            </div>
          </div>
        </div>
      )}

      {showAuditModal && (
        <div className="modal-mask" onClick={() => setShowAuditModal(false)}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <div className="modal-title">添加审计备注</div>
              <button className="modal-close" onClick={() => setShowAuditModal(false)}>×</button>
            </div>
            <div className="modal-body">
              <div className="form-row">
                <label className="form-label">备注内容</label>
                <textarea
                  className="textarea"
                  placeholder="请输入审计备注内容..."
                  value={auditNote}
                  onChange={e => setAuditNote(e.target.value)}
                />
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn" onClick={() => setShowAuditModal(false)}>取消</button>
              <button
                className="btn btn-primary"
                onClick={handleAddAuditNote}
                disabled={addingNote || !auditNote.trim()}
              >
                {addingNote ? '添加中...' : '添加'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function ModuleRecords({
  title, records, complete, fields, onCorrect, canCorrect,
}: {
  title: string;
  records: any[];
  complete: boolean;
  fields: { key: string; label: string }[];
  onCorrect: () => void;
  canCorrect: boolean;
}) {
  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span className={`tag ${complete ? 'tag-success' : 'tag-danger'}`}>
            {complete ? '已填写' : '缺项'}
          </span>
        </div>
        {canCorrect && (
          <button className="btn btn-warning" onClick={onCorrect}>
            {complete ? '重新补正' : '补正资料'}
          </button>
        )}
      </div>

      {records.length === 0 ? (
        <div style={{ color: '#909399', textAlign: 'center', padding: 20 }}>暂无{title}记录</div>
      ) : (
        records.map((r, idx) => (
          <div key={r.id || idx} style={{
            padding: 16, background: '#fafafa', borderRadius: 4, marginBottom: 8,
          }}>
            {fields.map(f => (
              <div key={f.key} style={{ marginBottom: 8 }}>
                <span style={{ color: '#909399', fontSize: 13 }}>{f.label}：</span>
                <span>{r[f.key] || '-'}</span>
              </div>
            ))}
            {r.evidence && (
              <div>
                <span style={{ color: '#909399', fontSize: 13 }}>证据：</span>
                <span>{r.evidence}</span>
              </div>
            )}
            {r.remark && (
              <div>
                <span style={{ color: '#909399', fontSize: 13 }}>备注：</span>
                <span>{r.remark}</span>
              </div>
            )}
            <div style={{ fontSize: 12, color: '#909399', marginTop: 8 }}>
              {new Date(r.created_at).toLocaleString()}
            </div>
          </div>
        ))
      )}
    </div>
  );
}
