import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { visaApi } from '../api';
import { statusLabels, stageLabels, type VisaApplication } from '../types';
import { useAuthStore } from '../store/auth';

interface VisaDetailProps {
  visa: VisaApplication;
  onClose: () => void;
  onUpdate: () => void;
}

function VisaDetail({ visa, onClose, onUpdate }: VisaDetailProps) {
  const { role, user } = useAuthStore();
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<'info' | 'logs' | 'evidence'>('info');
  const [verifyResult, setVerifyResult] = useState<'pass' | 'fail'>('pass');
  const [verifyRemark, setVerifyRemark] = useState('');

  const { data: logs } = useQuery({
    queryKey: ['visa-logs', visa.id],
    queryFn: () => visaApi.getLogs(visa.id),
    enabled: activeTab === 'logs',
  });

  const { data: evidences } = useQuery({
    queryKey: ['visa-evidences', visa.id],
    queryFn: () => visaApi.getEvidences(visa.id),
    enabled: activeTab === 'evidence',
  });

  const pushToSiteMutation = useMutation({
    mutationFn: () => visaApi.pushToSite(visa.id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['visas-engineering'] });
      queryClient.invalidateQueries({ queryKey: ['visas-site'] });
      queryClient.invalidateQueries({ queryKey: ['visa-stats'] });
      onUpdate();
    },
  });

  const siteVerifyMutation = useMutation({
    mutationFn: (result: string) => visaApi.siteVerify(visa.id, result, verifyRemark || undefined),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['visas-site'] });
      queryClient.invalidateQueries({ queryKey: ['visas-cost'] });
      queryClient.invalidateQueries({ queryKey: ['visa-stats'] });
      onUpdate();
      setVerifyRemark('');
    },
  });

  const costReviewMutation = useMutation({
    mutationFn: (result: string) => visaApi.costReview(visa.id, result, verifyRemark || undefined),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['visas-cost'] });
      queryClient.invalidateQueries({ queryKey: ['visa-stats'] });
      onUpdate();
      setVerifyRemark('');
    },
  });

  const getStatusTag = () => {
    const statusMap: Record<string, string> = {
      pending_verification: 'tag-pending',
      verification_failed: 'tag-failed',
      verification_completed: 'tag-completed',
    };
    return (
      <span className={`tag ${statusMap[visa.status]}`}>
        {statusLabels[visa.status as keyof typeof statusLabels]}
      </span>
    );
  };

  const getStageTag = () => {
    const stageMap: Record<string, string> = {
      engineering_visa: 'tag-eng',
      site_verification: 'tag-site',
      cost_review: 'tag-cost',
    };
    return (
      <span className={`tag ${stageMap[visa.current_stage]}`}>
        {stageLabels[visa.current_stage as keyof typeof stageLabels]}
      </span>
    );
  };

  const canPushToSite = role === 'data_officer' && visa.current_stage === 'engineering_visa';
  const canSiteVerify = role === 'construction_manager' &&
    (visa.current_stage === 'site_verification' || visa.current_stage === 'engineering_visa');
  const canCostReview = role === 'project_manager' && visa.current_stage === 'cost_review';

  const handleSiteVerify = () => {
    siteVerifyMutation.mutate(verifyResult);
  };

  const handleCostReview = () => {
    costReviewMutation.mutate(verifyResult);
  };

  const actionLabels: Record<string, string> = {
    site_verify: '现场核验',
    site_verify_batch: '批量现场核验',
    cost_review: '造价复核',
    push_to_site: '提交现场确认',
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        className="modal"
        style={{ minWidth: '700px', maxWidth: '800px' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <span style={{ fontSize: '16px' }}>签证申请单详情</span>
            {getStatusTag()}
            {getStageTag()}
          </div>
          <button className="modal-close" onClick={onClose}>×</button>
        </div>

        <div className="modal-body" style={{ padding: 0 }}>
          <div className="tabs" style={{ marginBottom: 0, padding: '0 20px' }}>
            <div
              className={`tab-item ${activeTab === 'info' ? 'active' : ''}`}
              onClick={() => setActiveTab('info')}
            >
              基本信息
            </div>
            <div
              className={`tab-item ${activeTab === 'logs' ? 'active' : ''}`}
              onClick={() => setActiveTab('logs')}
            >
              处理记录
            </div>
            <div
              className={`tab-item ${activeTab === 'evidence' ? 'active' : ''}`}
              onClick={() => setActiveTab('evidence')}
            >
              证据材料
            </div>
          </div>

          <div style={{ padding: '20px' }}>
            {activeTab === 'info' && (
              <div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', marginBottom: '20px' }}>
                  <div>
                    <div className="form-label">签证单号</div>
                    <div style={{ fontWeight: 500 }}>{visa.visa_no}</div>
                  </div>
                  <div>
                    <div className="form-label">项目名称</div>
                    <div style={{ fontWeight: 500 }}>{visa.project_name}</div>
                  </div>
                  <div>
                    <div className="form-label">签证类型</div>
                    <div>{visa.visa_type}</div>
                  </div>
                  <div>
                    <div className="form-label">签证金额</div>
                    <div style={{ color: '#fa8c16', fontWeight: 500, fontSize: '16px' }}>
                      ¥{visa.amount?.toLocaleString() || '-'}
                    </div>
                  </div>
                  <div>
                    <div className="form-label">创建时间</div>
                    <div className="text-sm text-muted">{visa.created_at || '-'}</div>
                  </div>
                  <div>
                    <div className="form-label">证据数量</div>
                    <div>{visa.evidence_count || 0} 份</div>
                  </div>
                </div>

                <div className="form-item">
                  <div className="form-label">签证内容描述</div>
                  <div style={{
                    padding: '12px',
                    background: '#fafafa',
                    borderRadius: '4px',
                    minHeight: '60px',
                  }}>
                    {visa.description || '无描述'}
                  </div>
                </div>

                {visa.fail_reason && (
                  <div style={{
                    padding: '12px',
                    background: '#fff1f0',
                    borderRadius: '4px',
                    border: '1px solid #ffa39e',
                    marginBottom: '16px',
                  }}>
                    <div style={{ color: '#ff4d4f', fontWeight: 500, marginBottom: '6px' }}>
                      ⚠️ 失败原因
                    </div>
                    <div style={{ color: '#cf1322', fontSize: '13px' }}>
                      {visa.fail_reason}
                    </div>
                  </div>
                )}

                <div className="divider" />

                <div style={{ marginBottom: '16px' }}>
                  <div style={{ fontWeight: 500, marginBottom: '12px' }}>处理流程</div>
                  <div style={{ display: 'flex', alignItems: 'center' }}>
                    <div style={{ textAlign: 'center', flex: 1 }}>
                      <div style={{
                        width: '32px',
                        height: '32px',
                        borderRadius: '50%',
                        background: '#fff7e6',
                        color: '#fa8c16',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        margin: '0 auto 8px',
                        fontWeight: 600,
                        border: `2px solid ${visa.current_stage === 'engineering_visa' ? '#fa8c16' : '#ffd591'}`,
                      }}>
                        1
                      </div>
                      <div style={{ fontSize: '13px', fontWeight: 500 }}>工程签证</div>
                      <div style={{ fontSize: '11px', color: '#999', marginTop: '2px' }}>资料员建单</div>
                    </div>
                    <div style={{
                      flex: 0,
                      width: '40px',
                      height: '2px',
                      background: '#e8e8e8',
                    }} />
                    <div style={{ textAlign: 'center', flex: 1 }}>
                      <div style={{
                        width: '32px',
                        height: '32px',
                        borderRadius: '50%',
                        background: visa.current_stage === 'site_verification' ? '#e6f7ff' : '#f0f0f0',
                        color: visa.current_stage === 'site_verification' ? '#1890ff' : '#999',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        margin: '0 auto 8px',
                        fontWeight: 600,
                        border: `2px solid ${visa.current_stage === 'site_verification' ? '#1890ff' : '#d9d9d9'}`,
                      }}>
                        2
                      </div>
                      <div style={{ fontSize: '13px', fontWeight: 500 }}>现场确认</div>
                      <div style={{ fontSize: '11px', color: '#999', marginTop: '2px' }}>施工负责人推进</div>
                    </div>
                    <div style={{
                      flex: 0,
                      width: '40px',
                      height: '2px',
                      background: '#e8e8e8',
                    }} />
                    <div style={{ textAlign: 'center', flex: 1 }}>
                      <div style={{
                        width: '32px',
                        height: '32px',
                        borderRadius: '50%',
                        background: visa.current_stage === 'cost_review' ? '#f9f0ff' : '#f0f0f0',
                        color: visa.current_stage === 'cost_review' ? '#722ed1' : '#999',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        margin: '0 auto 8px',
                        fontWeight: 600,
                        border: `2px solid ${visa.current_stage === 'cost_review' ? '#722ed1' : '#d9d9d9'}`,
                      }}>
                        3
                      </div>
                      <div style={{ fontSize: '13px', fontWeight: 500 }}>造价复核</div>
                      <div style={{ fontSize: '11px', color: '#999', marginTop: '2px' }}>项目经理复核</div>
                    </div>
                  </div>
                </div>

                {(canPushToSite || canSiteVerify || canCostReview) && (
                  <>
                    <div className="divider" />

                    <div style={{ marginBottom: '12px' }}>
                      <div style={{ fontWeight: 500, marginBottom: '12px' }}>操作</div>

                      {canPushToSite && (
                        <button
                          className="btn btn-primary"
                          onClick={() => pushToSiteMutation.mutate()}
                          disabled={pushToSiteMutation.isPending}
                        >
                          {pushToSiteMutation.isPending ? '提交中...' : '📤 提交到现场确认'}
                        </button>
                      )}

                      {(canSiteVerify || canCostReview) && (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                          <div>
                            <div className="form-label" style={{ marginBottom: '8px' }}>核验结果</div>
                            <div style={{ display: 'flex', gap: '12px' }}>
                              <label style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}>
                                <input
                                  type="radio"
                                  checked={verifyResult === 'pass'}
                                  onChange={() => setVerifyResult('pass')}
                                />
                                <span>通过</span>
                              </label>
                              <label style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}>
                                <input
                                  type="radio"
                                  checked={verifyResult === 'fail'}
                                  onChange={() => setVerifyResult('fail')}
                                />
                                <span>不通过</span>
                              </label>
                            </div>
                          </div>

                          <div>
                            <div className="form-label">{verifyResult === 'fail' ? '失败原因' : '备注'}</div>
                            <textarea
                              className="form-textarea"
                              value={verifyRemark}
                              onChange={(e) => setVerifyRemark(e.target.value)}
                              placeholder={verifyResult === 'fail' ? '请输入失败原因...' : '请输入备注（可选）...'}
                            />
                          </div>

                          <div style={{ display: 'flex', gap: '10px' }}>
                            {canSiteVerify && (
                              <button
                                className={`btn ${verifyResult === 'pass' ? 'btn-success' : 'btn-danger'}`}
                                onClick={handleSiteVerify}
                                disabled={siteVerifyMutation.isPending}
                              >
                                {siteVerifyMutation.isPending ? '处理中...' : '✅ 现场核验确认'}
                              </button>
                            )}
                            {canCostReview && (
                              <button
                                className={`btn ${verifyResult === 'pass' ? 'btn-success' : 'btn-danger'}`}
                                onClick={handleCostReview}
                                disabled={costReviewMutation.isPending}
                              >
                                {costReviewMutation.isPending ? '处理中...' : '✅ 造价复核确认'}
                              </button>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  </>
                )}
              </div>
            )}

            {activeTab === 'logs' && (
              <div>
                {logs?.length === 0 ? (
                  <div className="empty">暂无处理记录</div>
                ) : (
                  <div style={{ position: 'relative' }}>
                    <div style={{
                      position: 'absolute',
                      left: '10px',
                      top: '0',
                      bottom: '0',
                      width: '2px',
                      background: '#e8e8e8',
                    }} />
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                      {logs?.map((log) => (
                        <div key={log.id} style={{ display: 'flex', gap: '12px', paddingLeft: '4px' }}>
                          <div style={{
                            width: '20px',
                            height: '20px',
                            borderRadius: '50%',
                            background: '#1890ff',
                            border: '3px solid white',
                            boxShadow: '0 0 0 1px #d9d9d9',
                            flexShrink: 0,
                            zIndex: 1,
                          }} />
                          <div style={{ flex: 1 }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                              <span style={{ fontWeight: 500 }}>
                                {actionLabels[log.action] || log.action}
                              </span>
                              <span className="text-sm text-muted">{log.created_at}</span>
                            </div>
                            <div className="text-sm text-muted" style={{ marginTop: '4px' }}>
                              操作人：{log.actor_role === 'data_officer' ? '资料员' :
                                log.actor_role === 'construction_manager' ? '施工负责人' : '项目经理'}
                            </div>
                            {(log.from_status || log.to_status) && (
                              <div className="text-sm" style={{ marginTop: '4px' }}>
                                状态：{log.from_status ? statusLabels[log.from_status as keyof typeof statusLabels] : '-'}
                                {' → '}
                                {log.to_status ? statusLabels[log.to_status as keyof typeof statusLabels] : '-'}
                              </div>
                            )}
                            {log.remark && (
                              <div className="text-sm" style={{ marginTop: '4px', color: '#666' }}>
                                备注：{log.remark}
                              </div>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {activeTab === 'evidence' && (
              <div>
                {evidences?.length === 0 ? (
                  <div className="empty">暂无证据材料</div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {evidences?.map((ev) => (
                      <div key={ev.id} style={{
                        padding: '12px',
                        border: '1px solid #f0f0f0',
                        borderRadius: '6px',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '12px',
                      }}>
                        <div style={{
                          width: '40px',
                          height: '40px',
                          background: '#e6f7ff',
                          borderRadius: '4px',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontSize: '20px',
                        }}>
                          📄
                        </div>
                        <div style={{ flex: 1 }}>
                          <div style={{ fontWeight: 500 }}>{ev.file_name}</div>
                          <div className="text-sm text-muted">
                            {ev.file_size ? `${(ev.file_size / 1024).toFixed(1)} KB` : ''}
                            {' · '}
                            上传于 {ev.uploaded_at}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="modal-footer">
          <button className="btn btn-default" onClick={onClose}>关闭</button>
        </div>
      </div>
    </div>
  );
}

export default VisaDetail;
