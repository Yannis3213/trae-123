'use client';

import { useState, useEffect, useMemo } from 'react';
import { useParams, useRouter } from 'next/navigation';
import HeaderLayout from '@/components/HeaderLayout';
import { useAuth } from '@/lib/auth';
import {
  getDeviationOrder, processOrder, correctOrder,
  getProcessingRecords, getAuditNotes,
} from '@/lib/api';
import { emitOrderChange, onOrderChange } from '@/lib/events';
import type { DeviationOrder, ProcessingRecord, AuditNote } from '@/lib/types';

type TabType = 'warning' | 'review' | 'compensation' | 'records' | 'audit';

export default function DeviationOrderDetailPage() {
  const params = useParams();
  const router = useRouter();
  const { user } = useAuth();
  const [order, setOrder] = useState<DeviationOrder | null>(null);
  const [records, setRecords] = useState<ProcessingRecord[]>([]);
  const [auditNotes, setAuditNotes] = useState<AuditNote[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<TabType>('warning');
  const [editing, setEditing] = useState(false);
  const [formData, setFormData] = useState<Record<string, any>>({});
  const [remark, setRemark] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [exceptionReason, setExceptionReason] = useState('');

  const orderId = Number(params.id);

  useEffect(() => {
    if (user) {
      loadData();
    }
  }, [user, orderId]);

  useEffect(() => {
    const unsubscribe = onOrderChange((detail) => {
      if (detail.orderId === orderId) {
        loadData();
      }
    });
    return unsubscribe;
  }, [orderId]);

  const loadData = async () => {
    setLoading(true);
    try {
      const [orderData, recordsData, auditData] = await Promise.all([
        getDeviationOrder(orderId),
        getProcessingRecords(orderId),
        getAuditNotes(orderId),
      ]);
      setOrder(orderData);
      setRecords(recordsData);
      setAuditNotes(auditData);
    } catch (e: any) {
      alert(e.message || '加载失败');
      router.push('/deviation-orders');
    } finally {
      setLoading(false);
    }
  };

  const getStatusClass = (status: string) => {
    switch (status) {
      case '待分派': return 'status-pending';
      case '已转办': return 'status-processing';
      case '已回访': return 'status-review';
      case '已完结': return 'status-completed';
      default: return 'status-pending';
    }
  };

  const getWarningClass = (level: string) => {
    switch (level) {
      case '高': return 'warning-high';
      case '中': return 'warning-medium';
      default: return 'warning-low';
    }
  };

  const startEdit = () => {
    if (!order) return;
    setFormData({
      warning_material_complete: order.warning_material_complete,
      review_deadline: order.review_deadline ? new Date(order.review_deadline).toISOString().split('T')[0] : '',
      review_completed: order.review_completed,
      review_note: order.review_note || '',
      compensation_evidence_complete: order.compensation_evidence_complete,
      compensation_amount: order.compensation_amount || '',
      compensation_note: order.compensation_note || '',
    });
    setEditing(true);
    setRemark('');
    setExceptionReason(order.exception_reason || '');
  };

  const cancelEdit = () => {
    setEditing(false);
    setFormData({});
    setRemark('');
    setExceptionReason('');
  };

  const canEdit = useMemo(() => {
    if (!user || !order) return false;
    if (user.role === '客户经理' && order.status === '待分派') return true;
    if (user.role === '交易专员' && order.status === '已转办' && order.current_handler === user.username) return true;
    if (user.role === '风控经理' && order.status === '已回访') return true;
    return false;
  }, [user, order]);

  const handleSubmit = async (action: string) => {
    if (!user || !order) return;
    setSubmitting(true);
    try {
      let result;
      if (user.role === '客户经理') {
        const submitData: Record<string, any> = {
          ...formData,
          version: order.version,
        };
        if (exceptionReason) {
          submitData.exception_reason = exceptionReason;
        }
        if (formData.review_deadline) {
          submitData.review_deadline = new Date(formData.review_deadline).toISOString();
        }
        result = await correctOrder(orderId, submitData);
      } else {
        result = await processOrder(orderId, {
          action,
          version: order.version,
          remark,
          ...formData,
          exception_reason: exceptionReason || undefined,
        });
      }
      const updatedOrder = result.order;
      setOrder(updatedOrder);
      setEditing(false);
      loadData();
      emitOrderChange({
        action: user.role === '客户经理' ? 'order_corrected' : 'order_processed',
        orderId: updatedOrder.id,
        version: result.version,
        status: updatedOrder.status,
        handler: updatedOrder.current_handler,
        exceptionCleared: result.exception_cleanup?.cleared || !updatedOrder.exception_type,
      });
      alert('操作成功');
    } catch (e: any) {
      alert(e.message || '操作失败');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <HeaderLayout>
        <div style={{ textAlign: 'center', padding: 60 }}>加载中...</div>
      </HeaderLayout>
    );
  }

  if (!order) {
    return (
      <HeaderLayout>
        <div style={{ textAlign: 'center', padding: 60 }}>单据不存在</div>
      </HeaderLayout>
    );
  }

  const renderWarningTab = () => (
    <div>
      <div className="section-title">偏差预警信息</div>
      <div className="detail-grid">
        <div className="detail-item">
          <span className="detail-label">预警等级:</span>
          <span className={`detail-value ${getWarningClass(order.warning_level)}`}>
            {order.warning_level}
          </span>
        </div>
        <div className="detail-item">
          <span className="detail-label">预警日期:</span>
          <span className="detail-value">{new Date(order.warning_date).toLocaleDateString()}</span>
        </div>
        <div className="detail-item">
          <span className="detail-label">偏差电量:</span>
          <span className="detail-value">{order.deviation_amount.toLocaleString()} 度</span>
        </div>
        <div className="detail-item">
          <span className="detail-label">偏差率:</span>
          <span className="detail-value">{order.deviation_rate}%</span>
        </div>
        <div className="detail-item" style={{ gridColumn: '1 / -1' }}>
          <span className="detail-label">差异说明:</span>
          <span className="detail-value">{order.difference_detail || '-'}</span>
        </div>
      </div>

      <div className="section-title" style={{ marginTop: 24 }}>材料状态</div>
      {editing && user && (user.role === '交易专员' || user.role === '客户经理') ? (
        <div className="form-item">
          <label className="form-label">
            <input
              type="checkbox"
              checked={formData.warning_material_complete}
              onChange={(e) => setFormData({ ...formData, warning_material_complete: e.target.checked })}
            />
            {' '}偏差预警材料完整
          </label>
        </div>
      ) : (
        <div className="detail-item">
          <span className="detail-label">材料完整性:</span>
          <span className={`detail-value ${order.warning_material_complete ? 'warning-low' : 'warning-high'}`}>
            {order.warning_material_complete ? '已齐全' : '不完整'}
          </span>
        </div>
      )}

      <div className="section-title" style={{ marginTop: 24 }}>导入溯源</div>
      <div className="detail-grid">
        <div className="detail-item">
          <span className="detail-label">导入批次号:</span>
          <span className="detail-value">{order.import_batch_no || '-'}</span>
        </div>
        <div className="detail-item">
          <span className="detail-label">来源:</span>
          <span className="detail-value">{order.import_source || '-'}</span>
        </div>
        <div className="detail-item">
          <span className="detail-label">离线台账:</span>
          <span className="detail-value">{order.ledger_ref || '-'}</span>
        </div>
      </div>
    </div>
  );

  const renderReviewTab = () => (
    <div>
      <div className="section-title">用电复盘</div>
      {editing && user && user.role === '客户经理' ? (
        <div style={{ marginTop: 16 }}>
          <div className="form-item">
            <label className="form-label">复盘时限</label>
            <input
              type="date"
              className="form-input"
              value={formData.review_deadline}
              onChange={(e) => setFormData({ ...formData, review_deadline: e.target.value })}
            />
          </div>
          <div className="form-item">
            <label className="form-label">
              <input
                type="checkbox"
                checked={formData.review_completed}
                onChange={(e) => setFormData({ ...formData, review_completed: e.target.checked })}
              />
              {' '}完成用电复盘
            </label>
          </div>
          <div className="form-item">
            <label className="form-label">复盘说明</label>
            <textarea
              className="form-textarea"
              value={formData.review_note}
              onChange={(e) => setFormData({ ...formData, review_note: e.target.value })}
              placeholder="请输入用电复盘说明"
            />
          </div>
        </div>
      ) : (
        <div>
          <div className="detail-grid">
            <div className="detail-item">
              <span className="detail-label">复盘时限:</span>
              <span className="detail-value">
                {order.review_deadline ? new Date(order.review_deadline).toLocaleDateString() : '-'}
              </span>
            </div>
            <div className="detail-item">
              <span className="detail-label">复盘状态:</span>
              <span className={`detail-value ${order.review_completed ? 'warning-low' : 'warning-medium'}`}>
                {order.review_completed ? '已完成' : '未完成'}
              </span>
            </div>
          </div>
          {editing && user && user.role === '交易专员' ? (
            <div style={{ marginTop: 16 }}>
              <div className="form-item">
                <label className="form-label">
                  <input
                    type="checkbox"
                    checked={formData.review_completed}
                    onChange={(e) => setFormData({ ...formData, review_completed: e.target.checked })}
                  />
                  {' '}完成用电复盘
                </label>
              </div>
              <div className="form-item">
                <label className="form-label">复盘说明</label>
                <textarea
                  className="form-textarea"
                  value={formData.review_note}
                  onChange={(e) => setFormData({ ...formData, review_note: e.target.value })}
                  placeholder="请输入用电复盘说明"
                />
              </div>
            </div>
          ) : (
            <div className="detail-item" style={{ marginTop: 16 }}>
              <span className="detail-label">复盘说明:</span>
              <span className="detail-value">{order.review_note || '-'}</span>
            </div>
          )}
        </div>
      )}

      {(order.exception_type || (editing && user && user.role === '客户经理')) && (
        <div style={{ marginTop: 20 }}>
          <div className="section-title">异常信息</div>
          {editing && user && user.role === '客户经理' ? (
            <div>
              <div className="form-item">
                <label className="form-label">异常原因</label>
                <textarea
                  className="form-textarea"
                  value={exceptionReason}
                  onChange={(e) => setExceptionReason(e.target.value)}
                  placeholder="请输入异常原因，补正后系统将自动清理原异常标记"
                />
              </div>
              <div className="detail-item" style={{ marginTop: 8, color: '#666', fontSize: 13 }}>
                <span className="detail-label">原异常类型:</span>
                <span className="detail-value">
                  {order.exception_type ? <span className="status-tag status-exception">{order.exception_type}</span> : '无'}
                </span>
              </div>
              {order.exception_reason && (
                <div className="detail-item" style={{ marginTop: 8, color: '#666', fontSize: 13 }}>
                  <span className="detail-label">原异常原因:</span>
                  <span className="detail-value">{order.exception_reason}</span>
                </div>
              )}
            </div>
          ) : (
            <div>
              {order.exception_type && (
                <div className="detail-item">
                  <span className="detail-label">异常类型:</span>
                  <span className="detail-value">
                    <span className="status-tag status-exception">{order.exception_type}</span>
                  </span>
                </div>
              )}
              {order.exception_reason && (
                <div className="detail-item" style={{ marginTop: 8 }}>
                  <span className="detail-label">异常原因:</span>
                  <span className="detail-value">{order.exception_reason}</span>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );

  const renderCompensationTab = () => (
    <div>
      <div className="section-title">补偿确认</div>
      <div className="detail-grid">
        <div className="detail-item">
          <span className="detail-label">补偿金额:</span>
          <span className="detail-value">
            {order.compensation_amount !== null ? `¥${order.compensation_amount.toLocaleString()}` : '-'}
          </span>
        </div>
        <div className="detail-item">
          <span className="detail-label">证据完整性:</span>
          <span className={`detail-value ${order.compensation_evidence_complete ? 'warning-low' : 'warning-high'}`}>
            {order.compensation_evidence_complete ? '已齐全' : '不完整'}
          </span>
        </div>
      </div>

      {editing && user && user.role === '风控经理' ? (
        <div style={{ marginTop: 16 }}>
          <div className="form-item">
            <label className="form-label">
              <input
                type="checkbox"
                checked={formData.compensation_evidence_complete}
                onChange={(e) => setFormData({ ...formData, compensation_evidence_complete: e.target.checked })}
              />
              {' '}补偿确认证据完整
            </label>
          </div>
          <div className="form-item">
            <label className="form-label">补偿金额 (元)</label>
            <input
              type="number"
              className="form-input"
              value={formData.compensation_amount}
              onChange={(e) => setFormData({ ...formData, compensation_amount: Number(e.target.value) })}
              placeholder="请输入补偿金额"
            />
          </div>
          <div className="form-item">
            <label className="form-label">补偿说明</label>
            <textarea
              className="form-textarea"
              value={formData.compensation_note}
              onChange={(e) => setFormData({ ...formData, compensation_note: e.target.value })}
              placeholder="请输入补偿确认说明"
            />
          </div>
        </div>
      ) : (
        <div className="detail-item" style={{ marginTop: 16 }}>
          <span className="detail-label">补偿说明:</span>
          <span className="detail-value">{order.compensation_note || '-'}</span>
        </div>
      )}
    </div>
  );

  const renderRecordsTab = () => (
    <div>
      <div className="section-title">处理记录</div>
      {records.length === 0 ? (
        <div className="empty-state">暂无处理记录</div>
      ) : (
        <div className="timeline">
          {records.map((record) => (
            <div key={record.id} className="timeline-item">
              <div className="timeline-time">
                {new Date(record.created_at).toLocaleString()}
              </div>
              <div className="timeline-content">
                <strong>{record.action}</strong>
                {record.from_status && record.to_status && (
                  <span style={{ marginLeft: 8, color: '#666' }}>
                    {record.from_status} → {record.to_status}
                  </span>
                )}
                {record.original_handler && (
                  <div style={{ fontSize: 12, color: '#666', marginTop: 2 }}>
                    原处理人: {record.original_handler}
                  </div>
                )}
                {record.remark && (
                  <div style={{ marginTop: 4, color: '#666' }}>{record.remark}</div>
                )}
                {record.version_before !== null && record.version_after !== null && (
                  <div style={{ fontSize: 12, color: '#999', marginTop: 2 }}>
                    版本: v{record.version_before} → v{record.version_after}
                  </div>
                )}
              </div>
              <div className="timeline-operator">
                {record.operator} ({record.operator_role})
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );

  const renderAuditTab = () => (
    <div>
      <div className="section-title">审计备注</div>
      {auditNotes.length === 0 ? (
        <div className="empty-state">暂无审计备注</div>
      ) : (
        <div>
          {auditNotes.map((note) => (
            <div key={note.id} className="audit-note">
              <div className="audit-note-type">{note.note_type}</div>
              <div className="audit-note-content">{note.content}</div>
              <div className="audit-note-time">
                {new Date(note.created_at).toLocaleString()} - {note.operator} ({note.operator_role})
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );

  const renderTabContent = () => {
    switch (activeTab) {
      case 'warning': return renderWarningTab();
      case 'review': return renderReviewTab();
      case 'compensation': return renderCompensationTab();
      case 'records': return renderRecordsTab();
      case 'audit': return renderAuditTab();
      default: return null;
    }
  };

  const renderActions = () => {
    if (!canEdit || !user) return null;

    if (!editing) {
      return (
        <div style={{ marginTop: 20, display: 'flex', gap: 10 }}>
          <button className="btn btn-primary" onClick={startEdit}>
            {user.role === '客户经理' ? '补正材料' : '办理'}
          </button>
        </div>
      );
    }

    return (
      <div style={{ marginTop: 20, borderTop: '1px solid #e8e8e8', paddingTop: 20 }}>
        {user.role === '交易专员' && (
          <div className="form-item">
            <label className="form-label">处理备注</label>
            <textarea
              className="form-textarea"
              value={remark}
              onChange={(e) => setRemark(e.target.value)}
              placeholder="请输入处理备注"
            />
          </div>
        )}

        {user.role === '风控经理' && (
          <div className="form-item">
            <label className="form-label">复核意见</label>
            <textarea
              className="form-textarea"
              value={remark}
              onChange={(e) => setRemark(e.target.value)}
              placeholder="请输入复核意见"
            />
          </div>
        )}

        <div style={{ display: 'flex', gap: 10 }}>
          <button className="btn btn-default" onClick={cancelEdit} disabled={submitting}>
            取消
          </button>

          {user.role === '客户经理' && (
            <button
              className="btn btn-primary"
              onClick={() => handleSubmit('correct')}
              disabled={submitting}
            >
              {submitting ? '提交中...' : '保存补正'}
            </button>
          )}

          {user.role === '交易专员' && (
            <>
              <button
                className="btn btn-warning"
                onClick={() => {
                  if (!exceptionReason) {
                    alert('请填写退回原因');
                    return;
                  }
                  handleSubmit('return');
                }}
                disabled={submitting}
              >
                退回补正
              </button>
              <button
                className="btn btn-primary"
                onClick={() => handleSubmit('submit_review')}
                disabled={submitting}
              >
                {submitting ? '提交中...' : '提交复盘'}
              </button>
            </>
          )}

          {user.role === '风控经理' && (
            <>
              <button
                className="btn btn-warning"
                onClick={() => {
                  if (!exceptionReason) {
                    alert('请填写退回原因');
                    return;
                  }
                  handleSubmit('reject');
                }}
                disabled={submitting}
              >
                复核退回
              </button>
              <button
                className="btn btn-success"
                onClick={() => handleSubmit('approve')}
                disabled={submitting}
              >
                {submitting ? '提交中...' : '复核通过'}
              </button>
            </>
          )}
        </div>

        {(user.role === '交易专员' || user.role === '风控经理') && (
          <div className="form-item" style={{ marginTop: 16 }}>
            <label className="form-label">退回/异常原因</label>
            <textarea
              className="form-textarea"
              value={exceptionReason}
              onChange={(e) => setExceptionReason(e.target.value)}
              placeholder="退回时请填写原因"
            />
          </div>
        )}
      </div>
    );
  };

  const tabs: { key: TabType; label: string }[] = [
    { key: 'warning', label: '偏差预警' },
    { key: 'review', label: '用电复盘' },
    { key: 'compensation', label: '补偿确认' },
    { key: 'records', label: '处理记录' },
    { key: 'audit', label: '审计轨迹' },
  ];

  return (
    <HeaderLayout>
      <div>
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
            <div>
              <h2 style={{ fontSize: 20, marginBottom: 8 }}>
                {order.order_no}
                <span className={`status-tag ${getStatusClass(order.status)}`} style={{ marginLeft: 12 }}>
                  {order.status}
                </span>
                <span style={{ marginLeft: 12, fontSize: 14, color: '#999' }}>
                  v{order.version}
                </span>
              </h2>
              <div style={{ fontSize: 14, color: '#666' }}>
                {order.customer_name} | {order.electricity_account}
              </div>
            </div>
            <button className="btn btn-default" onClick={() => router.back()}>
              返回列表
            </button>
          </div>
        </div>

        <div className="card">
          <div className="tabs">
            {tabs.map((tab) => (
              <div
                key={tab.key}
                className={`tab-item ${activeTab === tab.key ? 'active' : ''}`}
                onClick={() => setActiveTab(tab.key)}
              >
                {tab.label}
                {tab.key === 'audit' && auditNotes.length > 0 && (
                  <span style={{
                    background: '#ff4d4f',
                    color: '#fff',
                    borderRadius: 10,
                    padding: '0 6px',
                    fontSize: 12,
                    marginLeft: 4,
                  }}>
                    {auditNotes.length}
                  </span>
                )}
              </div>
            ))}
          </div>

          {renderTabContent()}

          {renderActions()}
        </div>
      </div>
    </HeaderLayout>
  );
}
