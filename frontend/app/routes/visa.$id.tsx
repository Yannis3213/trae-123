import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { visaApi, batchAuditApi, importApi } from '../../src/api';
import {
  statusLabels, stageLabels, correctionStatusLabels, visaActionLabels,
  type VisaApplication, type VisaCorrection, type ImportFailureRecord,
} from '../../src/types';
import { useAuthStore } from '../../src/store/auth';

type DetailTab = 'info' | 'logs' | 'evidence' | 'corrections' | 'import_failures';

function VisaDetailPage() {
  const params = Route.useParams();
  const navigate = useNavigate();
  const { role } = useAuthStore();
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<DetailTab>('info');
  const [verifyResult, setVerifyResult] = useState<'pass' | 'fail'>('pass');
  const [verifyRemark, setVerifyRemark] = useState('');
  const [correctionForm, setCorrectionForm] = useState({ field_name: '', new_value: '', reason: '' });
  const [showCorrectionForm, setShowCorrectionForm] = useState(false);
  const [selectedCorrectionId, setSelectedCorrectionId] = useState<string | null>(null);
  const [correctionHandleResult, setCorrectionHandleResult] = useState<'completed' | 'rejected'>('completed');
  const [correctionHandleRemark, setCorrectionHandleRemark] = useState('');
  const [noticeMsg, setNoticeMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const { data: visa, refetch: refetchVisa } = useQuery({
    queryKey: ['visa', params.id],
    queryFn: () => visaApi.get(params.id),
    enabled: !!params.id,
  });

  const { data: logs, refetch: refetchLogs } = useQuery({
    queryKey: ['visa-logs', params.id],
    queryFn: () => visaApi.getLogs(params.id),
    enabled: !!params.id && (activeTab === 'logs' || true),
  });

  const { data: evidences } = useQuery({
    queryKey: ['visa-evidences', params.id],
    queryFn: () => visaApi.getEvidences(params.id),
    enabled: !!params.id,
  });

  const { data: corrections, refetch: refetchCorrections } = useQuery({
    queryKey: ['visa-corrections', params.id],
    queryFn: () => visaApi.getCorrections(params.id),
    enabled: !!params.id,
  });

  const { data: batchAudits } = useQuery({
    queryKey: ['batch-audits'],
    queryFn: () => batchAuditApi.list(),
    enabled: !!params.id,
  });

  const visaBatchAuditItems = visa?.batch_audit_id
    ? batchAudits?.find(a => a.id === visa.batch_audit_id)?.id
      ? undefined
      : undefined
    : undefined;

  const importFailuresQuery = useQuery({
    queryKey: ['import-failures', visa?.batch_id],
    queryFn: () => importApi.getFailures(visa!.batch_id!),
    enabled: !!visa?.batch_id,
  });

  const refreshDetail = () => {
    refetchVisa();
    refetchLogs();
    refetchCorrections();
    queryClient.invalidateQueries({ queryKey: ['visas-engineering'] });
    queryClient.invalidateQueries({ queryKey: ['visas-site'] });
    queryClient.invalidateQueries({ queryKey: ['visas-cost'] });
    queryClient.invalidateQueries({ queryKey: ['visa-stats'] });
  };

  const showNotice = (type: 'success' | 'error', text: string) => {
    setNoticeMsg({ type, text });
    setTimeout(() => setNoticeMsg(null), 3000);
  };

  const pushToSiteMutation = useMutation({
    mutationFn: () => visaApi.pushToSite(params.id),
    onSuccess: () => {
      refreshDetail();
      showNotice('success', '已提交到现场确认');
    },
    onError: (e: Error) => showNotice('error', e.message),
  });

  const siteVerifyMutation = useMutation({
    mutationFn: (result: string) => visaApi.siteVerify(params.id, result, verifyRemark || undefined),
    onSuccess: () => {
      refreshDetail();
      setVerifyRemark('');
      showNotice('success', '现场核验完成');
    },
    onError: (e: Error) => showNotice('error', e.message),
  });

  const costReviewMutation = useMutation({
    mutationFn: (result: string) => visaApi.costReview(params.id, result, verifyRemark || undefined),
    onSuccess: () => {
      refreshDetail();
      setVerifyRemark('');
      showNotice('success', '造价复核完成');
    },
    onError: (e: Error) => showNotice('error', e.message),
  });

  const createCorrectionMutation = useMutation({
    mutationFn: () => {
      const getOldValue = () => {
        if (!visa) return '';
        switch (correctionForm.field_name) {
          case 'description': return visa.description;
          case 'amount': return String(visa.amount);
          case 'project_name': return visa.project_name;
          case 'visa_type': return visa.visa_type;
          case 'evidence_count': return String(visa.evidence_count ?? 0);
          default: return '';
        }
      };
      return visaApi.createCorrection(params.id, {
        field_name: correctionForm.field_name,
        old_value: getOldValue() || undefined,
        new_value: correctionForm.new_value || undefined,
        reason: correctionForm.reason,
      });
    },
    onSuccess: () => {
      refetchCorrections();
      refetchVisa();
      setShowCorrectionForm(false);
      setCorrectionForm({ field_name: '', new_value: '', reason: '' });
      showNotice('success', '补正请求已发起');
    },
    onError: (e: Error) => showNotice('error', e.message),
  });

  const handleCorrectionMutation = useMutation({
    mutationFn: (correctionId: string) => visaApi.handleCorrection(
      params.id,
      correctionId,
      correctionHandleResult,
      correctionHandleRemark || undefined,
    ),
    onSuccess: (updatedVisa) => {
      refetchCorrections();
      refetchVisa();
      refetchLogs();
      queryClient.invalidateQueries({ queryKey: ['visas-engineering'] });
      queryClient.invalidateQueries({ queryKey: ['visas-site'] });
      queryClient.invalidateQueries({ queryKey: ['visas-cost'] });
      queryClient.invalidateQueries({ queryKey: ['visa-stats'] });
      setSelectedCorrectionId(null);
      setCorrectionHandleRemark('');
      if (correctionHandleResult === 'completed') {
        const stageName = updatedVisa?.current_stage === 'cost_review' ? '造价复核' : '现场确认';
        showNotice('success', `补正完成，签证单已自动重新进入【${stageName}】阶段，三栏队列已同步刷新`);
      } else {
        showNotice('error', `补正已拒绝，失败原因已更新，签证单仍停留在工程签证阶段`);
      }
    },
    onError: (e: Error) => showNotice('error', e.message),
  });

  if (!visa) {
    return (
      <div className="card" style={{ padding: '40px', textAlign: 'center' }}>
        <div className="empty">加载中...</div>
      </div>
    );
  }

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
  const canSiteVerify = role === 'construction_manager' && visa.current_stage === 'site_verification';
  const canCostReview = role === 'project_manager' && visa.current_stage === 'cost_review';
  const canRequestCorrection = (role === 'construction_manager' && visa.current_stage !== 'engineering_visa')
    || (role === 'project_manager' && visa.current_stage === 'cost_review');
  const canHandleCorrection = role === 'data_officer';

  const tabs: { key: DetailTab; label: string; count?: number }[] = [
    { key: 'info', label: '📋 基本信息' },
    { key: 'logs', label: `📝 处理记录 (${logs?.length || 0})` },
    { key: 'evidence', label: `📎 证据材料 (${evidences?.length || 0})` },
    { key: 'corrections', label: `🔧 补正记录 (${corrections?.length || 0})` },
  ];
  if (visa.batch_id) {
    tabs.push({ key: 'import_failures', label: `⚠️ 导入失败 (${importFailuresQuery.data?.length || 0})` });
  }

  const getCorrectionTagClass = (status: VisaCorrection['status']) => {
    switch (status) {
      case 'pending': return 'tag-pending';
      case 'completed': return 'tag-success';
      case 'rejected': return 'tag-failed';
    }
  };

  return (
    <div className="card" style={{ padding: 0, minHeight: 'calc(100vh - 180px)' }}>
      {noticeMsg && (
        <div style={{
          position: 'fixed', top: '80px', right: '24px', zIndex: 9999,
          padding: '12px 20px', borderRadius: '6px',
          background: noticeMsg.type === 'success' ? '#f6ffed' : '#fff1f0',
          border: `1px solid ${noticeMsg.type === 'success' ? '#b7eb8f' : '#ffa39e'}`,
          color: noticeMsg.type === 'success' ? '#389e0d' : '#cf1322',
          boxShadow: '0 4px 12px rgba(0,0,0,0.1)',
        }}>
          {noticeMsg.type === 'success' ? '✅' : '❌'} {noticeMsg.text}
        </div>
      )}

      <div style={{
        padding: '16px 24px',
        borderBottom: '1px solid #f0f0f0',
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <button
            className="btn btn-default btn-sm"
            onClick={() => navigate({ to: '/' })}
          >
            ← 返回工作台
          </button>
          <span style={{ fontSize: '16px', fontWeight: 600 }}>签证详情</span>
          {getStatusTag()}
          {getStageTag()}
        </div>
        <div style={{ display: 'flex', gap: '8px' }}>
          {canRequestCorrection && (
            <button
              className="btn btn-warning btn-sm"
              onClick={() => setShowCorrectionForm(true)}
            >
              📝 发起补正
            </button>
          )}
          {canPushToSite && (
            <button
              className="btn btn-primary btn-sm"
              onClick={() => pushToSiteMutation.mutate()}
              disabled={pushToSiteMutation.isPending}
            >
              {pushToSiteMutation.isPending ? '提交中...' : '📤 提交到现场确认'}
            </button>
          )}
        </div>
      </div>

      <div className="tabs" style={{ margin: 0, padding: '0 24px', borderBottom: '1px solid #f0f0f0' }}>
        {tabs.map((t) => (
          <div
            key={t.key}
            className={`tab-item ${activeTab === t.key ? 'active' : ''}`}
            onClick={() => setActiveTab(t.key)}
          >
            {t.label}
          </div>
        ))}
      </div>

      <div style={{ padding: '20px 24px' }}>
        {activeTab === 'info' && (
          <div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '16px', marginBottom: '20px' }}>
              <div>
                <div className="form-label">签证单号</div>
                <div style={{ fontWeight: 500, fontSize: '14px' }}>{visa.visa_no}</div>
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
                <div style={{ color: '#fa8c16', fontWeight: 600, fontSize: '18px' }}>
                  ¥{visa.amount?.toLocaleString() || '-'}
                </div>
              </div>
              <div>
                <div className="form-label">创建时间</div>
                <div className="text-sm text-muted">{visa.created_at || '-'}</div>
              </div>
              <div>
                <div className="form-label">更新时间</div>
                <div className="text-sm text-muted">{visa.updated_at || '-'}</div>
              </div>
              <div>
                <div className="form-label">证据数量</div>
                <div>{visa.evidence_count || 0} 份</div>
              </div>
              <div>
                <div className="form-label">补正次数</div>
                <div>
                  {visa.correction_count || 0} 次
                  {visa.last_correction_at && (
                    <span className="text-sm text-muted"> · 上次 {visa.last_correction_at}</span>
                  )}
                </div>
              </div>
              <div>
                <div className="form-label">导入批次</div>
                <div className="text-sm">
                  {visa.batch_id ? (
                    <span className="tag tag-pending">{visa.batch_id.slice(0, 8)}...</span>
                  ) : '-'}
                </div>
              </div>
            </div>

            <div className="form-item">
              <div className="form-label">签证内容描述</div>
              <div style={{
                padding: '12px',
                background: '#fafafa',
                borderRadius: '4px',
                minHeight: '80px',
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
              <div style={{ fontWeight: 500, marginBottom: '12px' }}>📊 处理流程</div>
              <div style={{ display: 'flex', alignItems: 'center' }}>
                {[
                  { step: 1, label: '工程签证', sub: '资料员建单', stage: 'engineering_visa' as const },
                  { step: 2, label: '现场确认', sub: '施工负责人推进', stage: 'site_verification' as const },
                  { step: 3, label: '造价复核', sub: '项目经理复核', stage: 'cost_review' as const },
                ].map((item, idx, arr) => (
                  <div key={item.step} style={{ display: 'flex', alignItems: 'center', flex: 1 }}>
                    <div style={{ textAlign: 'center', flex: 1 }}>
                      <div style={{
                        width: '36px',
                        height: '36px',
                        borderRadius: '50%',
                        background: visa.current_stage === item.stage ? (item.step === 1 ? '#fff7e6' : item.step === 2 ? '#e6f7ff' : '#f9f0ff') : '#f0f0f0',
                        color: visa.current_stage === item.stage ? (item.step === 1 ? '#fa8c16' : item.step === 2 ? '#1890ff' : '#722ed1') : '#999',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        margin: '0 auto 8px',
                        fontWeight: 600,
                        border: `2px solid ${visa.current_stage === item.stage ? (item.step === 1 ? '#fa8c16' : item.step === 2 ? '#1890ff' : '#722ed1') : '#d9d9d9'}`,
                      }}>
                        {item.step}
                      </div>
                      <div style={{ fontSize: '13px', fontWeight: 500 }}>{item.label}</div>
                      <div style={{ fontSize: '11px', color: '#999', marginTop: '2px' }}>{item.sub}</div>
                    </div>
                    {idx < arr.length - 1 && (
                      <div style={{
                        flex: 0,
                        width: '50px',
                        height: '2px',
                        background: '#e8e8e8',
                        marginBottom: '28px',
                      }} />
                    )}
                  </div>
                ))}
              </div>
            </div>

            <div className="divider" />

            <div style={{ marginBottom: '8px' }}>
              <div style={{ fontWeight: 500, marginBottom: '12px' }}>⚙️ 操作区</div>

              {!canPushToSite && !canSiteVerify && !canCostReview && (
                <div className="text-sm text-muted">
                  当前角色和状态无可执行操作。
                </div>
              )}

              {(canSiteVerify || canCostReview) && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', maxWidth: '500px' }}>
                  <div>
                    <div className="form-label" style={{ marginBottom: '8px' }}>核验结果</div>
                    <div style={{ display: 'flex', gap: '20px' }}>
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
                        <span>不通过（退回补正）</span>
                      </label>
                    </div>
                  </div>
                  <div>
                    <div className="form-label">{verifyResult === 'fail' ? '补正原因' : '备注（可选）'}</div>
                    <textarea
                      className="form-textarea"
                      value={verifyRemark}
                      onChange={(e) => setVerifyRemark(e.target.value)}
                      placeholder={verifyResult === 'fail' ? '请输入补正/退回原因...' : '请输入备注...'}
                    />
                  </div>
                  <div style={{ display: 'flex', gap: '10px' }}>
                    {canSiteVerify && (
                      <button
                        className={`btn ${verifyResult === 'pass' ? 'btn-success' : 'btn-danger'}`}
                        onClick={() => siteVerifyMutation.mutate(verifyResult)}
                        disabled={siteVerifyMutation.isPending}
                      >
                        {siteVerifyMutation.isPending ? '处理中...' : '✅ 现场核验确认'}
                      </button>
                    )}
                    {canCostReview && (
                      <button
                        className={`btn ${verifyResult === 'pass' ? 'btn-success' : 'btn-danger'}`}
                        onClick={() => costReviewMutation.mutate(verifyResult)}
                        disabled={costReviewMutation.isPending}
                      >
                        {costReviewMutation.isPending ? '处理中...' : '✅ 造价复核确认'}
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === 'logs' && (
          <div>
            {logs?.length === 0 ? (
              <div className="empty">暂无处理记录</div>
            ) : (
              <div style={{ position: 'relative', paddingLeft: '20px' }}>
                <div style={{
                  position: 'absolute',
                  left: '10px',
                  top: '6px',
                  bottom: '6px',
                  width: '2px',
                  background: '#e8e8e8',
                }} />
                <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
                  {logs?.map((log) => (
                    <div key={log.id} style={{ position: 'relative' }}>
                      <div style={{
                        position: 'absolute',
                        left: '-26px',
                        top: '2px',
                        width: '20px',
                        height: '20px',
                        borderRadius: '50%',
                        background: '#1890ff',
                        border: '3px solid white',
                        boxShadow: '0 0 0 1px #d9d9d9',
                      }} />
                      <div className="card" style={{ padding: '12px 16px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                          <span style={{ fontWeight: 500, fontSize: '14px' }}>
                            {visaActionLabels[log.action] || log.action}
                          </span>
                          <span className="text-sm text-muted">{log.created_at}</span>
                        </div>
                        <div className="text-sm text-muted">
                          操作角色：{log.actor_role === 'data_officer' ? '资料员' :
                            log.actor_role === 'construction_manager' ? '施工负责人' : '项目经理'}
                        </div>
                        {(log.from_status || log.to_status) && (
                          <div className="text-sm" style={{ marginTop: '4px' }}>
                            状态流转：
                            <span className="tag tag-pending" style={{ margin: '0 4px' }}>
                              {log.from_status ? statusLabels[log.from_status as keyof typeof statusLabels] : '初始'}
                            </span>
                            →
                            <span className="tag tag-success" style={{ margin: '0 4px' }}>
                              {log.to_status ? statusLabels[log.to_status as keyof typeof statusLabels] : '-'}
                            </span>
                          </div>
                        )}
                        {log.remark && (
                          <div className="text-sm" style={{ marginTop: '6px', padding: '6px 10px', background: '#fafafa', borderRadius: '4px', color: '#555' }}>
                            💬 {log.remark}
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
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '12px' }}>
                {evidences?.map((ev) => (
                  <div key={ev.id} className="card" style={{ padding: '12px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                      <div style={{
                        width: '44px', height: '44px',
                        background: '#e6f7ff', borderRadius: '6px',
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        fontSize: '22px',
                      }}>
                        {ev.file_type?.includes('image') ? '🖼️' : '📄'}
                      </div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {ev.file_name}
                        </div>
                        <div className="text-sm text-muted">
                          {ev.file_size ? `${(ev.file_size / 1024).toFixed(1)} KB` : ''}
                        </div>
                        <div className="text-sm text-muted">{ev.uploaded_at}</div>
                      </div>
                    </div>
                    {ev.description && (
                      <div className="text-sm" style={{ marginTop: '8px', paddingTop: '8px', borderTop: '1px solid #f0f0f0', color: '#666' }}>
                        {ev.description}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {activeTab === 'corrections' && (
          <div>
            {corrections?.length === 0 ? (
              <div className="empty">暂无补正记录</div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                {corrections?.map((c) => (
                  <div key={c.id} className="card" style={{ padding: '16px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <span style={{ fontWeight: 600, fontSize: '14px' }}>🔧 {c.correction_no}</span>
                        <span className={`tag ${getCorrectionTagClass(c.status)}`}>
                          {correctionStatusLabels[c.status]}
                        </span>
                        <span className="text-sm text-muted">字段: {c.field_name}</span>
                      </div>
                      {c.status === 'pending' && canHandleCorrection && selectedCorrectionId !== c.id && (
                        <button
                          className="btn btn-primary btn-sm"
                          onClick={() => {
                            setSelectedCorrectionId(c.id);
                            setCorrectionHandleRemark('');
                          }}
                        >
                          处理补正
                        </button>
                      )}
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', marginBottom: '10px' }}>
                      <div>
                        <div className="text-sm text-muted" style={{ marginBottom: '2px' }}>原值</div>
                        <div style={{ padding: '6px 10px', background: '#fff1f0', borderRadius: '4px', fontSize: '13px' }}>
                          {c.old_value || '-'}
                        </div>
                      </div>
                      <div>
                        <div className="text-sm text-muted" style={{ marginBottom: '2px' }}>目标值</div>
                        <div style={{ padding: '6px 10px', background: '#f6ffed', borderRadius: '4px', fontSize: '13px' }}>
                          {c.new_value || '-'}
                        </div>
                      </div>
                    </div>
                    <div style={{ marginBottom: '8px' }}>
                      <div className="text-sm text-muted" style={{ marginBottom: '2px' }}>补正原因</div>
                      <div style={{ fontSize: '13px', padding: '6px 10px', background: '#fffbe6', borderRadius: '4px' }}>
                        ⚠️ {c.reason}
                      </div>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', color: '#999' }}>
                      <span>发起人: {c.requested_by.slice(0, 8)} · {c.requested_at}</span>
                      {c.handled_by && (
                        <span>处理人: {c.handled_by.slice(0, 8)} · {c.handled_at}
                          {c.remark && ` · 备注: ${c.remark}`}
                        </span>
                      )}
                    </div>

                    {selectedCorrectionId === c.id && (
                      <div style={{ marginTop: '12px', padding: '12px', background: '#f5f7fa', borderRadius: '6px' }}>
                        <div style={{ marginBottom: '10px', display: 'flex', gap: '16px' }}>
                          <label style={{ display: 'flex', alignItems: 'center', gap: '4px', cursor: 'pointer' }}>
                            <input
                              type="radio"
                              checked={correctionHandleResult === 'completed'}
                              onChange={() => setCorrectionHandleResult('completed')}
                            />
                            <span>完成补正</span>
                          </label>
                          <label style={{ display: 'flex', alignItems: 'center', gap: '4px', cursor: 'pointer' }}>
                            <input
                              type="radio"
                              checked={correctionHandleResult === 'rejected'}
                              onChange={() => setCorrectionHandleResult('rejected')}
                            />
                            <span>拒绝补正</span>
                          </label>
                        </div>
                        <textarea
                          className="form-textarea"
                          value={correctionHandleRemark}
                          onChange={(e) => setCorrectionHandleRemark(e.target.value)}
                          placeholder="处理备注（可选）..."
                          style={{ marginBottom: '10px' }}
                        />
                        <div style={{ display: 'flex', gap: '8px' }}>
                          <button
                            className={`btn ${correctionHandleResult === 'completed' ? 'btn-success' : 'btn-danger'} btn-sm`}
                            onClick={() => handleCorrectionMutation.mutate(c.id)}
                            disabled={handleCorrectionMutation.isPending}
                          >
                            {handleCorrectionMutation.isPending ? '处理中...' : '确认提交'}
                          </button>
                          <button
                            className="btn btn-default btn-sm"
                            onClick={() => setSelectedCorrectionId(null)}
                          >
                            取消
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {activeTab === 'import_failures' && visa.batch_id && (
          <div>
            {importFailuresQuery.isLoading ? (
              <div className="empty">加载中...</div>
            ) : importFailuresQuery.data?.length === 0 ? (
              <div className="empty">该批次无导入失败记录 ✅</div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {importFailuresQuery.data?.map((f: ImportFailureRecord) => (
                  <div key={f.id} style={{
                    padding: '12px',
                    background: '#fff1f0',
                    borderRadius: '6px',
                    borderLeft: '4px solid #ff4d4f',
                  }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
                      <span style={{ fontWeight: 500 }}>第 {f.row_index} 行</span>
                      <span className="text-sm text-muted">{f.created_at}</span>
                    </div>
                    <div style={{ color: '#cf1322', fontSize: '13px' }}>
                      ❌ {f.fail_reason}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {showCorrectionForm && (
        <div className="modal-overlay" onClick={() => setShowCorrectionForm(false)}>
          <div className="modal" style={{ minWidth: '500px' }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <span style={{ fontSize: '16px', fontWeight: 600 }}>📝 发起补正请求</span>
              <button className="modal-close" onClick={() => setShowCorrectionForm(false)}>×</button>
            </div>
            <div className="modal-body">
              <div style={{ marginBottom: '16px' }}>
                <div className="form-label">补正字段 *</div>
                <select
                  className="form-select"
                  value={correctionForm.field_name}
                  onChange={(e) => setCorrectionForm({ ...correctionForm, field_name: e.target.value, new_value: '' })}
                >
                  <option value="">请选择需要补正的字段</option>
                  <option value="description">签证内容描述</option>
                  <option value="amount">签证金额</option>
                  <option value="project_name">项目名称</option>
                  <option value="visa_type">签证类型</option>
                  <option value="evidence_count">证据数量</option>
                  <option value="evidence">证据材料</option>
                  <option value="all">全部信息</option>
                </select>
              </div>
              {correctionForm.field_name && visa && (
                <>
                  <div style={{ marginBottom: '16px' }}>
                    <div className="form-label">当前原值</div>
                    <div style={{
                      padding: '8px 12px',
                      background: '#fff1f0',
                      borderRadius: '4px',
                      fontSize: '13px',
                      color: '#cf1322',
                      border: '1px solid #ffa39e',
                    }}>
                      {(() => {
                        switch (correctionForm.field_name) {
                          case 'description': return visa.description;
                          case 'amount': return `¥${visa.amount.toLocaleString('zh-CN', { minimumFractionDigits: 2 })}`;
                          case 'project_name': return visa.project_name;
                          case 'visa_type': return visa.visa_type;
                          case 'evidence_count': return visa.evidence_count ?? 0;
                          default: return '-';
                        }
                      })()}
                    </div>
                  </div>
                  {correctionForm.field_name !== 'evidence' && correctionForm.field_name !== 'all' && (
                    <div style={{ marginBottom: '16px' }}>
                      <div className="form-label">目标值 *</div>
                      {correctionForm.field_name === 'amount' || correctionForm.field_name === 'evidence_count' ? (
                        <input
                          type="number"
                          className="form-input"
                          value={correctionForm.new_value}
                          onChange={(e) => setCorrectionForm({ ...correctionForm, new_value: e.target.value })}
                          placeholder={correctionForm.field_name === 'amount' ? '请输入目标金额，如 85000' : '请输入证据数量'}
                        />
                      ) : correctionForm.field_name === 'description' ? (
                        <textarea
                          className="form-textarea"
                          value={correctionForm.new_value}
                          onChange={(e) => setCorrectionForm({ ...correctionForm, new_value: e.target.value })}
                          placeholder="请输入修正后的描述内容..."
                        />
                      ) : (
                        <input
                          type="text"
                          className="form-input"
                          value={correctionForm.new_value}
                          onChange={(e) => setCorrectionForm({ ...correctionForm, new_value: e.target.value })}
                          placeholder="请输入目标值"
                        />
                      )}
                    </div>
                  )}
                </>
              )}
              <div>
                <div className="form-label">补正原因 *</div>
                <textarea
                  className="form-textarea"
                  value={correctionForm.reason}
                  onChange={(e) => setCorrectionForm({ ...correctionForm, reason: e.target.value })}
                  placeholder="请详细说明需要补正的原因..."
                />
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn btn-default" onClick={() => setShowCorrectionForm(false)}>取消</button>
              <button
                className="btn btn-primary"
                onClick={() => createCorrectionMutation.mutate()}
                disabled={!correctionForm.field_name || !correctionForm.reason || createCorrectionMutation.isPending}
              >
                {createCorrectionMutation.isPending ? '提交中...' : '确认发起'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export const Route = createFileRoute('/visa/$id')({
  component: VisaDetailPage,
});
