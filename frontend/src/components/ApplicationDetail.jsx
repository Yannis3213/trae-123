import React, { useEffect, useState } from 'react';
import { useRole } from '../contexts/RoleContext';
import {
  getApplication,
  processApplication,
  addAttachment,
  deleteAttachment,
  addAuditNote,
  addExceptionReason,
} from '../api';

const CATEGORY_OPTIONS = [
  { key: 'evaluation', label: '试用期评价表' },
  { key: 'contract', label: '劳动合同' },
  { key: 'evidence', label: '证明材料' },
  { key: 'other', label: '其他' },
];

const EXCEPTION_TYPE_OPTIONS = [
  { key: 'missing_materials', label: '缺料' },
  { key: 'overdue', label: '逾期' },
  { key: 'returned', label: '退回' },
];

const EXCEPTION_BADGE_MAP = {
  missing_materials: 'badge-exception-missing',
  overdue: 'badge-exception-overdue',
  returned: 'badge-exception-returned',
};

export default function ApplicationDetail({ applicationId, onClose, onRefresh }) {
  const { currentRole, currentHandler } = useRole();
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(true);
  const [comment, setComment] = useState('');
  const [message, setMessage] = useState(null);
  const [newFileName, setNewFileName] = useState('');
  const [newCategory, setNewCategory] = useState('evaluation');
  const [noteContent, setNoteContent] = useState('');
  const [exceptionType, setExceptionType] = useState('missing_materials');
  const [exceptionDesc, setExceptionDesc] = useState('');

  useEffect(() => {
    if (applicationId) {
      fetchDetail();
    }
  }, [applicationId]);

  async function fetchDetail() {
    setLoading(true);
    try {
      const data = await getApplication(applicationId);
      setDetail(data);
    } catch (e) {
      setMessage({ type: 'error', text: e.message });
    } finally {
      setLoading(false);
    }
  }

  async function handleProcess(action) {
    setMessage(null);
    try {
      await processApplication(applicationId, {
        role: currentRole,
        handler: currentHandler,
        action,
        comment,
        version: detail.version,
      });
      setMessage({ type: 'success', text: '操作成功' });
      setComment('');
      fetchDetail();
      onRefresh();
    } catch (e) {
      if (e.status === 409) {
        setMessage({ type: 'error', text: '状态冲突: ' + e.message + '，请刷新页面获取最新数据' });
      } else {
        setMessage({ type: 'error', text: e.message });
      }
    }
  }

  async function handleAddAttachment() {
    if (!newFileName.trim()) return;
    setMessage(null);
    try {
      await addAttachment({
        application_id: applicationId,
        file_name: newFileName,
        file_type: 'pdf',
        category: newCategory,
        uploaded_by: currentHandler,
      });
      setNewFileName('');
      setMessage({ type: 'success', text: '附件添加成功' });
      fetchDetail();
    } catch (e) {
      setMessage({ type: 'error', text: e.message });
    }
  }

  async function handleDeleteAttachment(attachmentId) {
    setMessage(null);
    try {
      await deleteAttachment(attachmentId);
      setMessage({ type: 'success', text: '附件已删除' });
      fetchDetail();
    } catch (e) {
      setMessage({ type: 'error', text: e.message });
    }
  }

  async function handleAddNote() {
    if (!noteContent.trim()) return;
    setMessage(null);
    try {
      await addAuditNote({
        application_id: applicationId,
        note: noteContent,
        created_by: currentHandler,
      });
      setNoteContent('');
      setMessage({ type: 'success', text: '备注添加成功' });
      fetchDetail();
    } catch (e) {
      setMessage({ type: 'error', text: e.message });
    }
  }

  async function handleAddException() {
    if (!exceptionDesc.trim()) return;
    setMessage(null);
    try {
      await addExceptionReason({
        application_id: applicationId,
        reason_type: exceptionType,
        description: exceptionDesc,
        created_by: currentHandler,
      });
      setExceptionDesc('');
      setMessage({ type: 'success', text: '异常原因添加成功' });
      fetchDetail();
    } catch (e) {
      setMessage({ type: 'error', text: e.message });
    }
  }

  if (!applicationId) return null;

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>申请详情</h2>
          <button className="modal-close-btn" onClick={onClose}>X</button>
        </div>

        {loading ? (
          <div className="loading-text">加载中...</div>
        ) : !detail ? (
          <div className="empty-text">未找到数据</div>
        ) : (
          <div className="modal-body">
            {message && (
              <div className={`message-bar message-${message.type}`}>
                {message.text}
              </div>
            )}

            <section className="detail-section">
              <h3>基本信息</h3>
              <div className="detail-grid">
                <div className="detail-item">
                  <span className="detail-label">员工姓名</span>
                  <span className="detail-value">{detail.employee_name}</span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">工号</span>
                  <span className="detail-value">{detail.employee_id}</span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">部门</span>
                  <span className="detail-value">{detail.department}</span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">岗位</span>
                  <span className="detail-value">{detail.position}</span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">入职日期</span>
                  <span className="detail-value">{detail.hire_date}</span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">试用期截止</span>
                  <span className="detail-value">{detail.probation_end_date}</span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">状态</span>
                  <span className="detail-value">{detail.status}</span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">优先级</span>
                  <span className="detail-value">{detail.priority}</span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">责任人</span>
                  <span className="detail-value">{detail.responsible_person || '-'}</span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">当前处理人</span>
                  <span className="detail-value">{detail.current_handler || '-'}</span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">版本号</span>
                  <span className="detail-value">{detail.version}</span>
                </div>
              </div>
            </section>

            <section className="detail-section">
              <h3>附件列表</h3>
              <table className="data-table detail-table">
                <thead>
                  <tr>
                    <th>文件名</th>
                    <th>类别</th>
                    <th>上传人</th>
                    <th>上传时间</th>
                    <th>操作</th>
                  </tr>
                </thead>
                <tbody>
                  {(detail.attachments || []).length === 0 ? (
                    <tr><td colSpan="5" className="empty-row">暂无附件</td></tr>
                  ) : (
                    (detail.attachments || []).map((att) => (
                      <tr key={att.id}>
                        <td>{att.file_name}</td>
                        <td>{att.category}</td>
                        <td>{att.uploaded_by}</td>
                        <td>{att.uploaded_at}</td>
                        <td>
                          <button className="btn-link-danger" onClick={() => handleDeleteAttachment(att.id)}>删除</button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
              <div className="inline-form">
                <input
                  type="text"
                  placeholder="文件名"
                  value={newFileName}
                  onChange={(e) => setNewFileName(e.target.value)}
                  className="form-input"
                />
                <select value={newCategory} onChange={(e) => setNewCategory(e.target.value)} className="form-select">
                  {CATEGORY_OPTIONS.map((opt) => (
                    <option key={opt.key} value={opt.key}>{opt.label}</option>
                  ))}
                </select>
                <button className="btn btn-secondary" onClick={handleAddAttachment}>添加附件</button>
              </div>
            </section>

            <section className="detail-section">
              <h3>处理记录</h3>
              <div className="timeline">
                {(detail.processing_records || []).length === 0 ? (
                  <div className="empty-text">暂无处理记录</div>
                ) : (
                  (detail.processing_records || []).map((rec, i) => (
                    <div key={i} className={`timeline-item ${rec.failure_type ? 'timeline-failed' : 'timeline-success'}`}>
                      <div className={`timeline-dot ${rec.failure_type ? 'dot-failed' : 'dot-success'}`}></div>
                      <div className="timeline-content">
                        <div className="timeline-header">
                          <span className="timeline-handler">{rec.handler}</span>
                          <span className="timeline-role">{rec.handler_role}</span>
                          <span className="timeline-action">{rec.action}</span>
                          {rec.failure_type && (
                            <span className="timeline-badge-fail">{rec.failure_type}</span>
                          )}
                          {!rec.failure_type && rec.action && rec.requested_version > 0 && (
                            <span className="timeline-badge-ok">v{rec.requested_version}→v{rec.current_version}</span>
                          )}
                          {rec.failure_type && (
                            <span className="timeline-badge-ver">
                              请求v{rec.requested_version} / 当前v{rec.current_version}
                            </span>
                          )}
                          <span className="timeline-time">{rec.created_at}</span>
                        </div>
                        {rec.comment && <div className="timeline-comment">{rec.comment}</div>}
                        {rec.failure_type && (
                          <div className="timeline-fail-reason">
                            拦截类型：{rec.failure_type}
                            {rec.requested_version > 0 && (
                              <> | 版本：请求 v{rec.requested_version} / 当前 v{rec.current_version}</>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </section>

            <section className="detail-section">
              <h3>审计备注</h3>
              <div className="notes-list">
                {(detail.audit_notes || []).length === 0 ? (
                  <div className="empty-text">暂无备注</div>
                ) : (
                  (detail.audit_notes || []).map((note, i) => (
                    <div key={i} className="note-item">
                      <div className="note-header">
                        <span className="note-author">{note.created_by}</span>
                        <span className="note-time">{note.created_at}</span>
                      </div>
                      <div className="note-content">{note.note}</div>
                    </div>
                  ))
                )}
              </div>
              <div className="inline-form">
                <input
                  type="text"
                  placeholder="输入备注内容"
                  value={noteContent}
                  onChange={(e) => setNoteContent(e.target.value)}
                  className="form-input flex-grow"
                />
                <button className="btn btn-secondary" onClick={handleAddNote}>添加备注</button>
              </div>
            </section>

            <section className="detail-section">
              <h3>异常原因</h3>
              <div className="exception-list">
                {(detail.exception_reasons || []).length === 0 ? (
                  <div className="empty-text">暂无异常原因</div>
                ) : (
                  (detail.exception_reasons || []).map((exc, i) => (
                    <div key={i} className="exception-item">
                      <span className={`badge ${EXCEPTION_BADGE_MAP[exc.reason_type] || 'badge-exception-other'}`}>
                        {exc.reason_type}
                      </span>
                      <span className="exception-desc">{exc.description}</span>
                      <span className="exception-reporter">{exc.created_by}</span>
                    </div>
                  ))
                )}
              </div>
              <div className="inline-form">
                <select value={exceptionType} onChange={(e) => setExceptionType(e.target.value)} className="form-select">
                  {EXCEPTION_TYPE_OPTIONS.map((opt) => (
                    <option key={opt.key} value={opt.key}>{opt.label}</option>
                  ))}
                </select>
                <input
                  type="text"
                  placeholder="异常描述"
                  value={exceptionDesc}
                  onChange={(e) => setExceptionDesc(e.target.value)}
                  className="form-input flex-grow"
                />
                <button className="btn btn-secondary" onClick={handleAddException}>添加异常</button>
              </div>
            </section>

            <section className="detail-section">
              <h3>办理操作</h3>
              <div className="action-area">
                <textarea
                  placeholder="请输入处理意见"
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  className="form-textarea"
                  rows="3"
                />
                <div className="action-buttons">
                  {currentRole === 'hr_specialist' && detail.status === 'returned' && (
                    <button className="btn btn-primary" onClick={() => handleProcess('submit')}>重新提交</button>
                  )}
                  {currentRole === 'compensation_supervisor' && detail.status === 'pending_review' && (
                    <>
                      <button className="btn btn-success" onClick={() => handleProcess('approve')}>审核通过</button>
                      <button className="btn btn-danger" onClick={() => handleProcess('return')}>退回</button>
                    </>
                  )}
                  {currentRole === 'hrbp_lead' && detail.status === 'approved' && (
                    <button className="btn btn-primary" onClick={() => handleProcess('sync')}>同步归档</button>
                  )}
                </div>
              </div>
            </section>
          </div>
        )}
      </div>
    </div>
  );
}
