import React, { useState, useEffect } from 'react';
import { orderApi } from '../services/api';
import {
  StatusBadge,
  PriorityBadge,
  Modal,
  buttonStyle,
  inputStyle,
  labelStyle,
  cardStyle,
} from '../components/UI';
import type { EnterpriseServiceOrder, OrderAuditTrail, OfflineLedger, User, OrderPriority } from '../types';

interface OrderDetailProps {
  orderId: number;
  user: User;
  onBack: () => void;
}

export default function OrderDetail({ orderId, user, onBack }: OrderDetailProps) {
  const [order, setOrder] = useState<EnterpriseServiceOrder | null>(null);
  const [auditTrail, setAuditTrail] = useState<OrderAuditTrail[]>([]);
  const [ledger, setLedger] = useState<OfflineLedger[]>([]);
  const [activeTab, setActiveTab] = useState<'info' | 'audit' | 'ledger'>('info');
  const [error, setError] = useState('');

  const fetchDetail = async () => {
    try {
      const [o, trail, l] = await Promise.all([
        orderApi.get(orderId),
        orderApi.getAuditTrail(orderId),
        orderApi.getLedger(orderId),
      ]);
      setOrder(o);
      setAuditTrail(trail || []);
      setLedger(l || []);
    } catch (err: any) {
      setError(err.message);
    }
  };

  useEffect(() => {
    fetchDetail();
  }, [orderId]);

  if (error) {
    return (
      <div style={{ padding: 40, textAlign: 'center', color: '#f56c6c' }}>{error}</div>
    );
  }

  if (!order) {
    return <div style={{ padding: 40, textAlign: 'center', color: '#909399' }}>加载中...</div>;
  }

  const canTransition = (targetStatus: string) => {
    const role = user.role;
    const current = order.status;
    const rules: Record<string, Record<string, string[]>> = {
      specialist: { '待接单': ['已接单'], '已接单': ['验收通过'], '已退回': ['已接单'] },
      supervisor: { '待接单': ['已接单', '已退回'], '已接单': ['验收通过', '已退回'] },
      director: { '待接单': ['已接单', '已退回'], '已接单': ['验收通过', '已退回'], '验收通过': [] },
    };
    return rules[role]?.[current]?.includes(targetStatus) || false;
  };

  const canCorrect = user.role === 'specialist' && (order.status === '已退回' || order.status === '待接单');

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 20 }}>
        <button style={buttonStyle('default')} onClick={onBack}>
          ← 返回列表
        </button>
        <h2 style={{ fontSize: 18, fontWeight: 600, color: '#303133' }}>
          企业服务单详情 - {order.order_no}
        </h2>
        <div style={{ flex: 1 }} />
        <StatusBadge status={order.status} />
        <PriorityBadge priority={order.priority} />
      </div>

      <div style={{ display: 'flex', gap: 8, marginBottom: 20 }}>
        {(['info', 'audit', 'ledger'] as const).map((tab) => {
          const labels = { info: '基本信息', audit: '审计轨迹', ledger: '线下台账' };
          return (
            <button
              key={tab}
              style={buttonStyle(activeTab === tab ? 'primary' : 'default')}
              onClick={() => setActiveTab(tab)}
            >
              {labels[tab]}
            </button>
          );
        })}
      </div>

      {activeTab === 'info' && (
        <div>
          <div style={{ ...cardStyle, marginBottom: 20 }}>
            <h3 style={{ fontSize: 15, fontWeight: 600, color: '#303133', marginBottom: 16 }}>
              企业服务单信息
            </h3>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                gap: '12px 24px',
              }}
            >
              {[
                ['单号', order.order_no],
                ['企业名称', order.enterprise_name],
                ['服务类型', order.service_type],
                ['描述', order.description || '-'],
                ['状态', ''],
                ['优先级', ''],
                ['创建人', order.creator_name],
                ['接单人', order.assignee_name || '-'],
                ['版本', String(order.version)],
                ['异常原因', order.exception_reason || '-'],
                ['创建时间', order.created_at?.substring(0, 19).replace('T', ' ')],
                ['更新时间', order.updated_at?.substring(0, 19).replace('T', ' ')],
              ].map(([label, value]) => (
                <div key={label}>
                  <span style={{ fontSize: 13, color: '#909399', marginRight: 8 }}>{label}:</span>
                  {label === '状态' ? (
                    <StatusBadge status={order.status} />
                  ) : label === '优先级' ? (
                    <PriorityBadge priority={order.priority} />
                  ) : label === '异常原因' ? (
                    value && value !== '-' ? (
                      <span
                        style={{
                          fontSize: 13,
                          color: '#e6a23c',
                          padding: '2px 6px',
                          backgroundColor: '#fdf6ec',
                          borderRadius: 3,
                        }}
                      >
                        {value}
                      </span>
                    ) : (
                      <span style={{ fontSize: 13, color: '#909399' }}>-</span>
                    )
                  ) : (
                    <span style={{ fontSize: 13, color: '#303133' }}>{value}</span>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div style={{ ...cardStyle, marginBottom: 20 }}>
            <h3 style={{ fontSize: 15, fontWeight: 600, color: '#303133', marginBottom: 16 }}>
              证据材料
            </h3>
            {(() => {
              try {
                const files = JSON.parse(order.evidence_files || '[]');
                if (!Array.isArray(files) || files.length === 0) {
                  return (
                    <div
                      style={{
                        padding: 16,
                        backgroundColor: '#fef0f0',
                        borderRadius: 4,
                        fontSize: 13,
                        color: '#f56c6c',
                      }}
                    >
                      尚未上传证据材料 — 验收通过前必须补充
                    </div>
                  );
                }
                return (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {files.map((f: any, i: number) => (
                      <div
                        key={i}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 8,
                          padding: '8px 12px',
                          backgroundColor: '#f5f7fa',
                          borderRadius: 4,
                          fontSize: 13,
                          color: '#606266',
                        }}
                      >
                        <span>📄</span>
                        <span>{f.name || f}</span>
                        {f.upload_time && (
                          <span style={{ color: '#909399', fontSize: 12, marginLeft: 8 }}>
                            上传: {String(f.upload_time).substring(0, 19).replace('T', ' ')}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                );
              } catch {
                return (
                  <div style={{ color: '#909399', fontSize: 13 }}>{order.evidence_files}</div>
                );
              }
            })()}
          </div>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {canTransition('已接单') && (
              <TransitionButton
                label="办理（接单）"
                targetStatus="已接单"
                orderId={order.id}
                version={order.version}
                requireReason={false}
                currentEvidence={order.evidence_files}
                currentExceptionReason={order.exception_reason}
                onSuccess={fetchDetail}
              />
            )}
            {canTransition('验收通过') && (
              <TransitionButton
                label="复核通过"
                targetStatus="验收通过"
                orderId={order.id}
                version={order.version}
                requireReason={false}
                currentEvidence={order.evidence_files}
                currentExceptionReason={order.exception_reason}
                onSuccess={fetchDetail}
              />
            )}
            {canTransition('已退回') && (
              <TransitionButton
                label="退回"
                targetStatus="已退回"
                orderId={order.id}
                version={order.version}
                requireReason={true}
                currentEvidence={order.evidence_files}
                currentExceptionReason={order.exception_reason}
                onSuccess={fetchDetail}
              />
            )}
            {canCorrect && (
              <CorrectButton orderId={order.id} order={order} onSuccess={fetchDetail} />
            )}
          </div>
        </div>
      )}

      {activeTab === 'audit' && (
        <div style={cardStyle}>
          <h3 style={{ fontSize: 15, fontWeight: 600, color: '#303133', marginBottom: 16 }}>
            审计轨迹
          </h3>
          {auditTrail.length === 0 ? (
            <div style={{ color: '#909399', fontSize: 13 }}>暂无审计记录</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {auditTrail.map((t) => (
                <div
                  key={t.id}
                  style={{
                    padding: '12px 16px',
                    backgroundColor: '#f5f7fa',
                    borderRadius: 6,
                    borderLeft: '3px solid #409eff',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                    <span style={{ fontSize: 14, fontWeight: 500, color: '#303133' }}>
                      {t.action}
                    </span>
                    {t.from_status && (
                      <>
                        <StatusBadge status={t.from_status} />
                        <span style={{ color: '#909399' }}>→</span>
                        <StatusBadge status={t.to_status} />
                      </>
                    )}
                  </div>
                  <div style={{ fontSize: 12, color: '#909399' }}>
                    操作人: {t.operator_name} | 时间:{' '}
                    {t.created_at?.substring(0, 19).replace('T', ' ')}
                  </div>
                  {t.reason && (
                    <div style={{ fontSize: 12, color: '#e6a23c', marginTop: 4 }}>
                      原因: {t.reason}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {activeTab === 'ledger' && (
        <div style={cardStyle}>
          <h3 style={{ fontSize: 15, fontWeight: 600, color: '#303133', marginBottom: 16 }}>
            线下台账
          </h3>
          {ledger.length === 0 ? (
            <div style={{ color: '#909399', fontSize: 13 }}>暂无台账记录</div>
          ) : (
            <table
              style={{
                width: '100%',
                borderCollapse: 'collapse',
                fontSize: 13,
              }}
            >
              <thead>
                <tr style={{ backgroundColor: '#f5f7fa' }}>
                  {['批次号', '来源', '原文', '差异描述', '是否重复', '重复单ID', '创建时间'].map(
                    (h) => (
                      <th
                        key={h}
                        style={{
                          padding: '8px 10px',
                          textAlign: 'left',
                          color: '#909399',
                          fontWeight: 500,
                          borderBottom: '1px solid #e4e7ed',
                        }}
                      >
                        {h}
                      </th>
                    )
                  )}
                </tr>
              </thead>
              <tbody>
                {ledger.map((l) => (
                  <tr key={l.id} style={{ borderBottom: '1px solid #ebeef5' }}>
                    <td style={{ padding: '8px 10px', color: '#409eff' }}>{l.batch_no}</td>
                    <td style={{ padding: '8px 10px', color: '#606266' }}>{l.source || '-'}</td>
                    <td
                      style={{
                        padding: '8px 10px',
                        color: '#606266',
                        maxWidth: 200,
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {l.original_content || '-'}
                    </td>
                    <td style={{ padding: '8px 10px', color: '#e6a23c' }}>
                      {l.diff_description || '-'}
                    </td>
                    <td style={{ padding: '8px 10px' }}>
                      {l.is_duplicate ? (
                        <span style={{ color: '#f56c6c' }}>是</span>
                      ) : (
                        <span style={{ color: '#67c23a' }}>否</span>
                      )}
                    </td>
                    <td style={{ padding: '8px 10px', color: '#606266' }}>
                      {l.duplicate_order_id || '-'}
                    </td>
                    <td style={{ padding: '8px 10px', color: '#909399' }}>
                      {l.created_at?.substring(0, 19).replace('T', ' ')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </div>
  );
}

function TransitionButton({
  label,
  targetStatus,
  orderId,
  version,
  requireReason,
  currentEvidence,
  currentExceptionReason,
  onSuccess,
}: {
  label: string;
  targetStatus: string;
  orderId: number;
  version: number;
  requireReason: boolean;
  currentEvidence?: string;
  currentExceptionReason?: string;
  onSuccess: () => void;
}) {
  const [showModal, setShowModal] = useState(false);
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const parseEvidence = (raw: string | undefined) => {
    try {
      return JSON.parse(raw || '[]');
    } catch {
      return [];
    }
  };

  const [evidenceList, setEvidenceList] = useState<any[]>(() => parseEvidence(currentEvidence));
  const [evidenceModified, setEvidenceModified] = useState(false);
  const [newEvidence, setNewEvidence] = useState('');

  useEffect(() => {
    if (!showModal) {
      setEvidenceList(parseEvidence(currentEvidence));
      setEvidenceModified(false);
    }
  }, [currentEvidence, showModal]);

  const addEvidence = (name: string) => {
    if (!name.trim()) return;
    setEvidenceList([...evidenceList, { name: name.trim(), upload_time: new Date().toISOString() }]);
    setEvidenceModified(true);
    setNewEvidence('');
  };
  const removeEvidence = (idx: number) => {
    setEvidenceList(evidenceList.filter((_, i) => i !== idx));
    setEvidenceModified(true);
  };

  const requireEvidence = targetStatus === '验收通过';

  const handleSubmit = async () => {
    if (requireReason && !reason) {
      setError('请填写原因');
      return;
    }
    if (requireEvidence && evidenceList.length === 0) {
      setError('缺证据：验收通过必须上传证据材料');
      return;
    }
    setError('');
    setLoading(true);
    try {
      const evidencePayload = evidenceModified
        ? JSON.stringify(evidenceList)
        : undefined;
      await orderApi.transitionStatus(
        orderId,
        targetStatus,
        reason,
        version,
        evidencePayload
      );
      setShowModal(false);
      setReason('');
      setEvidenceModified(false);
      onSuccess();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const variant = targetStatus === '已退回' ? 'danger' : 'primary';

  return (
    <>
      <button style={buttonStyle(variant)} onClick={() => setShowModal(true)}>
        {label}
      </button>
      <Modal
        visible={showModal}
        title={`确认${label}`}
        onClose={() => {
          setShowModal(false);
          setReason('');
          setError('');
        }}
        width={640}
      >
        <div>
          <p style={{ fontSize: 14, color: '#606266', marginBottom: 16 }}>
            确认将企业服务单状态变更为「{targetStatus}」？
          </p>

          {currentExceptionReason && (
            <div
              style={{
                padding: '10px 14px',
                backgroundColor: '#fdf6ec',
                borderRadius: 4,
                marginBottom: 16,
                fontSize: 13,
              }}
            >
              <span style={{ color: '#e6a23c', fontWeight: 600 }}>当前异常原因：</span>
              <span style={{ color: '#606266' }}>{currentExceptionReason}</span>
            </div>
          )}

          <div style={{ marginBottom: 14 }}>
            <label style={labelStyle}>
              证据材料{requireEvidence ? ' *（验收通过必须上传）' : '（选填）'}
            </label>
            <div style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
              <input
                style={{ ...inputStyle, flex: 1 }}
                value={newEvidence}
                onChange={(e) => setNewEvidence(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addEvidence(newEvidence);
                  }
                }}
                placeholder="输入文件名后按回车添加，如：入驻协议扫描件.pdf"
              />
              <button style={buttonStyle('default')} onClick={() => addEvidence(newEvidence)}>
                添加
              </button>
            </div>
            <div
              style={{
                padding: 12,
                backgroundColor: '#f5f7fa',
                borderRadius: 4,
                minHeight: 40,
                display: 'flex',
                flexDirection: 'column',
                gap: 4,
              }}
            >
              {evidenceList.length === 0 ? (
                <span style={{ fontSize: 12, color: '#909399' }}>暂无证据材料</span>
              ) : (
                evidenceList.map((ev: any, idx: number) => (
                  <div
                    key={idx}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      fontSize: 13,
                      color: '#606266',
                    }}
                  >
                    <span>📄 {ev.name || ev}</span>
                    <button
                      style={{
                        background: 'none',
                        border: 'none',
                        color: '#f56c6c',
                        cursor: 'pointer',
                        fontSize: 12,
                      }}
                      onClick={() => removeEvidence(idx)}
                    >
                      删除
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>

          <div style={{ marginBottom: 8 }}>
            <label style={labelStyle}>
              {requireReason ? '原因 *' : targetStatus === '验收通过' ? '复核意见（选填）' : '原因（选填）'}
            </label>
            <textarea
              style={{ ...inputStyle, height: 80, resize: 'vertical' }}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={
                targetStatus === '验收通过'
                  ? '请填写复核意见或补充说明（如证据材料不足请说明）'
                  : targetStatus === '已退回'
                  ? '请填写退回原因'
                  : '请填写原因（选填）'
              }
            />
          </div>

          {error && (
            <div
              style={{
                color: '#f56c6c',
                fontSize: 13,
                marginTop: 8,
                padding: '8px 12px',
                backgroundColor: '#fef0f0',
                borderRadius: 4,
              }}
            >
              {error}
            </div>
          )}
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 16 }}>
            <button style={buttonStyle('default')} onClick={() => setShowModal(false)}>
              取消
            </button>
            <button style={buttonStyle(variant)} disabled={loading} onClick={handleSubmit}>
              {loading ? '处理中...' : '确认'}
            </button>
          </div>
        </div>
      </Modal>
    </>
  );
}

function CorrectButton({
  orderId,
  order,
  onSuccess,
}: {
  orderId: number;
  order: EnterpriseServiceOrder;
  onSuccess: () => void;
}) {
  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState({
    enterprise_name: order.enterprise_name,
    service_type: order.service_type,
    description: order.description,
    priority: order.priority,
    evidence_files: order.evidence_files || '[]',
    reason: '',
  });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const evidenceList = (() => {
    try {
      return JSON.parse(form.evidence_files || '[]');
    } catch {
      return [];
    }
  })();
  const [newEvidence, setNewEvidence] = useState('');

  const addEvidence = (name: string) => {
    if (!name.trim()) return;
    const list = [...evidenceList, { name: name.trim(), upload_time: new Date().toISOString() }];
    setForm({ ...form, evidence_files: JSON.stringify(list) });
    setNewEvidence('');
  };
  const removeEvidence = (idx: number) => {
    const list = evidenceList.filter((_: any, i: number) => i !== idx);
    setForm({ ...form, evidence_files: JSON.stringify(list) });
  };

  useEffect(() => {
    if (!showModal) {
      setForm({
        enterprise_name: order.enterprise_name,
        service_type: order.service_type,
        description: order.description,
        priority: order.priority,
        evidence_files: order.evidence_files || '[]',
        reason: '',
      });
    }
  }, [order, showModal]);

  const handleSubmit = async () => {
    if (!form.reason) {
      setError('补正原因不能为空');
      return;
    }
    setError('');
    setLoading(true);
    try {
      await orderApi.correct(orderId, form);
      setShowModal(false);
      onSuccess();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <button style={buttonStyle('default')} onClick={() => setShowModal(true)}>
        补正
      </button>
      <Modal
        visible={showModal}
        title="补正企业服务单"
        onClose={() => {
          setShowModal(false);
          setError('');
        }}
        width={720}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {order.exception_reason && (
            <div
              style={{
                padding: '10px 14px',
                backgroundColor: '#fef0f0',
                borderRadius: 4,
                fontSize: 13,
              }}
            >
              <span style={{ color: '#f56c6c', fontWeight: 600 }}>退回原因（需补正）：</span>
              <span style={{ color: '#606266' }}>{order.exception_reason}</span>
            </div>
          )}

          <div>
            <label style={labelStyle}>企业名称</label>
            <input
              style={inputStyle}
              value={form.enterprise_name}
              onChange={(e) => setForm({ ...form, enterprise_name: e.target.value })}
            />
          </div>
          <div>
            <label style={labelStyle}>服务类型</label>
            <input
              style={inputStyle}
              value={form.service_type}
              onChange={(e) => setForm({ ...form, service_type: e.target.value })}
            />
          </div>
          <div>
            <label style={labelStyle}>描述</label>
            <textarea
              style={{ ...inputStyle, height: 60, resize: 'vertical' }}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
            />
          </div>
          <div>
            <label style={labelStyle}>优先级</label>
            <select
              style={inputStyle}
              value={form.priority}
              onChange={(e) => setForm({ ...form, priority: e.target.value as OrderPriority })}
            >
              <option value="普通">普通</option>
              <option value="紧急">紧急</option>
              <option value="特急">特急</option>
            </select>
          </div>
          <div>
            <label style={labelStyle}>证据材料</label>
            <div style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
              <input
                style={{ ...inputStyle, flex: 1 }}
                value={newEvidence}
                onChange={(e) => setNewEvidence(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addEvidence(newEvidence);
                  }
                }}
                placeholder="输入文件名后按回车添加，如：补充材料.pdf"
              />
              <button style={buttonStyle('default')} onClick={() => addEvidence(newEvidence)}>
                添加
              </button>
            </div>
            <div
              style={{
                padding: 12,
                backgroundColor: '#f5f7fa',
                borderRadius: 4,
                minHeight: 40,
                display: 'flex',
                flexDirection: 'column',
                gap: 4,
              }}
            >
              {evidenceList.length === 0 ? (
                <span style={{ fontSize: 12, color: '#909399' }}>暂无证据材料</span>
              ) : (
                evidenceList.map((ev: any, idx: number) => (
                  <div
                    key={idx}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      fontSize: 13,
                      color: '#606266',
                    }}
                  >
                    <span>📄 {ev.name || ev}</span>
                    <button
                      style={{
                        background: 'none',
                        border: 'none',
                        color: '#f56c6c',
                        cursor: 'pointer',
                        fontSize: 12,
                      }}
                      onClick={() => removeEvidence(idx)}
                    >
                      删除
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
          <div>
            <label style={labelStyle}>补正原因 *</label>
            <textarea
              style={{ ...inputStyle, height: 60, resize: 'vertical' }}
              value={form.reason}
              onChange={(e) => setForm({ ...form, reason: e.target.value })}
              placeholder="请说明补正原因（对照退回原因逐条回复）"
            />
          </div>
          {error && (
            <div
              style={{
                color: '#f56c6c',
                fontSize: 13,
                padding: '8px 12px',
                backgroundColor: '#fef0f0',
                borderRadius: 4,
              }}
            >
              {error}
            </div>
          )}
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button style={buttonStyle('default')} onClick={() => setShowModal(false)}>
              取消
            </button>
            <button style={buttonStyle('primary')} disabled={loading} onClick={handleSubmit}>
              {loading ? '提交中...' : '确认补正'}
            </button>
          </div>
        </div>
      </Modal>
    </>
  );
}
