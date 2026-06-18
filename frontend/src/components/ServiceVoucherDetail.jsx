import { h } from 'preact';
import { useState, useEffect } from 'preact/hooks';
import { vouchers as voucherApi, attachments as attachApi } from '../api';
import AuditTrail from './AuditTrail';
import CorrectionForm from './CorrectionForm';

const STATUS_COLORS = {
  '待确认': '#3182ce',
  '异常': '#e53e3e',
  '已补正': '#dd6b20',
  '已办理': '#38a169',
  '已复核': '#805ad5',
  '已退回': '#a0aec0',
};

const styles = {
  overlay: {
    position: 'fixed', top: 0, right: 0, bottom: 0, width: 620,
    background: '#fff', boxShadow: '-4px 0 20px rgba(0,0,0,0.15)',
    zIndex: 1000, display: 'flex', flexDirection: 'column', overflow: 'hidden',
  },
  header: {
    display: 'flex', justifyContent: 'space-between', alignItems: 'center',
    padding: '16px 24px', borderBottom: '1px solid #e2e8f0', background: '#f7fafc',
  },
  headerTitle: { fontSize: 16, fontWeight: 700, color: '#1a365d' },
  closeBtn: {
    padding: '6px 14px', fontSize: 12, background: '#edf2f7',
    border: 'none', borderRadius: 6, cursor: 'pointer', color: '#4a5568',
  },
  body: { flex: 1, overflow: 'auto', padding: '20px 24px' },
  section: { marginBottom: 24 },
  sectionTitle: {
    fontSize: 14, fontWeight: 700, color: '#2d3748',
    marginBottom: 12, paddingBottom: 6, borderBottom: '1px solid #e2e8f0',
  },
  fieldRow: { display: 'flex', marginBottom: 8, fontSize: 13 },
  fieldLabel: { width: 100, fontWeight: 600, color: '#718096', flexShrink: 0 },
  fieldValue: { color: '#2d3748', flex: 1 },
  badge: (color) => ({
    display: 'inline-block', fontSize: 12, padding: '2px 10px',
    borderRadius: 12, background: color + '20', color, fontWeight: 600,
  }),
  actionBtn: (bg) => ({
    padding: '8px 20px', fontSize: 13, color: '#fff', background: bg,
    border: 'none', borderRadius: 6, cursor: 'pointer', marginRight: 8,
  }),
  formField: { marginBottom: 14 },
  formLabel: { display: 'block', fontSize: 13, fontWeight: 600, color: '#4a5568', marginBottom: 4 },
  formInput: {
    width: '100%', padding: '8px 12px', fontSize: 13,
    border: '1px solid #e2e8f0', borderRadius: 6, boxSizing: 'border-box', outline: 'none',
  },
  formTextarea: {
    width: '100%', padding: '8px 12px', fontSize: 13,
    border: '1px solid #e2e8f0', borderRadius: 6, boxSizing: 'border-box',
    outline: 'none', height: 60, resize: 'vertical',
  },
  attachItem: {
    display: 'flex', justifyContent: 'space-between', alignItems: 'center',
    padding: '8px 0', borderBottom: '1px solid #f0f0f0', fontSize: 13,
  },
  attachInfo: { display: 'flex', flexDirection: 'column', gap: 2 },
  attachName: { color: '#2d3748' },
  attachMeta: { fontSize: 11, color: '#a0aec0' },
  attachLink: { color: '#3182ce', textDecoration: 'none', cursor: 'pointer', flexShrink: 0 },
  uploadRow: { display: 'flex', gap: 8, marginTop: 8 },
  tabRow: { display: 'flex', gap: 4, marginBottom: 16 },
  tab: (active) => ({
    padding: '6px 14px', fontSize: 12, fontWeight: active ? 600 : 400,
    color: active ? '#1a365d' : '#718096', background: active ? '#edf2f7' : 'transparent',
    border: '1px solid', borderColor: active ? '#cbd5e0' : 'transparent',
    borderRadius: 6, cursor: 'pointer',
  }),
  error: { color: '#e53e3e', fontSize: 13, marginBottom: 10, padding: '8px 12px', background: '#fff5f5', borderRadius: 6 },
};

export default function ServiceVoucherDetail({ voucherId, currentUser, onClose, onRefreshStats }) {
  const [voucher, setVoucher] = useState(null);
  const [attachList, setAttachList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeSection, setActiveSection] = useState('info');
  const [processRemark, setProcessRemark] = useState('');
  const [exceptionReason, setExceptionReason] = useState('');
  const [reviewRemark, setReviewRemark] = useState('');
  const [reviewAction, setReviewAction] = useState('approve');
  const [isProcessing, setIsProcessing] = useState(false);
  const [actionError, setActionError] = useState('');

  const isZhuanGan = currentUser?.role === '社区专干';
  const isKeYuan = currentUser?.role === '街道科员';
  const isLingDao = currentUser?.role === '分管领导';

  const loadData = async () => {
    try {
      const data = await voucherApi.get(voucherId);
      setVoucher(data.voucher || data);
      setAttachList(data.attachments || []);
    } catch {} finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadData(); }, [voucherId]);

  const syncAll = () => {
    loadData();
    onRefreshStats && onRefreshStats();
  };

  const handleProcess = async () => {
    setIsProcessing(true);
    setActionError('');
    try {
      await voucherApi.process(voucherId, { processed_by: currentUser.id, remark: processRemark });
      syncAll();
    } catch (err) {
      setActionError(err.message || '办理失败');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleMarkException = async () => {
    setIsProcessing(true);
    setActionError('');
    try {
      await voucherApi.process(voucherId, {
        processed_by: currentUser.id,
        exception_reason: exceptionReason,
        remark: '标记异常',
      });
      syncAll();
    } catch (err) {
      setActionError(err.message || '标记异常失败');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleReview = async () => {
    setIsProcessing(true);
    setActionError('');
    try {
      await voucherApi.review(voucherId, {
        reviewed_by: currentUser.id,
        approved: reviewAction === 'approve',
        remark: reviewRemark,
      });
      syncAll();
    } catch (err) {
      setActionError(err.message || '复核失败');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      await attachApi.upload(voucherId, file, currentUser.id);
      loadData();
    } catch {}
    e.target.value = '';
  };

  const handleCorrectionSuccess = () => {
    syncAll();
  };

  if (loading) return <div style={{ ...styles.overlay, justifyContent: 'center', alignItems: 'center' }}>加载中...</div>;
  if (!voucher) return null;

  const sc = STATUS_COLORS[voucher.status] || '#a0aec0';

  return (
    <div style={styles.overlay}>
      <div style={styles.header}>
        <div style={styles.headerTitle}>
          志愿服务单详情
          <span style={{ ...styles.badge(sc), marginLeft: 12 }}>{voucher.status}</span>
        </div>
        <button style={styles.closeBtn} onClick={onClose}>关闭 ✕</button>
      </div>
      <div style={styles.body}>
        <div style={styles.tabRow}>
          <button style={styles.tab(activeSection === 'info')} onClick={() => setActiveSection('info')}>基本信息</button>
          <button style={styles.tab(activeSection === 'action')} onClick={() => setActiveSection('action')}>操作</button>
          <button style={styles.tab(activeSection === 'attachments')} onClick={() => setActiveSection('attachments')}>附件</button>
          <button style={styles.tab(activeSection === 'audit')} onClick={() => setActiveSection('audit')}>操作记录</button>
        </div>

        {actionError && <div style={styles.error}>{actionError}</div>}

        {activeSection === 'info' && (
          <div>
            <div style={styles.section}>
              <div style={styles.fieldRow}><span style={styles.fieldLabel}>志愿者姓名</span><span style={styles.fieldValue}>{voucher.volunteer_name}</span></div>
              <div style={styles.fieldRow}><span style={styles.fieldLabel}>身份证号</span><span style={styles.fieldValue}>{voucher.volunteer_id_number}</span></div>
              <div style={styles.fieldRow}><span style={styles.fieldLabel}>服务时长</span><span style={styles.fieldValue}>{voucher.service_hours} 小时</span></div>
              <div style={styles.fieldRow}><span style={styles.fieldLabel}>服务日期</span><span style={styles.fieldValue}>{voucher.service_date}</span></div>
              <div style={styles.fieldRow}><span style={styles.fieldLabel}>状态</span><span style={styles.fieldValue}><span style={styles.badge(sc)}>{voucher.status}</span></span></div>
              <div style={styles.fieldRow}><span style={styles.fieldLabel}>活动</span><span style={styles.fieldValue}>{voucher.activity_title || '-'}</span></div>
              <div style={styles.fieldRow}><span style={styles.fieldLabel}>创建人</span><span style={styles.fieldValue}>{voucher.creator_name || '-'}</span></div>
              {voucher.processor_name && <div style={styles.fieldRow}><span style={styles.fieldLabel}>办理人</span><span style={styles.fieldValue}>{voucher.processor_name}</span></div>}
              {voucher.reviewer_name && <div style={styles.fieldRow}><span style={styles.fieldLabel}>复核人</span><span style={styles.fieldValue}>{voucher.reviewer_name}</span></div>}
              {voucher.corrector_name && <div style={styles.fieldRow}><span style={styles.fieldLabel}>补正人</span><span style={styles.fieldValue}>{voucher.corrector_name}</span></div>}
              {voucher.exception_reason && <div style={styles.fieldRow}><span style={styles.fieldLabel}>异常原因</span><span style={{ ...styles.fieldValue, color: '#e53e3e' }}>{voucher.exception_reason}</span></div>}
              {voucher.correction_note && <div style={styles.fieldRow}><span style={styles.fieldLabel}>补正说明</span><span style={styles.fieldValue}>{voucher.correction_note}</span></div>}
            </div>
          </div>
        )}

        {activeSection === 'action' && (
          <div>
            {isZhuanGan && (voucher.status === '异常' || voucher.status === '已退回') && (
              <div style={styles.section}>
                <div style={styles.sectionTitle}>补正操作</div>
                <CorrectionForm voucher={voucher} currentUser={currentUser} onSuccess={handleCorrectionSuccess} />
              </div>
            )}

            {isKeYuan && (voucher.status === '待确认' || voucher.status === '已补正') && (
              <div style={styles.section}>
                <div style={styles.sectionTitle}>办理操作</div>
                <div style={styles.formField}>
                  <label style={styles.formLabel}>办理备注</label>
                  <textarea style={styles.formTextarea} value={processRemark} onInput={(e) => setProcessRemark(e.target.value)} />
                </div>
                <button style={styles.actionBtn('#38a169')} onClick={handleProcess} disabled={isProcessing}>
                  {isProcessing ? '处理中...' : '办理'}
                </button>
              </div>
            )}

            {isKeYuan && ['待确认', '已补正', '已办理'].includes(voucher.status) && (
              <div style={styles.section}>
                <div style={styles.sectionTitle}>标记异常</div>
                <div style={styles.formField}>
                  <label style={styles.formLabel}>异常原因</label>
                  <input style={styles.formInput} value={exceptionReason} onInput={(e) => setExceptionReason(e.target.value)} />
                </div>
                <button style={styles.actionBtn('#e53e3e')} onClick={handleMarkException} disabled={isProcessing}>
                  {isProcessing ? '处理中...' : '标记异常'}
                </button>
              </div>
            )}

            {isLingDao && voucher.status === '已办理' && (
              <div style={styles.section}>
                <div style={styles.sectionTitle}>复核操作</div>
                <div style={styles.formField}>
                  <label style={styles.formLabel}>复核备注</label>
                  <textarea style={styles.formTextarea} value={reviewRemark} onInput={(e) => setReviewRemark(e.target.value)} />
                </div>
                <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                  <label style={{ fontSize: 13, display: 'flex', alignItems: 'center', gap: 4, cursor: 'pointer' }}>
                    <input type="radio" name="reviewAction" value="approve" checked={reviewAction === 'approve'} onChange={() => setReviewAction('approve')} />
                    复核通过
                  </label>
                  <label style={{ fontSize: 13, display: 'flex', alignItems: 'center', gap: 4, cursor: 'pointer' }}>
                    <input type="radio" name="reviewAction" value="reject" checked={reviewAction === 'reject'} onChange={() => setReviewAction('reject')} />
                    退回
                  </label>
                </div>
                <div style={{ marginTop: 12 }}>
                  <button style={styles.actionBtn(reviewAction === 'approve' ? '#805ad5' : '#a0aec0')} onClick={handleReview} disabled={isProcessing}>
                    {isProcessing ? '处理中...' : reviewAction === 'approve' ? '复核通过' : '退回'}
                  </button>
                </div>
              </div>
            )}

            {!(isZhuanGan && (voucher.status === '异常' || voucher.status === '已退回')) &&
             !(isKeYuan && (voucher.status === '待确认' || voucher.status === '已补正' || ['待确认', '已补正', '已办理'].includes(voucher.status))) &&
             !(isLingDao && voucher.status === '已办理') && (
              <div style={{ color: '#a0aec0', textAlign: 'center', padding: 20 }}>
                当前角色和状态无可用操作
              </div>
            )}
          </div>
        )}

        {activeSection === 'attachments' && (
          <div style={styles.section}>
            <div style={styles.sectionTitle}>附件列表</div>
            {attachList.length === 0 && <div style={{ color: '#a0aec0', fontSize: 13 }}>暂无附件</div>}
            {attachList.map((att) => (
              <div style={styles.attachItem} key={att.id}>
                <div style={styles.attachInfo}>
                  <span style={styles.attachName}>{att.file_name || att.filename || att.id}</span>
                  <span style={styles.attachMeta}>
                    {att.file_size ? `${(att.file_size / 1024).toFixed(1)}KB` : ''}
                    {att.uploaded_at ? ` · ${att.uploaded_at.slice(0, 16)}` : ''}
                    {att.uploader_name ? ` · ${att.uploader_name}上传` : ''}
                  </span>
                </div>
                <a style={styles.attachLink} href={attachApi.download(att.id)} target="_blank" rel="noopener">下载</a>
              </div>
            ))}
            <div style={styles.uploadRow}>
              <input type="file" onChange={handleUpload} style={{ fontSize: 12 }} />
            </div>
          </div>
        )}

        {activeSection === 'audit' && (
          <AuditTrail voucherId={voucherId} />
        )}
      </div>
    </div>
  );
}
