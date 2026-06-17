import { useState, useEffect } from 'preact/hooks';
import { route } from 'preact-router';
import { api } from '../api.js';
import Modal from '../components/Modal.jsx';
import ProcessCertificateModal from '../components/ProcessCertificateModal.jsx';

export default function CertificateDetail({ user, showToast, id }) {
  const [app, setApp] = useState(null);
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showProcess, setShowProcess] = useState(false);
  const [activeTab, setActiveTab] = useState('basic');

  const loadDetail = async () => {
    setLoading(true);
    try {
      const data = await api.getCertificate(id);
      setApp(data);
    } catch (e) {
      showToast(e.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  const loadUsers = async () => {
    try {
      const data = await api.getUsers();
      setUsers(data);
    } catch (e) {}
  };

  useEffect(() => {
    loadDetail();
    loadUsers();
  }, [id]);

  const handleProcess = async (payload) => {
    try {
      await api.processCertificate(id, payload);
      showToast(`处理成功：${payload.targetStatus}`, 'success');
      setShowProcess(false);
      loadDetail();
    } catch (e) {
      showToast(e.message, 'error');
    }
  };

  if (loading) {
    return <div class="card">加载中...</div>;
  }

  if (!app) {
    return <div class="card">证书申请单不存在</div>;
  }

  return (
    <div>
      <div class="page-header">
        <div>
          <div class="page-title">
            📄 证书申请单详情
            <span style={{ marginLeft: 12, fontSize: 14, color: '#606266', fontWeight: 'normal' }}>
              {app.applicationNo}
            </span>
            <span style={{ marginLeft: 12 }} class={`tag tag-status-${app.status}`}>
              {app.status}
            </span>
          </div>
          <div class="page-subtitle">
            版本 {app.version} · 最后更新：{new Date(app.updatedAt).toLocaleString('zh-CN')}
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button class="btn btn-default" onClick={() => route('/')}>
            ← 返回列表
          </button>
          <button class="btn btn-primary" onClick={() => setShowProcess(true)}>
            处理此证书申请单
          </button>
        </div>
      </div>

      <div style={{ display: 'flex', gap: 20 }}>
        <div style={{ flex: 3 }}>
          <div class="card">
            <div style={{ display: 'flex', gap: 20, borderBottom: '1px solid #ebeef5', marginBottom: 20 }}>
              {[
                { key: 'basic', label: '📝 基础信息' },
                { key: 'material', label: '📎 材料审核' },
                { key: 'result', label: '✅ 处理结果' },
                { key: 'audit', label: '📜 审计轨迹' },
              ].map((t) => (
                <button
                  key={t.key}
                  class="link-btn"
                  style={{
                    padding: '10px 0',
                    borderBottom: activeTab === t.key ? '2px solid #409eff' : '2px solid transparent',
                    textDecoration: 'none',
                    fontSize: 14,
                    color: activeTab === t.key ? '#409eff' : '#606266',
                    fontWeight: activeTab === t.key ? 600 : 400,
                  }}
                  onClick={() => setActiveTab(t.key)}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {activeTab === 'basic' && (
              <div class="detail-section">
                <div class="detail-grid">
                  <div class="detail-item">
                    <label>申请单号</label>
                    <div class="value">{app.applicationNo}</div>
                  </div>
                  <div class="detail-item">
                    <label>学生姓名</label>
                    <div class="value">{app.studentName}</div>
                  </div>
                  <div class="detail-item">
                    <label>身份证号</label>
                    <div class="value">{app.idCardNo}</div>
                  </div>
                  <div class="detail-item">
                    <label>证书类型</label>
                    <div class="value">{app.certificateType}</div>
                  </div>
                  <div class="detail-item">
                    <label>证书等级</label>
                    <div class="value">{app.certificateLevel}</div>
                  </div>
                  <div class="detail-item">
                    <label>优先级</label>
                    <div class="value">
                      <span class={`tag tag-priority-${app.priority}`}>{app.priority}</span>
                    </div>
                  </div>
                  <div class="detail-item">
                    <label>申请日期</label>
                    <div class="value">{app.applyDate}</div>
                  </div>
                  <div class="detail-item">
                    <label>截止时间</label>
                    <div class="value">{app.deadline}</div>
                  </div>
                  <div class="detail-item">
                    <label>预警等级</label>
                    <div class="value">
                      <span class={`tag tag-warning-${app.warningLevel}`}>{app.warningLevel}</span>
                    </div>
                  </div>
                  <div class="detail-item">
                    <label>责任人</label>
                    <div class="value">{app.responsiblePerson}</div>
                  </div>
                  <div class="detail-item">
                    <label>当前处理人</label>
                    <div class="value">
                      <span class="tag tag-role">{app.currentHandler}（{app.currentHandlerRole}）</span>
                    </div>
                  </div>
                  <div class="detail-item">
                    <label>是否月底队列</label>
                    <div class="value">{app.isMonthEndQueue ? '是' : '否'}</div>
                  </div>
                  <div class="detail-item full">
                    <label>异常标签</label>
                    <div class="value">
                      {app.exceptionTag ? (
                        <span class="tag tag-exception">{app.exceptionTag}</span>
                      ) : (
                        <span class="empty">-</span>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'material' && (
              <div class="detail-section">
                <h3>📎 申报材料</h3>
                {app.attachments && app.attachments.length > 0 ? (
                  <ul class="attachment-list">
                    {app.attachments.map((a, i) => (
                      <li key={i}>
                        <span class="name">📄 {a.name}</span>
                        <span class="meta">上传人：{a.uploadedBy} · {new Date(a.uploadedAt).toLocaleString('zh-CN')}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <div style={{ color: '#c0c4cc', padding: '20px 0', textAlign: 'center' }}>暂无附件材料</div>
                )}
              </div>
            )}

            {activeTab === 'result' && (
              <div class="detail-section">
                <div class="detail-grid">
                  <div class="detail-item">
                    <label>处理结果</label>
                    <div class="value">
                      {app.processingResult ? (
                        <span class={`tag tag-status-${app.processingResult}`}>{app.processingResult}</span>
                      ) : (
                        <span class="empty">处理中</span>
                      )}
                    </div>
                  </div>
                  <div class="detail-item">
                    <label>发证跟踪状态</label>
                    <div class="value">
                      <span class={`tag tag-status-${app.status}`}>{app.status}</span>
                      {app.isFinalized && <span class="tag tag-priority-高" style={{ marginLeft: 8 }}>已最终办结</span>}
                    </div>
                  </div>
                  <div class="detail-item">
                    <label>当前版本</label>
                    <div class="value">v{app.version}</div>
                  </div>
                  {app.isFinalized && (
                    <>
                      <div class="detail-item">
                        <label>最终处理人</label>
                        <div class="value">{app.finalHandler || <span class="empty">-</span>}</div>
                      </div>
                      <div class="detail-item">
                        <label>办结时间</label>
                        <div class="value">{app.completedAt ? new Date(app.completedAt).toLocaleString('zh-CN') : <span class="empty">-</span>}</div>
                      </div>
                      <div class="detail-item full">
                        <label>最终意见</label>
                        <div class="value" style={{ color: '#409eff', fontWeight: 600 }}>
                          {app.finalOpinion || <span class="empty">-</span>}
                        </div>
                      </div>
                    </>
                  )}
                  <div class="detail-item full">
                    <label>处理备注</label>
                    <div class="value">
                      {app.processingNote || <span class="empty">-</span>}
                    </div>
                  </div>
                  <div class="detail-item full">
                    <label>退回原因</label>
                    <div class="value">
                      {app.returnReason || <span class="empty">-</span>}
                    </div>
                  </div>
                  <div class="detail-item full">
                    <label>审计备注</label>
                    <div class="value">
                      {app.auditRemark || <span class="empty">-</span>}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'audit' && (
              <div class="detail-section">
                <h3>📜 审计轨迹</h3>
                {app.auditTrails && app.auditTrails.length > 0 ? (
                  <div class="audit-list">
                    {app.auditTrails.map((a) => (
                      <div class="audit-item" key={a.id}>
                        <div class="action">
                          {a.action}
                          {a.batchResult === '成功' && <span class="tag tag-priority-中" style={{ marginLeft: 8, background: '#f0f9eb', color: '#67c23a' }}>批量成功</span>}
                          {a.batchResult === '失败' && <span class="tag tag-priority-高" style={{ marginLeft: 8, background: '#fef0f0', color: '#f56c6c' }}>批量失败</span>}
                          {a.failureType && <span class="tag tag-priority-高" style={{ marginLeft: 8 }}>{a.failureType}</span>}
                          <span style={{ marginLeft: 8 }}>
                            {a.fromStatus && (
                              <span class={`tag tag-status-${a.fromStatus}`} style={{ marginRight: 4 }}>{a.fromStatus}</span>
                            )}
                            {a.fromStatus && <span style={{ color: '#909399' }}>→</span>}
                            {a.toStatus && (
                              <span class={`tag tag-status-${a.toStatus}`} style={{ marginLeft: 4 }}>{a.toStatus}</span>
                            )}
                          </span>
                        </div>
                        <div class="meta">
                          <span class="tag tag-role" style={{ marginRight: 8 }}>{a.operator}（{a.operatorRole}）</span>
                          v{a.version} · {new Date(a.createdAt).toLocaleString('zh-CN')}
                        </div>
                        {(a.processingResult || a.returnReason || a.batchError) && (
                          <div style={{ display: 'flex', gap: 8, margin: '4px 0', flexWrap: 'wrap' }}>
                            {a.processingResult && <span style={{ fontSize: 12, color: '#606266' }}>处理结果：<span class={`tag tag-status-${a.processingResult}`}>{a.processingResult}</span></span>}
                            {a.returnReason && <span style={{ fontSize: 12, color: '#f56c6c' }}>退回原因：{a.returnReason}</span>}
                            {a.batchError && <span style={{ fontSize: 12, color: '#f56c6c' }}>批量失败原因：{a.batchError}</span>}
                          </div>
                        )}
                        {a.remark && <div class="remark">📝 {a.remark}</div>}
                      </div>
                    ))}
                  </div>
                ) : (
                  <div style={{ color: '#c0c4cc', padding: '20px 0', textAlign: 'center' }}>暂无审计轨迹</div>
                )}
              </div>
            )}
          </div>
        </div>

        <div style={{ flex: 1, minWidth: 280 }}>
          <div class="card">
            <h3 style={{ fontSize: 15, fontWeight: 600, marginBottom: 16, paddingBottom: 12, borderBottom: '1px solid #ebeef5' }}>
              ⚡ 快捷操作
            </h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <button class="btn btn-primary" onClick={() => setShowProcess(true)}>
                处理此证书申请单
              </button>
              <button class="btn btn-default" onClick={loadDetail}>
                🔄 刷新详情
              </button>
              <button class="btn btn-default" onClick={() => route('/')}>
                ← 返回证书申请单列表
              </button>
            </div>

            <h3 style={{ fontSize: 15, fontWeight: 600, margin: '24px 0 12px', paddingTop: 16, borderTop: '1px solid #ebeef5' }}>
              📊 状态汇总
            </h3>
            <div style={{ fontSize: 13, lineHeight: 2, color: '#606266' }}>
              <div>当前状态：<span class={`tag tag-status-${app.status}`}>{app.status}</span></div>
              <div>预警等级：<span class={`tag tag-warning-${app.warningLevel}`}>{app.warningLevel}</span></div>
              <div>材料数量：{app.attachments?.length || 0} 份</div>
              <div>审计记录：{app.auditTrails?.length || 0} 条</div>
            </div>
          </div>
        </div>
      </div>

      {showProcess && (
        <Modal
          title="处理证书申请单"
          onClose={() => setShowProcess(false)}
          width={640}
        >
          <ProcessCertificateModal
            app={app}
            user={user}
            users={users}
            onClose={() => setShowProcess(false)}
            onSuccess={handleProcess}
          />
        </Modal>
      )}
    </div>
  );
}
